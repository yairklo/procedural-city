# Jerusalem architecture as data

What the facade engine knows about Jerusalem's buildings, and how far it can be trusted. The numbers live in `src/city/architecture/styles.js`; `grammar.js` turns a footprint into a plan of its walls (interface described at its top). Elevations of every variant: [`architecture/`](architecture/), drawn by `node tools/architecture/preview.mjs`.

**How sure each thing is**

- **[S]** sourced: a text listed below says it (about Jerusalem unless marked *analogue*).
- **[P]** read by eye from one or a few photographs listed below. The feature is real; the size in metres is my estimate.
- **[E]** estimate from general building knowledge, no source found.
- **[I]** invented so the game looks varied.

Nobody measured a building for this. All probabilities, all area weights and all area outlines are **[I]**. The families are a working simplification: real buildings mix them. The game may say "in the style of", not "this is what stood here".

## What the sources say

### All of Jerusalem

- Stone facing has been required since the first British years, and the rule still holds [S1, S2]. Today at least 70 % of a front is stone, courses are horizontal only, and stone-dressing types are defined by name [S3].
- Dressing types: *tubzeh* rough and projecting (about 5 cm in the Amman study, *analogue* [S4]), *taltish* and *musamsam* tooled, *mutabeh* finely tooled and flat [S3, S4].
- Course height: 25 cm is the common course until the 1930s and again later, 30–35 cm in samples of the 1900s, mixed 10–30 cm in the 1960s–70s, 40–50 cm in the late 1990s (*analogue*, Amman [S4]). The data uses these.
- Good stone faces the street. In 48 of 53 East Jerusalem houses of 1948–67 only the street front is ashlar, with rough stone at the sides and back [S5]. This is why each front has a `role` and `dressing`.
- Later cladding is 2–5 cm thick; load-bearing composite walls have 20–30 cm of stone [S6]. Hence deep reveals in old styles and shallow ones in new. The reveal figures themselves are [E].
- Later changes: added storeys show by their different stone [S5]; Beit Perlman, Jaffa 70, got two storeys on top of its two in 1955 [S7]; balconies were closed in widely in the 1970s [S8].

### By family

| Family | Where | What is sourced | What is not |
| --- | --- | --- | --- |
| **Ottoman Jerusalem** (`row`, `town`, `hall`) | Nahlaot, Mishkenot Sha'ananim, Mea Shearim, Street of the Prophets | Twin arched windows under one relieving arch with a small vent between them: called the most common type of the late 19th and early 20th century; vents round, star or trefoil [S9]. Quoins and surrounds in smoother, paler stone than the wall; portal with steps; keystones, dentils, compound cornice, pilasters on the best houses [S10]. Iron bars [S1]. 1–2 storeys in Nahalat Shiv'a, one flat per floor, outside stairs [S11] | Storey heights 3.7–4.3 m, bays, window sizes [E/P]; clay-pipe parapets [E]; `hall` for synagogues and churches is a generic round-arched hall [I] |
| **British Mandate** (`arched`, `plain`, `international`) | Rehavia, Talbiya, King David Street, Katamon | Unadorned fronts, small roofs over doors and windows, rounded balconies in Rehavia; horizontal lines between storeys [S2]. Strip, round and "thermometer" stair windows, concrete shades, streamlined balconies in the 1930s–40s [S12]. Rectangular windows with stone-framed lintels, two-panel metal shutters, cantilever slabs in 1948–67 [S5] | All sizes; the split into three variants |
| **Historic Commercial** (`arcade`, `balconies`, `interwar`) | Jaffa Street and the triangle, Mahane Yehuda | Seen on Jaffa Street: rock-faced segmental shop arches with toothed jambs, segmental windows in smooth raised frames, rock-faced string course and dentilled cornice (Saidoff houses, 1911) [P1]; round-arched windows, curved iron balconies on stone brackets, moulded cornice, awnings and ACs (no. 38) [P2]. Shops below and flats above in 1936 [S7] | Shop height, balcony depth and bracket size [P]; shop signs [I] |
| **Modern Jerusalem** (`apartments`, `office`, `neo`) | Everywhere; offices in the centre | At least 25 % openings towards public space, balconies in straight consecutive columns, AC units and laundry behind screens and not on the street front, no glass rails in historic areas, fronts above four floors better about 1:2 length to height [S3]. "Neo-Oriental" 1970s–80s: precast arched frames, arcades, stepped masses [S13]. Vertical paired windows in smooth panels [P4]. Rooms at least 2.50 m high [S14] | Forward wall planes 0.25–0.8 m [E]; pilaster grid on offices [E] |
| **Residential Blocks** (`fifties`, `seventies`) | Katamonim, Kiryat Yovel, outer areas; default elsewhere | Enclosed balconies [S8]; mixed course heights (*analogue* [S4]) | **The weakest family.** Column patterns, roller shutters, stair position, storey 2.9–3.1 m [E] |
| **Old City** (`house`, `suq`, `mamluk`) | Old City | Largely bare walls and buttress arches [P5]; thick walls (1 m in one 19th-century house outside the walls [S1]) | **Weak.** Window sizes and scatter, pointed shop arches, front widths [E]. `mamluk` (banded stone) is a hint at a style, rare on purpose [I] |
| **Historic Villas** (`triple`, `eclectic`, `templer`) | Talbiya, German Colony, Katamon, Sheikh Jarrah | Triple arch with a wider middle, curved slab balcony with ornate iron, hood mouldings, louvre shutters, string courses, tiled roof [P3]; triple-arched balcony and striped arches at Villa Bisharat, 1926 [S15]; triple arch to a porch, red tiles, dentils, pilasters [S10]. German Colony: 1–2 storeys, red tiles, green shutters [S1] | Sizes [P/E]; balustrades [E]; shutter colours other than green [I] |

Modern sanity check for heights: in a survey of present-day Palestinian homes 56 % have 3 m floors and 34 % 3.1–3.5 m (*analogue* [S16]). Tripartite fronts, toothed quoins and door recesses of about 40 cm also appear in Hebron (*analogue* [S17]).

Looked for and **not** confirmed: legal railing height, legal balcony projection. The 1.05 m rail in the plans is [E].

## Numbers used

Metres, ranges a seed picks from. Generated from `styles.js`; percentages are chances per house [I].

| Variant | Front | Storey: ground / shop / upper | Bay (ideal) | Window shapes | Window width | Height ÷ width | Reveal |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ottoman/row | 7–14 | 3.7–4.3 / 3.9–4.5 / 3.7–4.3 | 2.1–4.2 (2.9) | segmental, round, twin | 0.62–1.1 | 1.75–2.8 | 0.28–0.4 |
| ottoman/town | 9–17 | 3.7–4.3 / 3.9–4.5 / 3.7–4.3 | 2.1–4.2 (2.9) | segmental, round, twin | 0.62–1.1 | 1.75–2.8 | 0.28–0.4 |
| ottoman/hall | 12–34 | 5.2–6.4 / 5.2–6.4 / 4.6–5.6 | 2.8–5.6 (3.8) | round, pointed | 1.2–1.6 | 2.5–2.9 | 0.28–0.4 |
| mandate/arched | 10–20 | 3.5–3.9 / 3.9–4.4 / 3.4–3.8 | 2.4–4.6 (3.1) | segmental, round | 1–1.25 | 1.55–2 | 0.2–0.3 |
| mandate/plain | 10–20 | 3.5–3.9 / 3.9–4.4 / 3.4–3.8 | 2.4–4.6 (3.1) | flat | 1.1–1.9 | 0.8–1.5 | 0.2–0.3 |
| mandate/international | 11–22 | 3.3–3.6 / 3.9–4.4 / 3.2–3.45 | 2.6–5.2 (3.5) | strip, flat | 1.2–2.5 | 0.52–1.1 | 0.2–0.3 |
| commercial/arcade | 9–18 | 4–4.6 / 4.1–4.8 / 3.6–4.1 | 2.2–4 (2.9) | segmental | 0.95–1.1 | 1.85–2.1 | 0.28–0.36 |
| commercial/balconies | 9–18 | 4–4.6 / 4.1–4.8 / 3.6–4.1 | 2.2–4 (2.9) | round, segmental | 1.05–1.25 | 1.65–2 | 0.2–0.28 |
| commercial/interwar | 11–20 | 4–4.6 / 4.1–4.8 / 3.3–3.6 | 2.5–4.8 (3.2) | flat | 1.2–1.6 | 1.05–1.3 | 0.2–0.28 |
| modern/apartments | 16–30 | 3.4–3.8 / 4–4.6 / 3.1–3.3 | 2.4–5 (3.3) | flat | 0.8–1.5 | 0.85–2.1 | 0.1–0.18 |
| modern/office | 18–34 | 3.4–3.8 / 4–4.6 / 3.4–3.8 | 2.6–5.4 (3.4) | strip, flat | 1.5–3.4 | 0.6–1.4 | 0.1–0.18 |
| modern/neo | 10–20 | 3.4–3.8 / 4–4.6 / 3.1–3.3 | 2.4–5 (3.3) | round, segmental | 1.1–1.5 | 1.1–1.6 | 0.1–0.18 |
| blocks/fifties | 15–28 | 2.95–3.2 / 3.4–3.9 / 2.9–3.1 | 2.2–4.2 (2.9) | flat | 1.2–2 | 0.6–0.95 | 0.1–0.16 |
| blocks/seventies | 15–28 | 2.95–3.2 / 3.4–3.9 / 3–3.1 | 2.2–4.2 (2.9) | flat | 1.2–2 | 0.6–0.95 | 0.1–0.16 |
| oldcity/house | 5.5–11 | 3.5–4.2 / 3.6–4.3 / 3.4–4.1 | 2.4–5.8 (3.6) | flat, segmental, twin, round | 0.55–1 | 1.4–2.8 | 0.32–0.5 |
| oldcity/suq | 5.5–11 | 3.5–4.2 / 3.6–4.3 / 3.4–4.1 | 2.4–5.8 (3.6) | flat, segmental, twin, round | 0.55–1 | 1.4–2.8 | 0.32–0.5 |
| oldcity/mamluk | 8–13 | 3.5–4.2 / 3.6–4.3 / 3.4–4.1 | 2.4–5.8 (3.6) | flat | 0.9–1.1 | 1.5–1.8 | 0.32–0.5 |
| villa/triple | 9–19 | 3.8–4.2 / 3.9–4.4 / 3.7–4.2 | 2.4–4.8 (3.3) | round, segmental, twin | 0.7–1.25 | 1.6–2.7 | 0.25–0.35 |
| villa/eclectic | 9–19 | 3.8–4.2 / 3.9–4.4 / 3.7–4.2 | 2.4–4.8 (3.3) | round, segmental, twin | 0.7–1.25 | 1.6–2.7 | 0.25–0.35 |
| villa/templer | 9–19 | 3.5–3.9 / 3.9–4.4 / 3.4–3.7 | 2.4–4.8 (3.3) | flat, segmental | 1–1.15 | 1.5–1.8 | 0.25–0.35 |

| Variant | Surrounds | Shutters | Balcony: depth, rail, bracket | String course | Cornice h × projection | Quoins | Roof edge | Course; dressing | Enclosed / added / AC |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ottoman/row | smooth, toothed, rustic | panel, louvre 60% | 0.85–1.1, iron, ironOrnate, iron | 0.18 × 0.05, 35% | 0.22–0.32 × 0.12–0.22, 60% | 75% | parapet, claypipe | 0.26–0.34; tubzeh, taltish | 12% / 22% / 14% |
| ottoman/town | smooth, toothed, rustic | panel, louvre 60% | 0.85–1.1, iron, ironOrnate, iron | 0.18 × 0.05, 80% | 0.22–0.32 × 0.12–0.22, 95% | 95% | parapet, claypipe | 0.25–0.3; taltish, mutabeh, tubzeh | 12% / 22% / 14% |
| ottoman/hall | smooth, toothed, rustic | – | – | 0.18 × 0.05, 80% | 0.22–0.32 × 0.12–0.22, 100% | 100% | parapet, claypipe | 0.26–0.34; tubzeh, taltish | 0% / 0% / 2% |
| mandate/arched | smooth, hood | louvre 65% | 1–1.35, iron, ironOrnate, stone | 0.18 × 0.05, 80% | 0.25–0.35 × 0.18–0.3, 90% | 60% | parapet | 0.24–0.27; taltish, mutabeh, tubzeh | 25% / 18% / 16% |
| mandate/plain | voussoir, smooth | louvre 55% | 1.1–1.4, iron, solid, cantilever slab | 0.14 × 0.04, 60% | 0.18–0.26 × 0.1–0.2, 60% | 20% | parapet | 0.24–0.27; taltish, mutabeh, tubzeh | 25% / 18% / 16% |
| mandate/international | none, visor | roller 35% | 1.3–1.7, solid, pipeRail, cantilever slab | – | – | 0% | parapet | 0.24–0.26; mutabeh, musamsam, smooth | 25% / 18% / 16% |
| commercial/arcade | smooth | louvre 35% | 0.9–1.1, iron, stone | 0.22 × 0.06, 100% | 0.3–0.42 × 0.2–0.32, 100% | 50% | parapet | 0.25–0.3; taltish, mutabeh, tubzeh | 12% / 35% / 20% |
| commercial/balconies | smooth, hood | louvre 60% | 1–1.3, ironOrnate, iron, stone | 0.18 × 0.06, 100% | 0.32–0.45 × 0.25–0.38, 100% | 35% | parapet | 0.25–0.3; taltish, mutabeh, tubzeh | 12% / 35% / 20% |
| commercial/interwar | none, smooth | roller, louvre 40% | 1.1–1.4, iron, solid, pipeRail, cantilever slab | 0.12 × 0.04, 70% | 0.16–0.22 × 0.1–0.22, 70% | 0% | parapet | 0.25–0.3; taltish, mutabeh, tubzeh | 12% / 35% / 20% |
| modern/apartments | none | roller 70% | 1.6–2.2, solid, flatBar, cantilever slab | – | – | 0% | parapet | 0.3–0.4; mutabeh, musamsam, smooth, taltish | 3% / 0% / 5% |
| modern/office | none | – | – | 0.3 × 0.05, 45% | – | 0% | parapet | 0.4–0.5; mutabeh, musamsam, smooth, taltish | 3% / 0% / 3% |
| modern/neo | precast, none | roller 70% | 1.2–1.6, solid, cantilever slab | – | – | 0% | parapet | 0.25–0.27; tubzeh, taltish | 10% / 0% / 12% |
| blocks/fifties | none | roller, slider 85% | 1.2–1.5, solid, iron, cantilever slab | – | – | 0% | parapet | 0.2–0.26; tubzeh, taltish, musamsam | 45% / 6% / 32% |
| blocks/seventies | none | roller, slider 85% | 1.4–1.8, solid, cantilever slab | 0.25 × 0.02, 35% | – | 0% | parapet | 0.2–0.26; tubzeh, taltish, musamsam | 45% / 6% / 32% |
| oldcity/house | none, toothed, rustic | panel, louvre 40% | – | 0.16 × 0.04, 12% | 0.16–0.24 × 0.08–0.14, 20% | 35% | parapet, claypipe | 0.24–0.4; tubzeh, taltish, rubble | 10% / 35% / 10% |
| oldcity/suq | none, toothed, rustic | panel, louvre 40% | – | 0.16 × 0.04, 12% | 0.16–0.24 × 0.08–0.14, 20% | 35% | parapet, claypipe | 0.24–0.4; tubzeh, taltish, rubble | 10% / 35% / 10% |
| oldcity/mamluk | toothed | panel, louvre 40% | – | 0.16 × 0.04, 90% | 0.16–0.24 × 0.08–0.14, 80% | 35% | parapet, claypipe | 0.3–0.42; smooth | 10% / 35% / 10% |
| villa/triple | hood, smooth, toothed | louvre 70% | 1.2–1.7, ironOrnate, iron, balusters, stone | 0.18 × 0.05, 85% | 0.26–0.36 × 0.2–0.32, 90% | 70% | parapet, balustrade | 0.25–0.3; taltish, tubzeh, mutabeh | 15% / 20% / 8% |
| villa/eclectic | hood, smooth, toothed | louvre 70% | 1.2–1.7, ironOrnate, iron, balusters, stone | 0.18 × 0.05, 85% | 0.26–0.36 × 0.2–0.32, 90% | 70% | parapet, balustrade | 0.25–0.3; taltish, tubzeh, mutabeh | 15% / 20% / 8% |
| villa/templer | toothed, voussoir | louvre 95% | 1.2–1.7, iron, iron | 0.18 × 0.05, 40% | 0.18–0.24 × 0.1–0.18, 40% | 70% | parapet, balustrade | 0.25–0.3; taltish, tubzeh, mutabeh | 15% / 20% / 8% |

| Area | Style weights |
| --- | --- |
| Jewish Quarter | modern 5, oldcity 5 |
| Old City | oldcity 9, ottoman 1 |
| Jaffa Street and the triangle | commercial 6, mandate 2.5, modern 1.4, ottoman 0.8, blocks 0.3 |
| Mahane Yehuda | commercial 6, ottoman 4, mandate 1, modern 0.4 |
| Nahlaot | ottoman 7, mandate 1.5, modern 1.5, blocks 0.7 |
| Mea Shearim, Geula, Bukharan Quarter | ottoman 5, mandate 3.5, blocks 1.5, commercial 1.2, modern 0.8 |
| Street of the Prophets, Musrara, Russian Compound | ottoman 5, mandate 3, villa 1.5, modern 1.2, commercial 1 |
| American Colony, Sheikh Jarrah, Bab a-Zahra | mandate 3, villa 3, ottoman 2, commercial 1.2, blocks 1.2, modern 1.2 |
| Mamilla, King David Street, Mahane Israel | mandate 4, modern 3, ottoman 2, commercial 1.5 |
| Yemin Moshe | ottoman 7, mandate 1.5, modern 1 |
| Rehavia | mandate 7, modern 2, blocks 1.6, villa 0.8 |
| Talbiya | villa 5, mandate 3, modern 1.8, blocks 1.2 |
| German Colony | villa 6, mandate 2, ottoman 1.5, modern 1.4 |
| Katamon | villa 3.5, mandate 3.5, blocks 3, modern 1.4 |
| Silwan, Abu Tor, Ras al-Amud | blocks 4, mandate 2.5, oldcity 1.5, ottoman 1, modern 1 |
| Mount of Olives, At-Tur | blocks 4, mandate 2.5, modern 1.4, ottoman 1 |
| Jerusalem | blocks 3, mandate 2.5, modern 2.5, ottoman 1, villa 0.8, commercial 0.4 |

First matching area wins; outlines are rough boxes and rings drawn by hand [I]. Weights are then corrected by height (seven storeys are never Ottoman), roof (tiles favour villas), footprint and tags. The map data holds no age, colour or material, so style can only be guessed from place, height and use.

## Rules of the grammar

1. An edge longer than its style's front is cut into houses. A house continues round the building's corners, so storey lines and cornice meet there.
2. Neighbouring houses never share a stone tint and nearly always differ in roof line (up to 0.9 m below the given height; parapets end at most 0.8 m above it).
3. Every house picks *one* window type, surround, shutter, rail and joinery colour. Differences between windows come only from use: shutters open or shut, grilles, ACs, closed balconies. Old City houses are the exception and are meant to be irregular.
4. An opening is only placed if it stays inside its storey and front, 0.35 m clear of corners, cuts and party walls, above the local ground, below the cornice, and clear of every other opening.
5. Long blocks of one known institution, and all modern buildings and housing blocks, stay one style and vary in planes, tint and variant.

## Sources

Texts read:

- **S1** Jewish Virtual Library, *Jerusalem Architecture in the Late Ottoman Period*, <https://www.jewishvirtuallibrary.org/jsource/Archaeology/jerott.html>
- **S2** Jewish Virtual Library, *Jerusalem Architecture in the British Mandate Period*, <https://www.jewishvirtuallibrary.org/jsource/Archaeology/jermandate.html>; the stone rule also in <https://en.wikipedia.org/wiki/Jerusalem_stone>
- **S3** Jerusalem city architect's guide to permit applications, 3rd ed., 2020 (Hebrew), <https://www.isra-arch.org.il/wp-content/uploads/2021/04/מדריך-אדריכל-העיר-לעריכת-בקשות-להיתרי-בניה-מהדורה-3-גרסת-הפצה-זמנית.pdf>
- **S4** Shaer, *Stone as Wallpaper II*, on Amman, <https://csbe.org/stone-as-wallpaper-ii>
- **S5** Samman and Saifi, on 53 East Jerusalem houses 1948–67, *Journal of Design History*, <https://doi.org/10.1093/jdh/epab006>
- **S6** HaMichlol, *בנייה באבן*, <https://www.hamichlol.org.il/בנייה_באבן>
- **S7** HaMichlol, *בית פרלמן*, <https://www.hamichlol.org.il/בית_פרלמן>
- **S8** Maariv, on enclosed balconies, <https://www.maariv.co.il/business/realestate/Article-740357>
- **S9** Jerusalem Design, window openings, <https://jerudesign.org/book/muslim-design-identities/chapter-e-windows/1-window-openings/>
- **S10** Amiri and Wharton, *Home in Jerusalem*, *Post-Medieval Archaeology* 45/2, 2011, <https://sites.duke.edu/annabelwharton/files/2015/08/WhartonHomeJerusalemFinalPdf.pdf>
- **S11** HaMichlol, *נחלת שבעה*, <https://www.hamichlol.org.il/נחלת_שבעה>
- **S12** Jerusalem Design, Bauhaus chapter, <https://jerudesign.org/book/modern-20th-centrury-design-identities/chapter-b-bauhaus-design/>
- **S13** Jerusalem Design, Neo-Oriental chapter, <https://jerudesign.org/book/modern-20th-centrury-design-identities/chapter-e-neo-oriental-design/>
- **S14** Israeli planning and building regulations (Hebrew Wikisource, building-permit regulations)
- **S15** Jerusalem Post, on Villa Bisharat, <https://www.jpost.com/jerusalem-report/article-883094>
- **S16** An-Najah University study of Palestinian homes, <https://doi.org/10.35552/anujr.a.39.1.2253>
- **S17** Study of Hebron houses, <https://books.openedition.org/ifpo/21163>

Photographs looked at on Wikimedia Commons (nothing copied into the project):

- **P1** <https://commons.wikimedia.org/wiki/File:Saidoff_houses_-_Jaffa_street_-_Jerusalem_3.jpg>
- **P2** <https://commons.wikimedia.org/wiki/File:38_Jaffa_Street_(1).jpg>
- **P3** <https://commons.wikimedia.org/wiki/File:PikiWiki_Israel_12888_House_in_Talbieh.jpg>
- **P4** <https://commons.wikimedia.org/wiki/File:98572_a_building_on_jaffa_street_in_jerusalem_PikiWiki_Israel.jpg>
- **P5** Commons category thumbnails of the Via Dolorosa and Mea Shearim (small images only)
