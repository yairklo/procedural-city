# Decisions

Each entry: what was decided, why, and what to look at to check it. Paths are relative to this folder.
"Lead" is the coordinating agent, "owner" is the repository owner.

| # | Decision | Why | Check |
|---|---|---|---|
| 1 | Stay on Three.js; Blender is the art target and a texture tool | Better light on the old geometry was not enough; the big jump came from geometry and materials, which the game can draw | `experiment/comparison.jpg`, `RENDERING_EXPERIMENT.md` |
| 2 | No baked light for the city | The city streams in and changes from day to night; lightmaps would be needed for every block and time. Reasoned, not measured | `RENDERING_EXPERIMENT.md` |
| 3 | Windows, reveals, shutters and shops are drawn in the wall shader | Depth without triangles, for every building at once. Known limit: outlines stay flat at grazing angles | `src/city/stoneMaterial.js`, pair 01 |
| 4 | Storeys are counted down from the roof | Windows were cut off at the roof line | pairs 01 and 09 |
| 5 | Detail levels per instance (`src/city/instanceLod.js`) | Balconies and roof objects raised frames to 37-55 M triangles; now about 5-10 M | `node tools/capture/tris.mjs --only 09` |
| 6 | Warm bounce in shade, deeper sky, thin haze | Shaded stone was teal and the sky flat | pairs 01, 03, 11 |
| 7 | Wider stone palette per building | From the air the city was a single beige | `evidence/rounds/12-m3.jpg` |
| 8 | Old City triangle limit stays at 900,000; the market was trimmed to fit | Raising a limit to pass a test hides the cost | `test/` (sites geometry) |
| 9 | Shops darker by day, brighter at night | Shelves glowed as if lit at noon | `evidence/rounds/10-m1.jpg` against `11-m2.jpg` |
| 10 | Keep the Rabbi's model and identity; change cloth, gait and materials | The face was already strong; movement and fabric were weak | `evidence/character/before-after.jpg` |
| 11 | The tallit is simulated cloth instead of baked bones | It flapped alike at every speed, showed black blotches and passed through the body | `evidence/character/` |
| 12 | A run fills the tallit again | The owner saw that it moved less than before; the comparison confirmed it. Lift and flutter now grow with speed, a walk stays calm | `evidence/character/tallit-problem.jpg`, `tallit-fixed.jpg`, `evidence/video/rabbi-run.mp4` |
| 13 | New built-in residents; the rigged pilot pedestrian is no longer loaded | One style for the whole crowd; the pilot model's origin is also unknown | `evidence/crowd/` |
| 14 | Limits in `test/traffic.test.js` were raised (11 draw calls, 3600 triangles a car) | New vehicle types. Total vehicle triangles in shots 01 and 03 went down | `test/traffic.test.js` |
| 15 | Leaf-card plants instead of faceted ones | Trees looked like folded paper | `evidence/vegetation/` |
| 16 | Performance work belongs to the agent on `graphics/performance` | Two agents changing and measuring the same thing spoil each other's results | `HANDOFF.md` task 1 |

## Open

- The owner has not yet said whether the Rabbi and the corrected tallit are approved.
- Origin and licence of `character.glb` and `pedestrians_pilot.glb`.
- Keyboard movement is always 4.5 m/s, so players do not see the new walk. A walk key is optional.
