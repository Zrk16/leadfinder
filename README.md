# LeadFinder

Scan any town for independent local businesses with no website. Ranked by how reachable they are. Franchises filtered out. Zero API keys. No install.

```
node leadfinder.mjs "Brooklyn, NY" 2000 food
```

```
#   Score  Name                         Type             Phone            Street
--------------------------------------------------------------------------------
 1.  91/100 Valentina's Bakery           bakery           +1 718 555 0142  233 Smith Street https://maps.google.com/?q=...
 2.  87/100 Park Slope Auto              car_repair       +1 917 555 0381  14 Flatbush Avenue https://maps.google.com/?q=...
...
```

## What it does

Queries OpenStreetMap via Overpass API for businesses that have a name but no `website` tag. Filters out chains and franchises. Scores each lead 0-100 based on signals that indicate they are reachable and likely to want a website:

| Signal | Points |
|--------|--------|
| Has phone number | +28 |
| Has Facebook or Instagram (but no site) | +22 |
| Has opening hours | +12 |
| Has full street address | +12 |
| Hot business type (cafe, salon, restaurant...) | +12 |
| Has email | +8 |
| Has city in address | +2 |
| Has WhatsApp | +3 |
| Has cuisine tag | +3 |

**Score guide:**
- 70-100: Hot lead. Phone + social. Pitch now.
- 40-69: Warm. Worth approaching.
- 0-39: Cold. Little data.

## Requirements

Node.js 18 or newer. No npm install needed. Uses only the Node.js standard library and built-in `fetch`.

## Usage

```bash
node leadfinder.mjs "<location>" <radius_meters> <category>
```

| Argument | Default | Options |
|----------|---------|---------|
| location | `Makati, Manila` | Any city, neighborhood, or address |
| radius | `2000` | Meters. 1000 = tight, 5000 = wide |
| category | `all` | `all`, `food`, `shop`, `service` |

**Examples:**

```bash
# Cafes and restaurants in Shoreditch, London within 1km
node leadfinder.mjs "Shoreditch, London" 1000 food

# All businesses in a specific neighborhood
node leadfinder.mjs "Mission District, San Francisco" 2000 all

# Shops only in a 3km radius
node leadfinder.mjs "Williamsburg, Brooklyn" 3000 shop
```

## User-Agent (OSM usage policy)

OpenStreetMap requires a meaningful User-Agent string. By default this tool uses the repo URL. Set `LEADFINDER_CONTACT` to your own email or project URL to identify your requests:

```bash
LEADFINDER_CONTACT="you@example.com" node leadfinder.mjs "Tokyo" 2000 food
```

## Install (for your own machine)

```bash
# Download the script
curl -O https://raw.githubusercontent.com/Zrk16/leadfinder/main/leadfinder.mjs

# Run it
node leadfinder.mjs "Your City" 2000 all
```

Or clone the repo:

```bash
git clone https://github.com/Zrk16/leadfinder.git
cd leadfinder
node leadfinder.mjs "Your City" 2000 all
```

## Franchise filter

Removes anything with an OSM `brand` tag plus a list of 100+ chain keywords covering fast food, banks, convenience stores, fuel stations, pharmacies, clothing, hotels, and more. Independent only.

## Data source

Live data from [OpenStreetMap](https://www.openstreetmap.org) via [Overpass API](https://overpass-api.de). Races 4 mirrors in parallel, uses whichever responds first. Results reflect what is mapped in OSM for your area, which varies by city.

## License

MIT
