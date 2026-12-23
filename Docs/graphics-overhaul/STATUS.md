# Status

Phase: baseline finished, wave 1 starting. See `MASTER_PLAN.md`.

## 2026-12-23, evening: core wave done

On `graphics/cinematic-overhaul`, 98/98 tests pass:

- Light, sky, haze and post pipeline (`src/render/`), three quality levels (`?quality=`, O key).
- Facades with shader depth (`src/city/stoneMaterial.js`, layout in `facade.js`), roofs (`RoofKit.js`),
  sixteen modern shopfronts (`ShopArt.js`), street details (`StreetKit.js`), terraced hillsides,
  landmark windows with stone surrounds.
- Per-instance detail levels (`instanceLod.js`): 55 M -> about 9 M triangles in shot 09 after the
  facade details had raised it.

Known gaps: frame time has not been benchmarked since the baseline. The numbers printed by
capture.mjs were taken while other jobs used the CPU and GPU, so they are not performance results.
Shots 06 and 19 were moved / added: retake their "before" images from the original build.

Running, each on its own branch, not merged yet: `graphics/vegetation`, `graphics/character`,
`graphics/crowd`, `graphics/blender-experiment`.

Next: check and merge those by PR, version D and the A-D comparison, market, performance,
independent visual review, videos, final PR to `city-polish` (for the owner to merge).
