#!/usr/bin/env node
// LeadFinder — find independent local businesses with no website, ranked as leads.
// Usage: node leadfinder.mjs [location] [radius_m] [category]
// Example: node leadfinder.mjs "Makati, Manila" 2000 all
// Categories: all | food | shop | service
//
// Set LEADFINDER_CONTACT env var to your email or project URL (required by OSM usage policy).
// Example: LEADFINDER_CONTACT="you@example.com" node leadfinder.mjs "Brooklyn, NY" 2000 food

const LOCATION = process.argv[2] || 'Makati, Manila';
const RADIUS   = parseInt(process.argv[3]) || 2000;
const CATEGORY = process.argv[4] || 'all';
const CONTACT  = process.env.LEADFINDER_CONTACT || 'https://github.com/Zrk16/leadfinder';

const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
const MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

const AMENITY_TYPES =
  'restaurant|cafe|bar|pub|fast_food|bakery|ice_cream|food_court|' +
  'hairdresser|beauty|barbershop|massage|nail_salon|tattoo|' +
  'laundry|dry_cleaning|tailor|shoe_repair|bicycle_repair|' +
  'pharmacy|optician|dentist|veterinary|' +
  'florist|gift_shop|bookshop|electronics|hardware|' +
  'car_repair|car_wash|driving_school|' +
  'gym|yoga|dance|martial_arts|' +
  'studio|gallery';

const CHAIN_KEYWORDS = [
  'mcdonald','starbucks','burger king','subway sandwich','domino','pizza hut',
  "wendy's",'taco bell','chick-fil-a','popeye','dunkin','tim horton','five guys',
  'shake shack','panda express','chipotle','panera','krispy kreme','cinnabon',
  'auntie anne','costa coffee','pret a manger',"nando's",'greggs','kfc',
  'jollibee','chowking','mang inasal','greenwich','red ribbon','goldilocks',
  'brothers burger','army navy','shakey','yellow cab','pancake house','bonchon',
  "max's",'tokyo tokyo','gerry','classic savory','pancit malabon',
  'bpi','bdo','metrobank','landbank','security bank','unionbank',
  'china bank','chinabank','eastwest','rcbc','pnb','maybank',
  'hsbc','citibank','standard chartered','chase','wells fargo',
  'bank of america','barclays','scotiabank','santander','natwest','lloyds',
  '7-eleven','circle k','family mart','familymart','ministop','lawson',
  'shell','petron','caltex','phoenix petroleum','seaoil','exxon','chevron',
  'walmart','target store','costco','home depot','mercury drug','watsons',
  'guardian','puregold','robinsons','national book store','fully booked',
  'ace hardware','true value','cvs pharmacy','walgreens','h&m','zara','uniqlo','ikea',
  'hilton','marriott','hyatt','holiday inn','sheraton','radisson','novotel',
  'rolex','omega boutique','cartier','tag heuer','tissot',
];

const HOT_AMENITIES = /restaurant|cafe|bar|pub|fast_food|bakery|ice_cream|hairdresser|beauty|salon|nail|tattoo|massage|spa/;

const UA = `leadfinder/1.0 (${CONTACT})`;

function buildQuery(lat, lon) {
  const around = `(around:${RADIUS},${lat},${lon})`;
  const noWeb = `[!"website"][!"contact:website"][!"url"]`;
  const wantShop   = CATEGORY === 'all' || CATEGORY === 'shop';
  const wantFood   = CATEGORY === 'all' || CATEGORY === 'food' || CATEGORY === 'service';
  const wantOffice = CATEGORY === 'all' || CATEGORY === 'service';

  const parts = [];
  if (wantShop) {
    parts.push(`node["name"]["shop"]${noWeb}${around};`);
    parts.push(`way["name"]["shop"]${noWeb}${around};`);
  }
  if (wantFood) { parts.push(`node["name"]["amenity"~"${AMENITY_TYPES}"]${noWeb}${around};`); parts.push(`way["name"]["amenity"~"${AMENITY_TYPES}"]${noWeb}${around};`); }
  if (wantOffice) parts.push(`node["name"]["office"]${noWeb}${around};`);

  return `[out:json][timeout:20];\n(\n${parts.join('\n')}\n);\nout center 2500;`;
}

function isFranchise(tags) {
  if (tags.brand || tags['brand:wikidata'] || tags['brand:wikipedia']) return true;
  const name = (tags.name || '').toLowerCase().trim();
  if (!name) return false;
  if (/\bservice cent(er|re)\b/.test(name)) return true;
  return CHAIN_KEYWORDS.some(kw => name.includes(kw));
}

function score(tags) {
  let s = 0;
  if (tags.phone || tags['contact:phone'])                      s += 28;
  const social = tags['contact:facebook'] || tags.facebook ||
                 tags['contact:instagram'] || tags.instagram;
  if (social)                                                    s += 22;
  if (tags.opening_hours)                                        s += 12;
  if (tags['addr:street'] && tags['addr:housenumber'])           s += 12;
  if (tags.email || tags['contact:email'])                       s += 8;
  if (tags.amenity && HOT_AMENITIES.test(tags.amenity))          s += 12;
  else if (tags.shop)                                            s += 8;
  if (tags.cuisine)                                              s += 3;
  if (tags['addr:city'])                                         s += 2;
  if (tags['contact:whatsapp'] || tags.whatsapp)                 s += 3;
  return Math.min(100, s);
}

async function geocode() {
  const url = `${NOMINATIM}?q=${encodeURIComponent(LOCATION)}&format=json&limit=1`;
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'en' },
  });
  if (!res.ok) throw new Error(`Nominatim ${res.status}`);
  const data = await res.json();
  if (!data.length) throw new Error(`Could not geocode "${LOCATION}"`);
  return { lat: parseFloat(data[0].lat), lon: parseFloat(data[0].lon) };
}

async function fetchMirror(url, body) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 25000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      body,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': UA,
        'Referer': 'https://www.openstreetmap.org/',
      },
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return data.elements || [];
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error(`Mirror ${url} timed out after 25s`);
    }
    throw new Error(`Mirror ${url} failed: ${err.message}`);
  } finally {
    clearTimeout(t);
  }
}

function pad(str, len) {
  const s = String(str);
  return s.length >= len ? s.slice(0, len) : s + ' '.repeat(len - s.length);
}

(async () => {
  process.stderr.write(`\nLeadFinder scanning ${LOCATION} (${RADIUS}m, ${CATEGORY})...\n`);

  const { lat, lon } = await geocode();
  process.stderr.write(`Geocoded: ${lat.toFixed(4)}, ${lon.toFixed(4)}\n`);

  const query = buildQuery(lat, lon);
  const body = new URLSearchParams({ data: query }).toString();

  process.stderr.write(`Querying Overpass (racing ${MIRRORS.length} mirrors)...\n`);
  const elements = await Promise.any(MIRRORS.map(m => fetchMirror(m, body)));
  process.stderr.write(`Raw results: ${elements.length}\n`);

  const catTypes = {
    shop: ['shop'], food: ['amenity'], service: ['office', 'amenity'], all: ['shop', 'amenity', 'office'],
  }[CATEGORY] || ['shop', 'amenity', 'office'];

  const leads = elements
    .filter(el => {
      const t = el.tags || {};
      if (!t.name) return false;
      if (t.website?.trim()) return false;
      if (isFranchise(t)) return false;
      return catTypes.some(k => t[k]);
    })
    .map(el => {
      const t = el.tags || {};
      const lat2 = el.lat ?? el.center?.lat ?? null;
      const lon2 = el.lon ?? el.center?.lon ?? null;
      return {
        name: t.name,
        type: t.shop || t.amenity || t.office || 'business',
        phone: t.phone || t['contact:phone'] || '',
        street: t['addr:street'] ? `${t['addr:housenumber'] || ''} ${t['addr:street']}`.trim() : '',
        score: score(t),
        lat: lat2,
        lon: lon2,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 50);

  process.stderr.write(`After filter: ${leads.length} leads\n\n`);

  const header = `${'#'.padEnd(3)} ${pad('Score', 6)} ${pad('Name', 28)} ${pad('Type', 16)} ${pad('Phone', 16)} Street`;
  console.log(header);
  console.log('-'.repeat(header.length));

  leads.forEach((l, i) => {
    const rank = String(i + 1).padStart(2) + '.';
    const sc   = `${l.score}`.padStart(3) + '/100';
    const maps = l.lat != null ? ` https://maps.google.com/?q=${l.lat},${l.lon}` : '';
    console.log(`${rank} ${sc} ${pad(l.name, 28)} ${pad(l.type, 16)} ${pad(l.phone || '-', 16)} ${l.street || '-'}${maps}`);
  });

  console.log(`\n${leads.length} leads in ${LOCATION} (${RADIUS}m). Score = phone+social+hours+address.`);
})().catch(err => {
  console.error('\nLeadFinder error:', err.message);
  if (err instanceof AggregateError) {
    for (const e of err.errors) {
      console.error(' -', e.message);
    }
  }
  process.exit(1);
});
