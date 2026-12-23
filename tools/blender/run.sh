#!/bin/bash
# ./run.sh c [args]  -> renders a version and grades it. Example: ./run.sh c --w 1600 --h 900 --spp 192 --out build/C_final
cd "$(dirname "$0")"; v=$1; shift; out=build/${v^^}; for ((i=1;i<=$#;i++)); do [ "${!i}" = --out ] && j=$((i+1)) && out=${!j}; done
"${BLENDER:-C:/Program Files/Blender Foundation/Blender 4.5/blender.exe}" -b --factory-startup --python-exit-code 1 -P version_$v.py -- "$@" 2>&1 | grep -E "RENDER|TRIS|GROUND|rror|File|Warn" 
python grade_$v.py $out.npz $out.jpg ${GRADE}
