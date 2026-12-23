# Assignments and file ownership

The machine has 8 cores, 15 GB RAM and one integrated GPU, so few agents run at once and roles are combined.
A file has one owner at a time. Need a change in someone else's file? Write it in your report.

| Role | Owner | Files |
|---|---|---|
| Art direction, lighting, atmosphere, post, stone, facades, integration | Lead | `src/render/*`, `src/city/CityGenerator.js`, `src/city/landmarks/materials.js`, `src/main.js`, docs |
| Blender pipeline, experiment versions B and C | Agent `blender` | `tools/blender/*`, `Docs/graphics-overhaul/experiment/*` |
| Vegetation and street props | Agent `vegetation` | `src/city/GardenKit.js`, `src/city/StreetProps.js`, `src/city/Boulevard.js` |
| Main character and animation | Agent `character` | `src/player/*` |
| Independent visual review | A fresh agent per wave | read only |

Rules: branch from `graphics/cinematic-overhaul`; run `npm test` and `npm run build`; look at real screenshots; no benchmarks while others render; never touch `main` or `city-polish`.
