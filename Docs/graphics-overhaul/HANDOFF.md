# Handoff

State: 2026-12-23. Integration branch: `graphics/cinematic-overhaul`. Start with README.md in this folder: it lists every document and image.

## Rules (from the owner)

- Do not merge to `main`, do not change `city-polish`, publish nothing, spend nothing without the owner's approval.
- The clone `../procedural-city` holds the owner's uncommitted changes: do not touch it.
- Keep map, movement, flight, collisions, day/night, controls, people, traffic, landmarks and streaming working.
- Work in your own clone or worktree, never in a folder where another agent is working, and use another port than 5198 and 5199.
- One branch per task, cut from `graphics/cinematic-overhaul`. `npm test` must pass before a commit.
- Do not raise a test's limit to make it pass (the Old City mesh is close to its 900,000-triangle budget).
- Judge by looking at captures, not by reading code. Report what was not checked.

## Tools

    npx vite build && npx vite preview --port 5199 --host 127.0.0.1
    node tools/capture/capture.mjs --out <new folder> --query quality=high --only 01,09
    node tools/capture/tris.mjs --only 09
    node tools/capture/bench.mjs --url http://127.0.0.1:5199 --out <file.json> --query quality=high
    node tools/capture/record.mjs --scene flight|street|rabbi --out <file.mp4> --query quality=high

The recorder runs on a virtual clock and waits for streaming: its videos show image quality, not speed or pop-in.
`flight` was tried at a low frame rate; `street` and `rabbi` have never been run.

## Tasks that suit another coding agent

1. **Performance.** With nothing else running: bench each quality level, record hardware, compare with
   `bench-before.json`, write PERFORMANCE.md. Then reduce cost (draw calls, shadows, LOD distances in
   `src/city/instanceLod.js`, levels in `src/render/quality.js`). Done: measured table and no visible loss in shots 01, 09, 12.
   Being done by another agent on `graphics/performance` (folder `procedural-city-perf`). Do not start it twice.
   **Finding for that task:** on High with a fresh browser profile, starting the game froze for seconds at a time.
   `tools/capture/stalls.mjs` shows the time inside `getProgramInfoLog`: the page waits for shader compilation, about 35 s
   in total in one run (other work was using the computer, so the size is rough). `src/` never calls
   `renderer.compileAsync`. Untested ideas: compile materials with `compileAsync` before showing them, build fewer shader
   variants, set `renderer.debug.checkShaderErrors = false` in production, start the benchmark once compilation is done.
2. **Before / after pairs.** Done: `shots/pairs/`. Retake `shots/after/` and the pairs after any visible change.
3. **Regression check by playing.** Walk, run, jump, glide, collide, day/night (N), quality (O), landmarks, traffic. Done: list of
   bugs with steps, and a fix with a test for each.
4. **Videos.** Run the three recorder scenes, fix camera paths that cross walls. Done: three mp4 files, watched to the end.
5. **Street names.** Hebrew / Arabic / English name plates on building corners, from the road names in the map data.
6. **Distant horizon.** A jagged edge shows on the right of shot 11 (`src/render/surroundings.js`).
7. **Vehicles at night.** Find a road with cars and a bus, check lights by day and night, fix what is wrong. Done: captures of each type.
8. **Licences.** (`pedestrians_pilot.glb` is no longer loaded by the game, but the file is still shipped.) The origin of `character.glb` and `pedestrians_pilot.glb` is unknown: ask the owner, update ASSET_LICENSES.md.

## Better kept with the art lead

The Rabbi, Blender work, street trees and house fronts, light and colour
grading, the stone shader, and the independent visual review.

## Art branches

| Branch | Content | Known at handoff |
| --- | --- | --- |
| `graphics/vegetation` | trees, plants, props | MERGED. Weak: large leaves near the camera, solid tree shadows |
| `graphics/character` | the Rabbi, gait, tallit cloth | MERGED. Weak: coat bulges over a bent knee, tallit bunches after a hard landing, low-poly hands; walking speed has no key |
| `graphics/crowd` | residents, vehicles | MERGED. Vehicle lights at night and the bus were never seen in the game. Weak: smooth headscarves, bunched groups, dark people at night, plastic car paint |
| `graphics/blender-experiment` | versions B and C, baked limestone textures | MERGED. See RENDERING_EXPERIMENT.md |

Their worktrees are under `.claude/worktrees/` and may hold uncommitted work: never delete them without checking.
