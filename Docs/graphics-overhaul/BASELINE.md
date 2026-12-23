# Baseline (city-polish @ bf6e446)

Screenshots: `shots/before/`, made with `node tools/capture/capture.mjs`. Camera positions: `tools/capture/shots.mjs`. Numbers: `bench-before.json`.
Tests: 93 of 93 passed. The production build passed.

## Scores (1-10), from the screenshots

These are the lead's own scores; they set priorities and prove nothing by themselves.

| Area | Score | What is visible |
|---|---|---|
| Geometry | 3 | Buildings are extruded prisms. Windows are painted on flat walls and are cut off at corners and at the roof line (01, 09, 13). |
| Materials | 4 | Ashlar pattern reads well close up. Tile roofs are pure red (10), asphalt is black (08, 11). |
| Lighting | 3 | Shaded ground and walls are teal (01, 03, 09): skylight with no warm bounce. |
| Shadows | 5 | Stable and soft, but their colour is wrong. |
| Colour | 3 | Teal, pure red and saturated green compete. |
| Atmosphere | 4 | Haze is one flat beige with no link to the sun. No clouds. |
| Proportions | 5 | The layout is real. Street walls are too uniform in height. |
| Repetition | 3 | Identical shops, balconies and window spacing along whole blocks. |
| Animation | 5 | Five clips. No walk, no lean, visible foot sliding risk. |
| Scale | 5 | Correct sizes; little small detail to prove it. |
| Motion quality | - | Not judged from stills. |
| Jerusalem identity | 5 | Stone, signs, tram and walls are there. Roofs, where the player flies, are empty slabs (10, 11). |

Also: the area below the Old City is a bare beige plane (12), trees are large flat facets (08), the Rabbi is realistic while the crowd looks like toys (15), the night sky is brown (17).

## Performance, original build

Ryzen 7 7730U laptop, integrated AMD Radeon Graphics, 15.4 GB RAM, Windows 11, Chrome through ANGLE D3D11, 1600x900.

| Phase | Average fps | Median ms | Draw calls | Triangles per frame |
|---|---|---|---|---|
| Street | 4.4 | 147.6 | 523 | 22.8 M |
| Rooftops | 13.6 | 70.0 | 536 | 23.3 M |
| Aerial | 10.9 | 83.6 | 576 | 21.5 M |

The street phase runs first and includes tile streaming. This is a weak integrated GPU. It says nothing about a gaming PC, and none was available.
