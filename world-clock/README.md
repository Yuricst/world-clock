# World Time Map

Interactive world clock with a live day/night map. Click a city, search the list, or drag the map / scrubber to explore any hour of the day.

**Live:** [https://yuricst.github.io/world-clock/](https://yuricst.github.io/world-clock/)

## Features

- Full-bleed equirectangular world map with Natural Earth land outlines
- Astronomically approximated solar terminator (day / night)
- 30 major cities with DST-correct local times via `Intl`
- Pin multiple cities at once — labels stay on the map (saved in `localStorage`)
- Time scrubber (±12 hours) and horizontal map drag (one map width = 24h)
- City search, 12h / 24h toggle, UTC offset ribbon

## Run locally

Serve the folder over HTTP (ES modules require a local server):

```bash
# from repo root
npx --yes serve world-clock -p 4173
```

Then open [http://localhost:4173](http://localhost:4173).

Or with Python:

```bash
python3 -m http.server 4173 --directory world-clock
```

## Stack

Vanilla HTML, CSS, and ES modules. Map land data loads from `world-atlas` + `topojson-client` on jsDelivr. No build step.
