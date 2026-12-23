# Phase 2 decisions

| # | Decision | Why | Check |
|---|---|---|---|
| 1 | Haze starts far out and turns blue when thin, pale when thick | It covered the street itself and gave every layer the same beige | `haze/before-after.jpg` |
| 2 | Sun shafts cut from 0.30 to 0.13; shade a little darker and cooler | Compared with shafts off, they were the milk in shot 13 | same, 13 |
| 3 | The far ridge follows the camera's height and has nearer ridges in front | It sank below the horizon in flight and left a torn strip in shot 11 | same, 11 |
| 4 | Dust in the air is smaller and much fainter by day | It read as white specks in the sky (independent review) | same, 13 |
| 5 | Wave 1 runs few agents at once and heavy jobs queue | The computer had under 3 GB of free memory | `PLAN.md` |
| 6 | Baking and indirect light come after E1, not beside it | They must be tested on E1's geometry | `PLAN.md` |
| 7 | Facades come from a pure planner (`src/city/architecture/`) with a separate geometry builder | One plan can feed near geometry, the far shader and tests; styles stay data. A building's style is a guess: the map has no age or material | `ARCHITECTURE.md`, `architecture/*.jpg` |
| 8 | `graphics/performance` (56412ad) merged before facade work starts | About half the triangles and draw calls; 8 views compared by the lead, night and market included, with no visible loss. Fast flight and long play not checked yet | `../PERFORMANCE.md` |

## Independent art review 1

`reviews/art-1-blind.md` (key: `reviews/art-1-key.json`). The new look was preferred in 19 of 19 pairs, five of them narrowly.
The reviewer notes that the two styles are easy to tell apart, so these are not 19 independent votes. Overall about 4.5 of 10.

Accepted, in this order: split fronts with cornices and plinths; designed ground and real rails; street trees; shop depth;
Old City and Western Wall; night light from visible sources; plots between buildings seen from the air; pedestrians.
Bugs accepted: torn necklines, the tower above the Western Wall, the scrap on the Rabbi's coat, old lighting in the character images.
Still open from it: shot 08 has a washed-out road.
