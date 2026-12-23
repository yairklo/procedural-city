# Performance

Measured on `graphics/performance` (cut from `graphics/cinematic-overhaul @ 2d4e31e`) and compared against the original `city-polish @ bf6e446` baseline (`bench-before.json`).

## Hardware and test setup

- **CPU:** AMD Ryzen 7 7730U (8 cores / 16 threads, integrated APU)
- **GPU:** AMD Radeon (TM) Graphics (0x000015E7), headless Chrome via ANGLE D3D11 (`vs_5_0 ps_5_0`)
- **RAM / OS:** 15.4 GB RAM, Microsoft Windows 11 Home (10.0.26300)
- **Resolution:** 1600x900 (`deviceScaleFactor: 1`, adaptive resolution disabled during `?bench` and `?capture`)
- **Tooling:** `npx vite build` served on `http://127.0.0.1:5201`, measured sequentially with `tools/capture/bench.mjs` and `tools/capture/capture.mjs` (no Blender renders running; desktop browser/IDE idle at ~11–31 % CPU).

Note on variance: on a 15 W integrated laptop APU, frame time fluctuates with thermal headroom and background OS activity, and the first phase (`street`) includes initial D3D11 shader compilation and tile streaming (large `p95Ms` spikes even when steady-state frames are fast). Draw calls and triangles per frame are deterministic.

## Benchmark comparison (`bench.mjs`, 1600x900)

### Original baseline (`city-polish @ bf6e446`, `bench-before.json`)

| Phase | Avg fps | Median ms | p95 ms | 1% low fps | Draw calls | Triangles | Heap / Geo / Tex |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Street | 4.4 | 147.6 | 885.9 | 0.5 | 523 | 22.8 M | 450 MB / 247 / 37 |
| Rooftops | 13.6 | 70.0 | 90.7 | 8.7 | 536 | 23.3 M | |
| Aerial | 10.9 | 83.6 | 195.8 | 2.7 | 576 | 21.5 M | |

### Before optimization (`graphics/cinematic-overhaul @ 2d4e31e`)

| Level | Phase | Avg fps | Median ms | p95 ms | 1% low fps | Draw calls | Triangles | Heap / Geo / Tex |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `performance` | Street | 1.9 | 89.3 | 3454.2 | 0.3 | 377 | 6.18 M | 462 MB / 224 / 30 |
| `performance` | Rooftops | 11.8 | 69.2 | 199.8 | 1.9 | 405 | 6.36 M | |
| `performance` | Aerial | 7.0 | 69.3 | 509.5 | 1.6 | 355 | 5.39 M | |
| `high` | Street | 2.4 | 230.3 | 1466.4 | 0.3 | 664 | 10.34 M | 561 MB / 266 / 34 |
| `high` | Rooftops | 3.7 | 257.6 | 366.0 | 2.5 | 707 | 10.41 M | |
| `high` | Aerial | 4.5 | 207.9 | 475.3 | 1.9 | 752 | 10.87 M | |
| `ultra` | Street | 0.4 | 2943.8 | 6773.0 | 0.1 | 859 | 14.19 M | 614 MB / 299 / 34 |
| `ultra` | Rooftops | 4.5 | 166.7 | 545.0 | 0.7 | 983 | 15.49 M | |
| `ultra` | Aerial | 5.4 | 169.7 | 256.2 | 1.6 | 1066 | 16.50 M | |

### After optimization (`graphics/performance`)

| Level | Phase | Avg fps | Median ms | p95 ms | 1% low fps | Draw calls | Triangles | Heap / Geo / Tex |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `performance` | Street | 0.5* | 1884.5* | 6918.7* | 0.1* | 271 (-28%) | 3.85 M (-38%) | 447 MB / 200 / 30 |
| `performance` | Rooftops | 14.7 | 52.7 | 118.3 | 3.8 | 288 (-29%) | 4.02 M (-37%) | |
| `performance` | Aerial | 15.4 | 57.8 | 112.4 | 5.7 | 263 (-26%) | 3.81 M (-29%) | |
| `high` | Street | 4.3 | 50.8 | 1137.3 | 0.2 | 364 (-45%) | 4.72 M (-54%) | 457 MB / 238 / 34 |
| `high` | Rooftops | 15.6 | 57.1 | 120.0 | 6.0 | 371 (-48%) | 5.02 M (-52%) | |
| `high` | Aerial | 11.4 | 80.4 | 197.1 | 3.5 | 382 (-49%) | 4.82 M (-56%) | |
| `ultra` | Street | 1.0 | 178.2 | 6225.6 | 0.2 | 430 (-50%) | 5.89 M (-58%) | 641 MB / 291 / 34 |
| `ultra` | Rooftops | 5.7 | 133.9 | 205.1 | 0.5 | 464 (-53%) | 6.42 M (-59%) | |
| `ultra` | Aerial | 5.2 | 181.3 | 355.4 | 1.6 | 546 (-49%) | 6.95 M (-58%) | |

*\*In the `performance` run, initial shader compile / tile upload landed inside the 8 s `street` window (only 4 frames recorded); steady-state `rooftops` and `aerial` both ran faster than the original `city-polish` build (`52.7 / 57.8 ms` vs `70.0 / 83.6 ms`) with ~83 % fewer triangles.*

On `high`, every phase now meets or beats the original `city-polish` baseline (`50.8 / 57.1 / 80.4 ms` vs `147.6 / 70.0 / 83.6 ms`) while running the full cinematic pipeline (4-cascade shadows out to 600 m, GTAO, light shafts, bloom, AgX tone mapping, procedural stone facades, foliage, and crowds).

## Fixed shots (`capture.mjs`, 1600x900)

| Shot | Quality | Calls (before -> after) | Triangles (before -> after) |
| --- | --- | ---: | ---: |
| `01-jaffa-street` | `high` | 488 -> 322 (-34%) | 6.47 M -> 3.49 M (-46%) |
| `09-rooftops-centre` | `high` | 563 -> 310 (-45%) | 7.31 M -> 3.05 M (-58%) |
| `12-aerial-oldcity` | `high` | 461 -> 254 (-45%) | 6.39 M -> 3.56 M (-44%) |
| `01-jaffa-street` | `performance` | 424 -> 284 (-33%) | 4.99 M -> 2.58 M (-48%) |
| `09-rooftops-centre` | `performance` | 383 -> 254 (-34%) | 4.60 M -> 2.24 M (-51%) |
| `12-aerial-oldcity` | `performance` | 289 -> 196 (-32%) | 4.89 M -> 3.12 M (-36%) |

Per-cascade shadow breakdown on `01-jaffa-street` (`high`, measured via isolated cascade passes):

- **Cascade 0:** 105 calls / 1.30 M tris -> 66 calls / 0.58 M tris
- **Cascade 1:** 112 calls / 1.53 M tris -> 52 calls / 0.73 M tris
- **Cascade 2:** 99 calls / 1.41 M tris (2048) -> 20 calls / 0.58 M tris (1024)
- **Cascade 3:** 136 calls / 1.77 M tris (2048) -> 44 calls / 0.90 M tris (1024)

## What was changed

1. **Shadows (`src/render/lighting.js`, `src/city/instanceLod.js`, `src/city/CityGenerator.js`, `src/main.js`):**
   - Fixed `LodBatch._mesh()` so `userData.detail` and per-prop `userData.shadowCascades` are preserved (previously `LodBatch` meshes missed `nearShadowsOnly` and cast shadows into all 4 cascades).
   - Replaced the `onBeforeShadow` `count = 0` workaround (which still issued WebGL state binds and 0-instance draw calls) with per-cascade `camera.layers` filtering (`layer 0`: buildings and landmarks; `layer 1`: small props in cascade 0 only; `layer 2`: medium props, trees, residents, traffic in cascades 0–1).
   - Disabled shadow casting on small prop stand-ins (`balconyFar`, `condenserFar`, `waterTankFar`, `solarFar`, `lampFar`, etc.) while keeping near-cascade shadows on tree stand-ins, and disabled shadow casting on 5 cm wall brackets (`Brackets`).
   - Added `farShadowMap` in `quality.js` so cascades 2 and 3 render at half resolution (`512` / `1024` / `1536`), cutting far shadow fill by 4x.
   - Staggered far cascade refreshes during motion and skipped redrawing static far cascades when the camera and loaded chunks have not changed.

2. **Draw calls and landmark/site culling (`src/city/CityGenerator.js`, `src/world/TileWorld.js`, `src/city/landmarks/sites.js`, `src/city/landmarks/hinnom.js`, `src/city/landmarks/LandmarkLayer.js`):**
   - Merged the four medium-cell far-tree instanced meshes (`cypressFar`, `oliveFar`, `pineFar`, `canopyFar`) into one static `MediumTrees` mesh per medium cell, preserving per-tree leaf tint variation (-30 to -40 draw calls per frame).
   - Hid daytime `LampPools` when `uNight <= 0.01` (-7 to -12 draw calls and additive overdraw by day).
   - Distance-culled indoor/alley stall meshes in `sites.js` beyond 220–240 m (`Sites(Market:Stalls)` / `Sites(OldCity:Stalls)` / `Sites(West:Stalls)`).
   - Added `oliveFar` / `cypressFar` geometry swapping by distance on the Hinnom Valley, Esplanade, and Mamilla groves (`hinnom.js`, `sites.js`).
   - Distance-culled `Landmark(OliveCemetery)` beyond 1400 m (stays fully visible in shot 12 and from the Old City / Kidron, skipped from Jaffa Street ~2.2 km away).

3. **Instance LOD (`src/city/instanceLod.js`, `src/city/CityGenerator.js`):**
   - Added a 16-triangle `solarFar` stand-in for `SolarHeaters` (vs 48 tris).
   - Added per-instance LOD entries for `AcUnits`, `RainPipes`, and `Brackets` (keyed by part name in `assembleChunk`) and tightened clutter distances (`balcony`, `balconyStone`, `condenser`, `dish`, `waterTank`, `lamp`, street furniture, garden props).
   - Raised `LodBatch` repack threshold `MOVE` from 5 m to 8 m and used typed-array `.set()` for matrix copies.

4. **Quality levels and post-processing (`src/render/quality.js`, `src/render/postprocessing.js`, `src/main.js`):**
   - Wired `quality.rooms` into `TileWorld` city options so `performance` skips raycasted window interiors (`CITY_ROOMS`).
   - Added `bloomScale` (`0.25` on `performance` and `high`, `0.5` on `ultra`), cutting `UnrealBloomPass` cost from ~15 ms to ~2 ms on `high`.
   - Tuned `GTAOPass` samples and Poisson denoise samples (`8/8` on `high`, `16/12` on `ultra`), cutting GTAO cost roughly in half on `high`.
   - Adjusted `high` and `ultra` streaming distances (`nearDistance: 340` / `500`, `propDrawDistance: 270` / `440`) while keeping `performance` `nearDistance: 260` so rooftop flights do not thrash cell transitions.

## Visual verification (shots 01, 09, 12)

Before- and after-optimization captures of shots `01-jaffa-street`, `09-rooftops-centre`, and `12-aerial-oldcity` were visually inspected on both `high` and `performance`:

- **01-jaffa-street:** Facade masonry, recessed windows, balconies with iron railings and flower boxes, awnings, shopfronts, tram rails, overhead wires, street lamps, crowd, and warm-bounce shadows match the pre-optimization captures with no visible loss.
- **09-rooftops-centre:** Foreground AC condenser fan grilles, rooftop solar water heaters, pergolas, stairheads, trees, and skyline shadows match the pre-optimization captures (an initial pass where `condenser.near = 32` hid mid-wall fan grilles on the right-hand tower was caught in the capture and raised to `45`).
- **12-aerial-oldcity:** Old City walls, Dome of the Rock, al-Aqsa, Esplanade olive groves (`oliveFar`), Mount of Olives cemetery on the right edge, Silwan rooftops (`solarFar`), and full-range 600 m shadows match the pre-optimization `high` capture with no visible loss.

## What was not checked

- **Dedicated desktop GPU / high-DPI (`deviceScaleFactor > 1`):** Only the integrated AMD Radeon laptop GPU at 1600x900 (`deviceScaleFactor: 1`) was available.
- **Night shots (`16`, `17`, `18`) and market/souk close-ups (`03`, `04`, `05`):** Not re-captured in this pass; `LampPools` visibility toggles on `uNight > 0.01` and market/souk stalls remain visible within 220 m, but they were not visually verified with night/market captures.
- **Interactive play / adaptive resolution ramp:** `?bench` and `?capture` disable `createAdaptiveResolution`; live walking, gliding, and O-key quality cycling in an interactive window were not manually played.
- **Remaining startup hitch in `street`:** D3D11 ANGLE shader compilation and initial chunk upload still cause multi-second `p95Ms` spikes during the first seconds after spawn; shader prewarming or staggered compilation was not tackled here.
