# Rendering experiment: versions B and C

Same place and camera as `shots/before/01-jaffa-street.jpg` (31.7832247, 35.2177684, 1.7 m, heading 124, pitch 4, vertical fov 62).

| File | What it is |
|---|---|
| `A-nopeople.jpg` | the game today, people hidden: the fair partner of B |
| `B-cycles.jpg` | the game's geometry and materials, lit by Cycles |
| `C-cinematic.jpg` | art target. `C-round1..5.jpg` are the steps, `C-detail-tele.jpg` is a longer lens from the same point |
| `stone-3x3.jpg` | 3 x 3 tiling of `public/textures/stone/` under a plain directional light |

## Version B

**Faithful:** geometry as the game streams it at this point (buildings and ground to about 420 m, props to 130 m); vertex colours and `aFacade`; the stone, window, shop, roof, paving, asphalt and curb shaders ported line by line from GLSL to OSL; the shop atlas; sun direction (elevation 32, azimuth 250); fog, grade tint, vignette and ACES curve recreated in `grade_b.py`.

**Not faithful:**
- People, the player and night light pools are left out.
- The painted blue "sky reflection" on window glass is removed; Cycles reflects the real scene.
- The footfall mask on the ground is a constant. Foliage's small fake emission, bloom and GTAO are left out.
- Exposure is 1.05 instead of the game's 0.78, chosen by eye so that sunlit stone looks similar.
- Sky: Blender's NISHITA model has single scattering only and came out too dark (measured sky/sun ratio on the ground 0.14), so its diffuse part is multiplied by 1.7. The 0.2-0.25 it aims for is a general figure, not a measurement for this place.
- Paving sheets do not cast shadows. They float 4-6 cm above the terrain and showed black gaps.

## Version C

Same street line, building footprints, ground slope, tram line and sun azimuth. Everything visible within about 150 m is new. **The sun is at 28 degrees, not 32** (the art direction's range), so B and C do not have identical light. Long blocks are split into narrower fronts of different heights: that is a design choice, not survey data. Shop names are invented.

| Round | Added | Effect |
|---|---|---|
| 1 | real openings with 20-30 cm reveals, rooms, shutters, balconies, cornices, stone shader, trees, furniture | the largest jump: walls get thickness and shadow lines |
| 2 | exposure, thinner haze, clouds, brighter shops | removes the milky look |
| 3 | people, tram, small street objects, closed rail grooves | scale, and an end point for the eye |
| 4 | greyer paving, lamp and pigeons in front, blade signs | walls separate from the ground; near, middle and far |
| 5 | warmer and brighter grade, corrected heads and collars | sunlit stone reads as sunlit |

## Settings and measured times

Ryzen 7 7730U, CPU only, 6 threads, Blender 4.5.10, other agents working at the same time, so times are upper bounds. OpenImageDenoise, adaptive sampling, up to 8 bounces (6 diffuse).

| Image | Size | Max samples | Render time | Triangles (as rendered / unique) |
|---|---|---|---|---|
| B | 1600x900 | 128, threshold 0.02 | 449 s | 334,915 / 334,915 |
| C | 1600x900 | 112, threshold 0.025 | 831 s | 2,837,814 / 2,171,610 |
| C round 4 preview | 960x540 | 40 | 216 s | 2,800,766 / 2,134,562 |

Building scene C takes 24 s more.

## Known weaknesses

**B:** the design's faults are now easier to see: windows cut at corners and the roof line, flat walls, repeated shops. Stone is orange because the game's warm tint is added to an already warm sun. The sky is darker than the game's.

**C:**
- On several shop signs the Hebrew and English overlap or run past the board.
- People are acceptable from about 20 m; the pair at the left at 13 m looks like dolls, and the woman's scarf reads as a bare head.
- The large near-left wall is lit almost from the front and stays rather flat. The foreground paving is clean and regular.
- Flowers in the hanging basket are small cubes. Dotted edges remain on the overhead wire and right rail, from haze computed on a depth pass without anti-aliasing.
- Street furniture and the tram are plausible, not modelled from references.

## Stone textures (`public/textures/stone/`, 496 kB together)

1024 x 1024, one tile = 2.90 m wide x 2.88 m high (8 courses of 0.36 m).
- `jerusalem_albedo.webp`: sRGB; linear mean 0.80 per channel; multiply by the building colour.
- `jerusalem_normal.webp`: linear, OpenGL, +Y up.
- `jerusalem_hrao.webp`: linear; R height (0..1 = 3.2 cm), G roughness, B ambient occlusion.

Tiling: no seam is visible at 3 x 3. In the raw bake the step across the edges is within the range of the joints and columns inside the tile. In the compressed normal map the horizontal edge is slightly stronger than other joints (26.7 against 17-21 of 255).
Individual gold and grey stones repeat visibly every 2.9 m, so vary the tone per building or per block in the shader.
