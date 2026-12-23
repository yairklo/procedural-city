# Phase 2: plan and ownership

Goal from the owner: first prove one stunning street in real time (Jaffa Street, versions E1 and E2, target `../experiment/C-cinematic.jpg`),
then spread the systems that worked to the whole city. Three.js stays. `city-polish` and `main` are not touched, nothing is published or bought.

## Quality targets set by the owner (never to be reported without evidence)

Jaffa Street 9, architecture 9, stone 9, Old City 9, market 9, roofs 9, flight 9.5, day light 9, night 9, plants 8.5, the Rabbi 9, pedestrians 8.

## Waves

| Wave | Work |
|---|---|
| 1 | E1; stone materials; roofs; haze and horizon; architecture research and style data; independent review of the current version |
| 1b | baking and indirect light experiments, on top of E1 |
| 2 | E2; facade grammar; hybrid windows; paving and rails; street trees; indirect light |
| 3 | spread to the city; Old City and Western Wall; market; night; pedestrians; the Rabbi |
| 4 | integration, optimisation, long play tests, second independent review, videos, summary pull request |

## File ownership in wave 1

| Branch | Owns | Must not edit |
|---|---|---|
| `graphics/p2-e1` | `src/experiment/`, `public/models/experiment/`, `tools/blender/export_e1.py` | everything else, except one guarded hook in `src/main.js` |
| `graphics/p2-stone` | `src/city/stoneMaterial.js`, `src/city/landmarks/materials.js`, `public/textures/stone/`, `tools/blender/bake_*` | geometry, lighting |
| `graphics/p2-roofs` | `src/city/RoofKit.js`, new `src/city/roofs/`, the roof calls in `CityGenerator.js` | walls, ground, lighting |
| `graphics/p2-styles` | `src/city/architecture/` (data and pure functions), `phase-2/ARCHITECTURE.md` | existing files |
| lead | `src/render/atmosphere.js`, `src/render/surroundings.js`, documents, merges | |
| `graphics/performance` (another agent) | `quality.js`, `postprocessing.js`, `lighting.js`, `instanceLod.js`, `TileWorld.js`, `main.js` | nobody else edits these while it works |

## Rules on this computer

It is a laptop with integrated graphics and little free memory. Heavy jobs (Blender, browser captures, builds, full tests) run one
at a time through a shared lock. Frame rates measured while agents work are not results.
