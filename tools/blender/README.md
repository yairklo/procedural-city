# Blender experiment tools (versions B and C)

Blender 4.5 LTS, CPU Cycles with OSL. Outputs go to `build/` (git-ignored). Python on the PATH needs numpy, scipy and Pillow.

```
npm ci
npx vite --host 127.0.0.1 --port 5207 --strictPort      # in another terminal
node tools/blender/export_scene.mjs                      # game geometry -> build/scene.{json,bin}, bazaar.png
GRADE="1.05 1" bash tools/blender/run.sh b --w 1600 --h 900 --spp 128 --out build/B_final
bash tools/blender/run.sh c --w 1600 --h 900 --spp 112 --noise .025 --out build/C_final
bash tools/blender/run.sh c --x 0 --y 0 --yaw 6 --pitch 0 --fov 17 --out build/detail   # any other view (metres from the camera)
blender -b --factory-startup --python-exit-code 1 -P tools/blender/bake_stone.py && python tools/blender/pack_stone.py
```

| File | Role |
|---|---|
| `export_scene.mjs` | meshes, instances, vertex colours and `aFacade` around shot 01 |
| `common.py` | working frame, camera, sky, render to `.npz` (linear colour + distance) |
| `version_b.py`, `game_stone.osl`, `game_ground.osl`, `game_common.h`, `grade_b.py` | version B |
| `version_c.py`, `kit.py`, `geo.py`, `people.py`, `jstone.osl`, `grade_c.py` | version C |
| `jlib.py` | mesh and node helpers copied from Logan View (MIT, notice inside) |
| `bake_stone.py`, `pack_stone.py` | `public/textures/stone/*` |

`version_c.py` loads David Bold and Arial Bold from `C:/Windows/Fonts` for the lettering. The fonts are not in the repository.
