# Rendering experiment: one street, four versions

Jaffa Street, same place and camera (shot 01). Side by side: `experiment/comparison.jpg`. How B and C were made: `experiment/NOTES.md`.

| Version | What it is | Image |
|---|---|---|
| A | the original game, people hidden | `experiment/A-nopeople.jpg` |
| B | A's geometry and materials, lit by Blender Cycles | `experiment/B-cycles.jpg` |
| C | art target: new geometry, materials and light in Cycles | `experiment/C-cinematic.jpg` |
| D | the improved game, High, real time, free camera | `experiment/D-game.jpg` |

Not strictly equal: A, B and C differ from D in people; the sun is at 32 degrees in A and B, 28 in C; C's house fronts and shop names are invented.

## What each step added

- **A to B, light only:** warm shade instead of teal. The picture still reads as a game: painted windows, flat walls, repeated shops. Better light alone is not enough.
- **B to C, geometry and materials:** the largest jump. Openings 20-30 cm deep, cornices, varied fronts, trees, small stones between the rails.
- **A to D, in the game:** recessed windows drawn in the shader, stone with varied tone, sixteen shopfronts, balconies and shutters, new sky and colour, new people and plants.

## What D still loses against C

1. No street trees at this spot, so the middle distance is empty.
2. Long blocks remain one front with one roof line; C splits them and adds cornices.
3. No soft bounced light: shaded walls are filled by a constant tint.
4. The ground between the rails is the same paving, not small setts; the rails look like flat ribbons.
5. Openings have depth only in the shader, so their outline stays flat at grazing angles.

## Cost

| | A | B | C | D |
|---|---|---|---|---|
| Time per frame | see PERFORMANCE.md | 449 s | 831 s | see PERFORMANCE.md |
| Triangles | about 22.8 M (street flight) | 0.33 M | 2.84 M | 6.5 M (this shot) |

B and C times are CPU renders at 1600x900 on a shared machine: upper bounds.
A's triangles come from the benchmark and count every shadow pass; they are not the same measure as B and C.

The baked limestone set (`public/textures/stone`, 0.5 MB) is in the repository but the game does not use it yet.

## Decision

Stay with Three.js and keep detail procedural: it covers the whole streamed city without per-building downloads.
Use Blender as the art target and for baking tileable textures, not for baking the city's light: the city is streamed
and changes between day and night, so unique lightmaps would cost memory for every block and time of day.

Next, by visual gain: street trees and front splitting on main streets, setts and real rails, cornices, a bounce term in the shade.
