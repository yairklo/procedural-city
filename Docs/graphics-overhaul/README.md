# Graphics overhaul: index

Branch `graphics/cinematic-overhaul`, based on `city-polish` at `bf6e446`. Everything needed to check the work is in this folder.

## Read

| File | Content |
|---|---|
| `STATUS.md` | where the work stands |
| `DECISIONS.md` | each decision, the reason, and the image or test behind it |
| `VISUAL_REVIEW.md` | what got better, what is still weak, what nobody has checked |
| `RENDERING_EXPERIMENT.md` | one street in four versions: game before, two in Blender, game now |
| `HANDOFF.md` | rules, commands, open tasks |
| `BASELINE.md`, `ART_DIRECTION.md`, `MASTER_PLAN.md`, `AGENT_ASSIGNMENTS.md`, `ASSET_LICENSES.md` | starting point, visual target, plan, roles, sources |

## Look

| Folder | Content |
|---|---|
| `shots/pairs/` | before and after side by side, 19 fixed cameras |
| `shots/before/`, `shots/after/` | the same images, full size. "After" is quality High |
| `experiment/` | versions A-D, rounds of version C, `comparison.jpg` |
| `evidence/character/` | the Rabbi: close-ups, walk, run, glide, landing, foot slide numbers; the tallit problem and its fix |
| `evidence/crowd/`, `evidence/vegetation/` | people, vehicles, plants |
| `evidence/rounds/` | the lead's working rounds in order, 01 to 14 |
| `evidence/video/` | the Rabbi running, sprinting and jumping, recorded on a virtual clock (not real speed) |
| `evidence/bench-preliminary/` | contaminated measurements, kept for the record only |

"Before" in `evidence/crowd` and `evidence/vegetation` is the integration branch just before that work, not the original game.
Images in `evidence/` are compressed to at most 2000 px.

## Repeat

    npm install && npm test
    npx vite build && npx vite preview --port 5199 --host 127.0.0.1
    node tools/capture/capture.mjs --out <new folder> --query quality=high --only 01,09

Cameras are fixed, but people, cars and clouds move, so images are not identical pixel by pixel.
