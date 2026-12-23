# Master plan

1. Baseline: fixed cameras, audit, performance. **Done.**
2. Experiment A-D on Jaffa Road (`RENDERING_EXPERIMENT.md`).
3. Wave 1: light, air, grade; real wall depth and rooftops; vegetation; the Rabbi.
4. Wave 2: quality levels and optimisation; market and streets; crowd.
5. Review rounds with an independent reviewer, then fixes.
6. Videos, comparisons, final PR to `city-polish` (not merged without the owner).

## Findings that shape the plan

- Walls are flat planes and everything on them is drawn by one shader. The cheapest big gain is real depth in that shader (recess and rooms) plus real geometry for the silhouette (parapets, cornices, roof clutter).
- The world is generated from map data in the browser, so lightmaps for the whole city are not practical. Baking fits reusable kits (tiling stone, props), not streets.
- 22 M triangles per frame come mostly from small props drawn in several shadow cascades. That is the first optimisation target.
