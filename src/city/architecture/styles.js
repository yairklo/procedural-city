// Jerusalem building styles as data, for the facade grammar (grammar.js). No code depends on
// three.js here. All lengths are metres; [a, b] is a range a seed picks from.
//
// Where the numbers come from is written down in Docs/graphics-overhaul/phase-2/ARCHITECTURE.md:
// most FEATURES (arch types, balconies, dressing, course heights, cladding) are sourced; most
// WINDOW, BAY and BAND SIZES are estimates read from photographs, and the `p` probabilities and
// the area weights are inventions that only have to look right. Nothing here is a survey.
//
// A style has shared values plus `variants`; a variant overrides any of them (deep merge).
//
//   front      [min, max] length of one distinct front along a street
//   storey     heights: g ground (homes), s ground (shops), u upper
//   bay        [min, ideal, max] width of one window column
//   margin     wall left free next to a corner
//   patterns   [columns, weight]: W window, B window door + balcony, T triple arch (+ balcony),
//              L wide glazed door + balcony, S stair, K small service window, X blank
//   win, small opening types: shape flat | segmental | round | pointed | twin | strip
//              (a list where one is picked per house, for shops and entrances);
//              w width, r height / width, sill height above the floor, p weight
//   reveal     how far the glass sits behind the wall face
//   surround   kind none | smooth | toothed | rustic | hood | precast; w width, proj projection
//   balcony    depth, over (metres past the door on each side), slab, bracket kind, rail kind
//   bands      plinth, string (at 'floor' or 'sill'), cornice: h height, proj projection
//   planes     groups of columns standing forward from the first floor up
//   later      changes by residents: ac, enclosed (balconies), added (storeys), pipe

const pick = (kind, p, extra) => ({ kind, p, ...extra });

export const AWNINGS = [0x8f3b32, 0x3f5f4a, 0x4a5f78, 0xc9b48a, 0xb8863f, 0xd8d2c2]; // faded canvas, invented
export const STONE_TINTS = {
  cream: 0xe8dcc6, pale: 0xefe6d8, honey: 0xdcc6a2, gold: 0xd6bb92, rose: 0xdfc4b0, grey: 0xcdc3b3, weathered: 0xc3b8a6, white: 0xf0eae0,
};
export const JOINERY = { green: 0x4d6b57, darkGreen: 0x35503f, blue: 0x53748a, brown: 0x6a4a35, grey: 0x8d9088, cream: 0xd9cfb8, white: 0xe9e6de, black: 0x2c2c2b, red: 0x7c3a30 };

const BASE = {
  front: [9, 18], storey: { g: [3.4, 3.8], s: [3.8, 4.4], u: [3.3, 3.6] }, bay: [2.3, 3.0, 4.4], margin: 0.75,
  patterns: [['W', 1]], sidePatterns: [['W', 3], ['WX', 2], ['KW', 2]], blankSide: 0.25, irregular: 0,
  win: [{ shape: 'flat', w: [1.0, 1.2], r: [1.3, 1.5], sill: [0.9, 1.0], p: 1 }],
  small: { shape: 'flat', w: [0.5, 0.7], r: [1.1, 1.5], sill: [1.3, 1.5] },
  stair: { shape: 'flat', w: [0.6, 0.8], r: [1.6, 2.0], sill: [0.9, 1.1] },
  door: { shape: 'flat', w: [0.95, 1.15], h: [2.3, 2.6] },
  triple: null, reveal: [0.2, 0.28],
  surround: [pick('none', 1)], key: 0, sill: { h: 0.1, proj: 0.06, over: 0.1 },
  shutters: { p: 0, kinds: [pick('louvre', 1)], colors: ['green'] },
  grille: { ground: 0.6, upper: 0.05, kinds: [pick('bars', 1)] },
  glazing: { frame: ['white', 'brown'], mullions: 1, transoms: 1 },
  balcony: { depth: [1.0, 1.3], over: [0.3, 0.6], slab: 0.14, bracket: null, rail: [pick('iron', 1)], curved: 0, skipFirst: 0.1 },
  entrance: { shape: 'flat', w: [1.2, 1.5], h: [2.4, 2.8], steps: [1, 3], canopy: 0.2, surround: 'smooth' },
  shop: { shape: 'flat', w: [2.6, 3.8], h: [2.7, 3.1], bay: 4.0, surround: 'none', awning: 0.45, sign: 0.9 },
  bands: { plinth: { p: 0.6, h: [0.4, 0.7], proj: 0.04 }, string: { p: 0, h: 0.16, proj: 0.05, at: 'floor' }, cornice: { p: 0, h: [0.2, 0.3], proj: [0.12, 0.2], dentils: 0 } },
  quoins: { p: 0, w: [0.55, 0.35], proj: 0.03 }, pilasters: 0, planes: { p: 0, proj: [0.25, 0.4] },
  parapet: { kinds: [pick('parapet', 1)], h: [0.45, 0.8], coping: { h: 0.12, proj: 0.05 } },
  stone: { dressing: [pick('taltish', 1)], side: 'taltish', trim: 'smooth', course: [0.25, 0.27], joint: 0.01, pointing: 'light', tints: ['cream', 'pale', 'honey'] },
  later: { ac: 0.12, enclosed: 0, added: 0, pipe: 0.5 },
};

export const STYLES = {
  // 1850s-1917: the first quarters outside the walls (Nahalat Shiv'a, Nahlaot, Mea Shearim,
  // Musrara, the Street of the Prophets). Thick bearing walls, small deep arched windows.
  ottoman: {
    label: 'Ottoman Jerusalem', era: [1860, 1917],
    front: [7, 14], storey: { g: [3.7, 4.3], s: [3.9, 4.5], u: [3.7, 4.3] }, bay: [2.1, 2.9, 4.2], margin: 0.85,
    win: [
      { shape: 'segmental', w: [0.9, 1.1], r: [1.75, 2.05], sill: [0.75, 0.95], p: 5 },
      { shape: 'round', w: [0.9, 1.1], r: [1.9, 2.2], sill: [0.75, 0.9], p: 2 },
      { shape: 'twin', w: [0.62, 0.74], r: [2.4, 2.8], sill: [0.75, 0.9], p: 2 },
    ],
    small: { shape: 'segmental', w: [0.5, 0.65], r: [1.3, 1.6], sill: [1.4, 1.7] },
    stair: { shape: 'round', w: [0.6, 0.75], r: [1.8, 2.2], sill: [1.0, 1.2] },
    door: { shape: 'segmental', w: [1.0, 1.15], h: [2.5, 2.8] },
    reveal: [0.28, 0.4], surround: [pick('smooth', 4, { w: 0.18, proj: 0.03 }), pick('toothed', 3, { w: 0.24, proj: 0.02 }), pick('rustic', 1, { w: 0.26, proj: 0.05 })], key: 0.25,
    sill: { h: 0.12, proj: 0.07, over: 0.12 },
    shutters: { p: 0.6, kinds: [pick('panel', 2), pick('louvre', 3)], colors: ['green', 'blue', 'brown', 'darkGreen', 'grey'] },
    grille: { ground: 0.95, upper: 0.35, kinds: [pick('bars', 3), pick('ornate', 1)] },
    glazing: { frame: ['brown', 'green', 'white'], mullions: 1, transoms: 2 },
    balcony: { depth: [0.85, 1.1], over: [0.35, 0.6], slab: 0.13, bracket: 'iron', rail: [pick('iron', 3), pick('ironOrnate', 2)], curved: 0, skipFirst: 0 },
    entrance: { shape: 'segmental', w: [1.15, 1.4], h: [2.5, 2.9], steps: [1, 3], canopy: 0, surround: 'toothed' },
    shop: { shape: 'segmental', w: [2.0, 2.7], h: [2.8, 3.2], bay: 3.3, surround: 'rustic', awning: 0.35, sign: 0.7 },
    bands: { plinth: { p: 0.35, h: [0.3, 0.6], proj: 0.05 }, string: { p: 0.35, h: 0.18, proj: 0.05, at: 'floor' }, cornice: { p: 0.6, h: [0.22, 0.32], proj: [0.12, 0.22], dentils: 0.15 } },
    quoins: { p: 0.75, w: [0.62, 0.38], proj: 0.03 },
    parapet: { kinds: [pick('parapet', 4), pick('claypipe', 1)], h: [0.45, 0.8], coping: { h: 0.12, proj: 0.05 } },
    stone: { dressing: [pick('tubzeh', 4), pick('taltish', 3)], side: 'rubble', trim: 'smooth', course: [0.26, 0.34], joint: 0.012, pointing: 'light', tints: ['honey', 'gold', 'rose', 'grey', 'weathered'] },
    later: { ac: 0.14, enclosed: 0.12, added: 0.22, pipe: 0.6 },
    variants: {
      row: { weight: 5, patterns: [['W', 4], ['WXW', 1], ['WWX', 1], ['WBW', 2], ['B', 1]] },
      town: { weight: 3, front: [9, 17], patterns: [['WBW', 3], ['WWBWW', 2], ['BWB', 1], ['WTW', 1]],
        triple: { centre: [1.1, 1.3], side: [0.65, 0.8], r: 2.1 },
        bands: { string: { p: 0.8 }, cornice: { p: 0.95, dentils: 0.35 } }, quoins: { p: 0.95 }, pilasters: 0.2, stone: { dressing: [pick('taltish', 3), pick('mutabeh', 1), pick('tubzeh', 1)], course: [0.25, 0.3] } },
      hall: { weight: 0, front: [12, 34], storey: { g: [5.2, 6.4], s: [5.2, 6.4], u: [4.6, 5.6] }, bay: [2.8, 3.8, 5.6], patterns: [['W', 1]], sidePatterns: [['W', 1]], blankSide: 0,
        win: [{ shape: 'round', w: [1.25, 1.6], r: [2.5, 2.9], sill: [1.2, 1.5], p: 3 }, { shape: 'pointed', w: [1.2, 1.5], r: [2.5, 2.9], sill: [1.2, 1.5], p: 1 }],
        shutters: { p: 0 }, entrance: { shape: 'round', w: [1.7, 2.2], h: [3.0, 3.6], steps: [2, 4] }, bands: { string: { p: 0.8 }, cornice: { p: 1, dentils: 0.4 } }, quoins: { p: 1 }, later: { ac: 0.02, added: 0, enclosed: 0 } },
    },
  },

  // 1918-1948. Storrs' stone rule; concrete behind stone. From arched "Jerusalem Mediterranean"
  // flats to the unadorned modernism of Rehavia.
  mandate: {
    label: 'British Mandate', era: [1918, 1948],
    front: [10, 20], storey: { g: [3.5, 3.9], s: [3.9, 4.4], u: [3.4, 3.8] }, bay: [2.4, 3.1, 4.6], margin: 0.85,
    door: { shape: 'flat', w: [1.0, 1.2], h: [2.4, 2.7] }, reveal: [0.2, 0.3],
    grille: { ground: 0.7, upper: 0.05, kinds: [pick('bars', 2), pick('geometric', 2)] },
    stone: { dressing: [pick('taltish', 3), pick('mutabeh', 2), pick('tubzeh', 2)], side: 'tubzeh', trim: 'smooth', course: [0.24, 0.27], joint: 0.008, pointing: 'light', tints: ['cream', 'honey', 'rose', 'pale', 'grey'] },
    later: { ac: 0.16, enclosed: 0.25, added: 0.18, pipe: 0.6 },
    variants: {
      arched: { weight: 4, patterns: [['WBW', 3], ['BWWB', 2], ['WBWBW', 2], ['W', 1], ['WTW', 1]],
        win: [{ shape: 'segmental', w: [1.05, 1.25], r: [1.55, 1.8], sill: [0.85, 0.95], p: 3 }, { shape: 'round', w: [1.0, 1.2], r: [1.7, 2.0], sill: [0.8, 0.95], p: 2 }],
        door: { shape: 'round', w: [1.05, 1.2], h: [2.65, 2.85] }, triple: { centre: [1.15, 1.35], side: [0.7, 0.85], r: 2.05 },
        surround: [pick('smooth', 4, { w: 0.2, proj: 0.035 }), pick('hood', 2, { w: 0.22, proj: 0.05 })], key: 0.45,
        shutters: { p: 0.65, kinds: [pick('louvre', 1)], colors: ['green', 'darkGreen', 'brown', 'cream', 'grey'] },
        balcony: { depth: [1.0, 1.35], over: [0.4, 0.75], bracket: 'stone', rail: [pick('iron', 2), pick('ironOrnate', 2)], curved: 0.15 },
        entrance: { shape: 'round', w: [1.4, 1.7], h: [2.8, 3.1], canopy: 0 }, shop: { shape: 'segmental', w: [2.6, 3.3], h: [3.0, 3.3], bay: 4.0, surround: 'smooth' },
        bands: { string: { p: 0.8, h: 0.18, proj: 0.05 }, cornice: { p: 0.9, h: [0.25, 0.35], proj: [0.18, 0.3], dentils: 0.3 } }, quoins: { p: 0.6 } },
      plain: { weight: 3, patterns: [['W', 2], ['WBW', 3], ['BW', 2], ['WWB', 1]],
        win: [{ shape: 'flat', w: [1.1, 1.35], r: [1.25, 1.5], sill: [0.9, 1.0], p: 4 }, { shape: 'flat', w: [1.6, 1.9], r: [0.8, 0.9], sill: [0.9, 1.0], p: 1 }],
        surround: [pick('voussoir', 3, { w: 0.24, proj: 0.0 }), pick('smooth', 2, { w: 0.16, proj: 0.03 })], key: 0.3,
        shutters: { p: 0.55, kinds: [pick('louvre', 1)], colors: ['green', 'brown', 'grey', 'cream'] },
        balcony: { depth: [1.1, 1.4], over: [0.4, 0.9], slab: 0.16, bracket: null, rail: [pick('iron', 3), pick('solid', 1)], curved: 0 },
        bands: { string: { p: 0.6, h: 0.14, proj: 0.04, at: 'sill' }, cornice: { p: 0.6, h: [0.18, 0.26], proj: [0.1, 0.2] } }, quoins: { p: 0.2 } },
      international: { weight: 3, front: [11, 22], bay: [2.6, 3.5, 5.2], storey: { g: [3.3, 3.6], u: [3.2, 3.45] }, patterns: [['WL', 2], ['LWSWL', 3], ['WSL', 2], ['LW', 2], ['W', 1]],
        win: [{ shape: 'strip', w: [1.7, 2.5], r: [0.52, 0.66], sill: [1.0, 1.15], p: 3 }, { shape: 'flat', w: [1.2, 1.5], r: [0.9, 1.1], sill: [0.95, 1.1], p: 1 }],
        stair: { shape: 'flat', w: [0.7, 0.9], r: [2.3, 2.6], sill: [0.35, 0.45], thermometer: true },
        surround: [pick('none', 2), pick('visor', 2, { w: 0.12, proj: 0.35 })], key: 0,
        shutters: { p: 0.35, kinds: [pick('roller', 1)], colors: ['cream', 'grey', 'white', 'green'] },
        balcony: { depth: [1.3, 1.7], over: [0.3, 0.8], slab: 0.18, bracket: null, rail: [pick('solid', 3), pick('pipeRail', 2)], curved: 0.45 },
        entrance: { shape: 'flat', w: [1.4, 1.9], h: [2.4, 2.6], canopy: 0.9, surround: 'none' },
        bands: { plinth: { p: 0.3 }, string: { p: 0 }, cornice: { p: 0 } }, quoins: { p: 0 }, parapet: { h: [0.6, 0.8], coping: { h: 0.08, proj: 0.03 } },
        stone: { dressing: [pick('mutabeh', 2), pick('musamsam', 2), pick('smooth', 1)], side: 'mutabeh', course: [0.24, 0.26], tints: ['cream', 'pale', 'white', 'grey'] } },
    },
  },

  // Shops below, flats above: Jaffa Street, Ben Yehuda, the edges of Mahane Yehuda.
  commercial: {
    label: 'Historic Commercial', era: [1880, 1948], retail: true,
    front: [9, 18], storey: { g: [4.0, 4.6], s: [4.1, 4.8], u: [3.6, 4.1] }, bay: [2.2, 2.9, 4.0], margin: 0.8,
    grille: { ground: 0.7, upper: 0.04, kinds: [pick('bars', 1)] },
    stone: { dressing: [pick('taltish', 3), pick('mutabeh', 2), pick('tubzeh', 2)], side: 'tubzeh', trim: 'smooth', course: [0.25, 0.3], joint: 0.01, pointing: 'light', tints: ['honey', 'cream', 'gold', 'pale', 'rose', 'weathered'] },
    later: { ac: 0.2, enclosed: 0.12, added: 0.35, pipe: 0.8 },
    variants: {
      // After the Saidoff houses (1911): rock-faced shop arches, segmental windows in smooth frames.
      arcade: { weight: 3, patterns: [['W', 4], ['WWBWW', 1], ['WBW', 2]],
        win: [{ shape: 'segmental', w: [0.95, 1.1], r: [1.85, 2.1], sill: [0.75, 0.9], p: 1 }], door: { shape: 'segmental', w: [1.0, 1.15], h: [2.7, 2.9] },
        surround: [pick('smooth', 1, { w: 0.2, proj: 0.035 })], key: 0.2, reveal: [0.28, 0.36],
        shutters: { p: 0.35, kinds: [pick('louvre', 1)], colors: ['green', 'brown', 'darkGreen'] }, grille: { upper: 0.3 },
        balcony: { depth: [0.9, 1.1], over: [0.3, 0.5], bracket: 'stone', rail: [pick('iron', 1)] },
        entrance: { shape: 'segmental', w: [1.3, 1.6], h: [2.8, 3.1], canopy: 0, surround: 'rustic' },
        shop: { shape: 'segmental', w: [2.4, 3.1], h: [3.1, 3.5], bay: 3.9, surround: 'rustic', awning: 0.25, sign: 0.4 },
        bands: { string: { p: 1, h: 0.22, proj: 0.06 }, cornice: { p: 1, h: [0.3, 0.42], proj: [0.2, 0.32], dentils: 0.7 } }, quoins: { p: 0.5 } },
      // After 38 Jaffa Street: round-arched windows, iron balconies on stone brackets, moulded cornice.
      balconies: { weight: 4, patterns: [['WBW', 4], ['BWB', 3], ['WBWBW', 3], ['WB', 1]],
        win: [{ shape: 'round', w: [1.05, 1.25], r: [1.75, 2.0], sill: [0.75, 0.9], p: 3 }, { shape: 'segmental', w: [1.05, 1.2], r: [1.65, 1.9], sill: [0.8, 0.9], p: 2 }],
        door: { shape: 'round', w: [1.1, 1.25], h: [2.8, 3.0] }, surround: [pick('smooth', 3, { w: 0.18, proj: 0.03 }), pick('hood', 2, { w: 0.2, proj: 0.05 })], key: 0.5,
        shutters: { p: 0.6, kinds: [pick('louvre', 1)], colors: ['green', 'brown', 'cream', 'darkGreen', 'blue'] },
        balcony: { depth: [1.0, 1.3], over: [0.5, 0.9], bracket: 'stone', rail: [pick('ironOrnate', 3), pick('iron', 2)], curved: 0.45 },
        entrance: { shape: 'round', w: [1.3, 1.6], h: [2.9, 3.2], canopy: 0 },
        shop: { shape: 'flat', w: [2.6, 3.6], h: [2.9, 3.3], bay: 4.2, surround: 'smooth', awning: 0.6 },
        bands: { string: { p: 1, h: 0.18, proj: 0.06 }, cornice: { p: 1, h: [0.32, 0.45], proj: [0.25, 0.38], dentils: 0.3 } }, quoins: { p: 0.35 }, pilasters: 0.15 },
      interwar: { weight: 3, front: [11, 20], bay: [2.5, 3.2, 4.8], storey: { u: [3.3, 3.6] }, patterns: [['W', 3], ['WB', 2], ['WWB', 1], ['WL', 1]],
        win: [{ shape: 'flat', w: [1.2, 1.6], r: [1.05, 1.3], sill: [0.9, 1.0], p: 1 }], door: { shape: 'flat', w: [1.1, 1.3], h: [2.3, 2.5] },
        surround: [pick('none', 1), pick('smooth', 2, { w: 0.14, proj: 0.03 })], key: 0,
        shutters: { p: 0.4, kinds: [pick('roller', 2), pick('louvre', 1)], colors: ['cream', 'grey', 'brown', 'green'] },
        balcony: { depth: [1.1, 1.4], over: [0.4, 1.0], slab: 0.16, rail: [pick('iron', 2), pick('solid', 1), pick('pipeRail', 1)], curved: 0.15 },
        shop: { shape: 'flat', w: [3.0, 4.2], h: [2.8, 3.1], bay: 4.6, surround: 'none', awning: 0.4 },
        bands: { string: { p: 0.7, h: 0.12, proj: 0.04, at: 'sill' }, cornice: { p: 0.7, h: [0.16, 0.22], proj: [0.1, 0.22] } }, quoins: { p: 0 } },
    },
  },

  // 1970s to today: stone panels on concrete.
  modern: {
    label: 'Modern Jerusalem', era: [1970, 2025],
    front: [16, 30], storey: { g: [3.4, 3.8], s: [4.0, 4.6], u: [3.1, 3.3] }, bay: [2.4, 3.3, 5.0], margin: 0.7,
    reveal: [0.1, 0.18], sill: { h: 0.05, proj: 0.03, over: 0.03 },
    grille: { ground: 0.4, upper: 0, kinds: [pick('bars', 1)] }, glazing: { frame: ['grey', 'white', 'black'], mullions: 1, transoms: 0 },
    shutters: { p: 0.7, kinds: [pick('roller', 1)], colors: ['cream', 'white', 'grey'] },
    entrance: { shape: 'flat', w: [1.8, 2.6], h: [2.4, 2.8], steps: [0, 2], canopy: 0.8, surround: 'none' },
    shop: { shape: 'flat', w: [3.4, 5.0], h: [2.9, 3.4], bay: 5.2, surround: 'none', awning: 0.2 },
    parapet: { kinds: [pick('parapet', 1)], h: [0.6, 0.8], coping: { h: 0.06, proj: 0.03 } },
    stone: { dressing: [pick('mutabeh', 3), pick('musamsam', 2), pick('smooth', 2), pick('taltish', 1)], side: 'mutabeh', trim: 'smooth', course: [0.3, 0.4], joint: 0.005, pointing: 'light', tints: ['pale', 'white', 'cream', 'honey'] },
    later: { ac: 0.05, enclosed: 0.03, added: 0, pipe: 0.15 }, planes: { p: 0.75, proj: [0.25, 0.5] },
    variants: {
      apartments: { weight: 5, patterns: [['LW', 3], ['LWKWL', 3], ['WLW', 2], ['LKWKL', 1]],
        win: [{ shape: 'flat', w: [1.1, 1.5], r: [0.85, 1.1], sill: [0.95, 1.05], p: 3 }, { shape: 'flat', w: [0.8, 1.0], r: [1.6, 2.1], sill: [0.45, 0.6], p: 1 }],
        balcony: { depth: [1.6, 2.2], over: [0.2, 0.7], slab: 0.22, rail: [pick('solid', 2), pick('flatBar', 3)], curved: 0 } },
      office: { weight: 2, front: [18, 34], bay: [2.6, 3.4, 5.4], storey: { u: [3.4, 3.8] }, patterns: [['W', 1]], sidePatterns: [['W', 1]], blankSide: 0.1,
        win: [{ shape: 'strip', w: [2.3, 3.4], r: [0.6, 0.72], sill: [0.75, 0.95], p: 2 }, { shape: 'flat', w: [1.5, 2.0], r: [1.15, 1.4], sill: [0.5, 0.75], p: 2 }],
        shutters: { p: 0 }, planes: { p: 1 }, pilasters: 0.4, grille: { ground: 0.12 }, bands: { string: { p: 0.45, h: 0.3, proj: 0.05 } }, stone: { course: [0.4, 0.5] }, later: { ac: 0.03 } },
      // 1970s-1980s "neo-oriental": arches in precast stone, broken-up masses, oriels.
      neo: { weight: 2, front: [10, 20], planes: { p: 0.8, proj: [0.45, 0.8] }, patterns: [['WL', 2], ['WLW', 2], ['WW', 1], ['KLW', 1]],
        win: [{ shape: 'round', w: [1.1, 1.4], r: [1.35, 1.6], sill: [0.85, 0.95], p: 3 }, { shape: 'segmental', w: [1.2, 1.5], r: [1.1, 1.3], sill: [0.9, 1.0], p: 2 }],
        door: { shape: 'segmental', w: [1.4, 1.8], h: [2.3, 2.5] }, surround: [pick('precast', 2, { w: 0.16, proj: 0.05 }), pick('none', 1)],
        balcony: { depth: [1.2, 1.6], over: [0.2, 0.5], slab: 0.25, rail: [pick('solid', 1)] }, shop: { shape: 'round', w: [2.6, 3.4], h: [3.0, 3.4], bay: 4.2, surround: 'precast' },
        stone: { dressing: [pick('tubzeh', 2), pick('taltish', 2)], course: [0.25, 0.27], tints: ['cream', 'honey', 'pale'] }, later: { ac: 0.12, enclosed: 0.1 } },
    },
  },

  // Housing estates, 1950s-1970s: long slabs, one stairwell every two flats.
  blocks: {
    label: 'Residential Blocks', era: [1950, 1979],
    front: [15, 28], storey: { g: [2.95, 3.2], s: [3.4, 3.9], u: [2.9, 3.1] }, bay: [2.2, 2.9, 4.2], margin: 0.7,
    win: [{ shape: 'flat', w: [1.2, 1.6], r: [0.75, 0.95], sill: [0.95, 1.05], p: 4 }, { shape: 'flat', w: [1.7, 2.0], r: [0.6, 0.7], sill: [0.95, 1.05], p: 1 }],
    small: { shape: 'flat', w: [0.5, 0.7], r: [0.8, 1.1], sill: [1.5, 1.7] },
    stair: { shape: 'flat', w: [0.8, 1.0], r: [1.0, 1.4], sill: [1.0, 1.2] },
    reveal: [0.1, 0.16], sill: { h: 0.06, proj: 0.04, over: 0.04 },
    shutters: { p: 0.85, kinds: [pick('roller', 4), pick('slider', 1)], colors: ['cream', 'white', 'grey'] },
    grille: { ground: 0.8, upper: 0.12, kinds: [pick('bars', 1)] }, glazing: { frame: ['white', 'grey'], mullions: 1, transoms: 0 },
    balcony: { depth: [1.2, 1.5], over: [0.15, 0.4], slab: 0.16, rail: [pick('solid', 3), pick('iron', 1)], curved: 0, skipFirst: 0.3 },
    entrance: { shape: 'flat', w: [1.4, 1.8], h: [2.2, 2.4], steps: [1, 4], canopy: 0.8, surround: 'none' },
    bands: { plinth: { p: 0.5, h: [0.5, 0.9], proj: 0.03 }, string: { p: 0, h: 0.2, proj: 0.02 } },
    parapet: { kinds: [pick('parapet', 1)], h: [0.4, 0.7], coping: { h: 0.06, proj: 0.04 } },
    stone: { dressing: [pick('tubzeh', 3), pick('taltish', 2), pick('musamsam', 1)], side: 'tubzeh', trim: 'smooth', course: [0.2, 0.26], joint: 0.012, pointing: 'dark', tints: ['cream', 'grey', 'pale', 'honey'] },
    later: { ac: 0.32, enclosed: 0.45, added: 0.06, pipe: 0.9 },
    variants: {
      fifties: { weight: 4, patterns: [['WLSLW', 4], ['LWSWL', 3], ['WWSWW', 1]], sidePatterns: [['K', 2], ['X', 2], ['KW', 1]] },
      seventies: { weight: 4, planes: { p: 0.45, proj: [0.25, 0.4] }, storey: { u: [3.0, 3.1] }, patterns: [['LWSWL', 2], ['LKSKL', 2], ['WLKSKLW', 2]], sidePatterns: [['WK', 2], ['X', 1], ['W', 1]],
        balcony: { depth: [1.4, 1.8], slab: 0.2, rail: [pick('solid', 1)] }, bands: { string: { p: 0.35, h: 0.25, proj: 0.02 } } },
    },
  },

  // Inside the walls: accretion over centuries. Few, small and unaligned openings.
  oldcity: {
    label: 'Old City', era: [1300, 1917],
    front: [5.5, 11], storey: { g: [3.5, 4.2], s: [3.6, 4.3], u: [3.4, 4.1] }, bay: [2.4, 3.6, 5.8], margin: 0.9, irregular: 0.7, blankSide: 0.45,
    sidePatterns: [['WX', 2], ['K', 2], ['X', 1], ['XKW', 1]],
    win: [
      { shape: 'flat', w: [0.75, 0.95], r: [1.4, 1.7], sill: [0.9, 1.2], p: 3 },
      { shape: 'segmental', w: [0.8, 1.0], r: [1.6, 1.9], sill: [0.8, 1.1], p: 3 },
      { shape: 'twin', w: [0.55, 0.68], r: [2.4, 2.8], sill: [0.8, 1.0], p: 2 },
      { shape: 'round', w: [0.8, 0.95], r: [1.7, 2.0], sill: [0.9, 1.1], p: 1 },
    ],
    small: { shape: 'flat', w: [0.35, 0.55], r: [1.2, 1.6], sill: [1.7, 2.1] },
    stair: { shape: 'flat', w: [0.35, 0.5], r: [1.4, 1.8], sill: [1.6, 1.9] },
    door: { shape: 'segmental', w: [0.95, 1.05], h: [2.4, 2.6] },
    reveal: [0.32, 0.5], surround: [pick('none', 4), pick('toothed', 3, { w: 0.22, proj: 0.015 }), pick('rustic', 1, { w: 0.24, proj: 0.04 })], key: 0.1,
    sill: { h: 0.12, proj: 0.05, over: 0.08 },
    shutters: { p: 0.4, kinds: [pick('panel', 3), pick('louvre', 1)], colors: ['green', 'blue', 'darkGreen', 'brown'] },
    grille: { ground: 1, upper: 0.6, kinds: [pick('bars', 3), pick('basket', 1)] }, glazing: { frame: ['brown', 'green', 'blue'], mullions: 1, transoms: 2 },
    balcony: { depth: [0.7, 0.95], over: [0.25, 0.45], slab: 0.13, bracket: 'iron', rail: [pick('iron', 1)], curved: 0, skipFirst: 0 },
    entrance: { shape: ['pointed', 'segmental', 'round'], w: [1.0, 1.25], h: [2.2, 2.6], steps: [0, 3], canopy: 0, surround: 'toothed' },
    shop: { shape: ['pointed', 'segmental', 'round'], w: [1.9, 2.5], h: [2.6, 3.1], bay: 3.1, surround: 'toothed', awning: 0.5, sign: 0.3 },
    bands: { plinth: { p: 0.15, h: [0.3, 0.5], proj: 0.04 }, string: { p: 0.12, h: 0.16, proj: 0.04 }, cornice: { p: 0.2, h: [0.16, 0.24], proj: [0.08, 0.14], dentils: 0 } },
    quoins: { p: 0.35, w: [0.6, 0.4], proj: 0.015 },
    parapet: { kinds: [pick('parapet', 3), pick('claypipe', 2)], h: [0.4, 0.8], coping: { h: 0.1, proj: 0.03 } },
    stone: { dressing: [pick('tubzeh', 3), pick('taltish', 3), pick('rubble', 1)], side: 'rubble', trim: 'taltish', course: [0.24, 0.4], joint: 0.018, pointing: 'light', tints: ['weathered', 'grey', 'honey', 'gold', 'cream'] },
    later: { ac: 0.1, enclosed: 0.1, added: 0.35, pipe: 0.7 },
    variants: {
      house: { weight: 6, patterns: [['W', 2], ['WX', 2], ['WWX', 1], ['XW', 2], ['WK', 1]] },
      suq: { weight: 2, retail: true, patterns: [['W', 2], ['WX', 2], ['K', 1]] },
      // Mamluk street fronts: flat shallow recess, banded (ablaq) stone. Rare, decorative.
      mamluk: { weight: 0.15, front: [8, 13], irregular: 0.2, patterns: [['WXW', 1], ['W', 1]], win: [{ shape: 'flat', w: [0.9, 1.1], r: [1.5, 1.8], sill: [0.9, 1.2], p: 1 }], surround: [pick('toothed', 1, { w: 0.3, proj: 0.02 })],
        entrance: { shape: 'pointed', w: [1.3, 1.5], h: [2.8, 3.1], steps: [0, 2] }, bands: { string: { p: 0.9 }, cornice: { p: 0.8 } }, stone: { dressing: [pick('smooth', 1)], banded: true, course: [0.3, 0.42] } },
    },
  },

  // Free-standing houses: Talbiya, Katamon, Baka, the German Colony.
  villa: {
    label: 'Historic Villas', era: [1873, 1948],
    front: [9, 19], storey: { g: [3.8, 4.2], s: [3.9, 4.4], u: [3.7, 4.2] }, bay: [2.4, 3.3, 4.8], margin: 0.9, blankSide: 0.12, sidePatterns: [['W', 4], ['WXW', 1], ['WKW', 1]],
    win: [{ shape: 'round', w: [1.05, 1.25], r: [1.7, 1.95], sill: [0.8, 0.95], p: 3 }, { shape: 'segmental', w: [1.05, 1.2], r: [1.6, 1.85], sill: [0.8, 0.95], p: 2 }, { shape: 'twin', w: [0.7, 0.8], r: [2.4, 2.7], sill: [0.8, 0.9], p: 2 }],
    door: { shape: 'round', w: [1.1, 1.25], h: [2.75, 2.95] }, triple: { centre: [1.3, 1.55], side: [0.75, 0.95], r: 1.95 },
    reveal: [0.25, 0.35], surround: [pick('hood', 3, { w: 0.24, proj: 0.05 }), pick('smooth', 3, { w: 0.2, proj: 0.035 }), pick('toothed', 1, { w: 0.25, proj: 0.02 })], key: 0.45,
    sill: { h: 0.13, proj: 0.08, over: 0.14 },
    shutters: { p: 0.7, kinds: [pick('louvre', 1)], colors: ['green', 'darkGreen', 'green', 'grey', 'brown'] },
    grille: { ground: 0.8, upper: 0.2, kinds: [pick('bars', 1), pick('ornate', 2)] }, glazing: { frame: ['white', 'green', 'brown'], mullions: 1, transoms: 2 },
    balcony: { depth: [1.2, 1.7], over: [0.4, 0.8], slab: 0.16, bracket: 'stone', rail: [pick('ironOrnate', 3), pick('iron', 1), pick('balusters', 1)], curved: 0.4, skipFirst: 0 },
    entrance: { shape: 'round', w: [1.3, 1.6], h: [2.8, 3.1], steps: [3, 6], canopy: 0.1, surround: 'smooth' },
    bands: { plinth: { p: 0.85, h: [0.5, 0.9], proj: 0.06 }, string: { p: 0.85, h: 0.18, proj: 0.05 }, cornice: { p: 0.9, h: [0.26, 0.36], proj: [0.2, 0.32], dentils: 0.2 } },
    quoins: { p: 0.7, w: [0.62, 0.38], proj: 0.03 }, parapet: { kinds: [pick('parapet', 3), pick('balustrade', 1)], h: [0.5, 0.8], coping: { h: 0.12, proj: 0.06 } },
    stone: { dressing: [pick('taltish', 3), pick('tubzeh', 3), pick('mutabeh', 1)], side: 'tubzeh', trim: 'smooth', course: [0.25, 0.3], joint: 0.01, pointing: 'light', tints: ['cream', 'honey', 'rose', 'pale'] },
    later: { ac: 0.08, enclosed: 0.15, added: 0.2, pipe: 0.5 },
    variants: {
      triple: { weight: 4, patterns: [['WTW', 6], ['WWTWW', 2], ['T', 1], ['WBW', 1]] },
      eclectic: { weight: 3, patterns: [['WBW', 2], ['WTW', 2], ['BWWB', 1], ['WWB', 1]], pilasters: 0.35, bands: { cornice: { dentils: 0.6 } } },
      // Templer houses (from 1873): one or two storeys, tiled roof, green shutters, plain flat-arched windows.
      templer: { weight: 2, patterns: [['W', 3], ['WBW', 2]], storey: { g: [3.5, 3.9], u: [3.4, 3.7] },
        win: [{ shape: 'flat', w: [1.0, 1.15], r: [1.5, 1.75], sill: [0.85, 0.95], p: 2 }, { shape: 'segmental', w: [1.0, 1.15], r: [1.55, 1.8], sill: [0.85, 0.95], p: 2 }],
        door: { shape: 'flat', w: [1.0, 1.15], h: [2.4, 2.6] }, surround: [pick('toothed', 3, { w: 0.24, proj: 0.02 }), pick('voussoir', 1, { w: 0.24, proj: 0 })],
        shutters: { p: 0.95, colors: ['green', 'darkGreen'] }, balcony: { bracket: 'iron', curved: 0, rail: [pick('iron', 1)] }, entrance: { shape: 'segmental', h: [2.5, 2.8] },
        bands: { string: { p: 0.4 }, cornice: { p: 0.4, h: [0.18, 0.24], proj: [0.1, 0.18] } } },
    },
  },
};

const plain = (x) => x && typeof x === 'object' && !Array.isArray(x);
function merge(a, b) {
  const out = { ...a };
  for (const k in b) out[k] = plain(b[k]) && plain(a?.[k]) ? merge(a[k], b[k]) : b[k];
  return out;
}
/** Every style / variant with all values filled in: VARIANTS['commercial/arcade']. */
export const VARIANTS = {};
for (const [id, s] of Object.entries(STYLES)) {
  const { variants, ...shared } = s;
  for (const [v, own] of Object.entries(variants)) VARIANTS[`${id}/${v}`] = { ...merge(merge(BASE, shared), own), style: id, variant: v };
}
export const variantsOf = (style) => Object.keys(STYLES[style].variants);

// Neighbourhoods -----------------------------------------------------------------------------
// ring: lat, lon pairs; box: [south, west, north, east]. The first hit wins. The Old City outline
// is OpenStreetMap's (public/data/landmarks.json, simplified); all other limits are approximate.
// weights: how often each style appears. These are judgement, not statistics.
export const AREAS = [
  { id: 'jewish_quarter', name: 'Jewish Quarter', box: [31.7738, 35.2298, 31.7764, 35.2338], weights: { modern: 5, oldcity: 5 }, force: { modern: 'neo' } },
  { id: 'old_city', name: 'Old City', ring: [31.7784, 35.2257, 31.7729, 35.2277, 31.7728, 35.2297, 31.7734, 35.2323, 31.775, 35.2358, 31.7761, 35.2376, 31.7838, 35.2368, 31.7834, 35.2351, 31.7825, 35.2313, 31.7792, 35.2259], weights: { oldcity: 9, ottoman: 1 } },
  { id: 'jaffa_street', name: 'Jaffa Street and the triangle', box: [31.7795, 35.2135, 31.7845, 35.2232], weights: { commercial: 6, mandate: 2.5, ottoman: 0.8, modern: 1.4, blocks: 0.3 } },
  { id: 'mahane_yehuda', name: 'Mahane Yehuda', box: [31.7837, 35.2115, 31.786, 35.2135], weights: { commercial: 6, ottoman: 4, mandate: 1, modern: 0.4 } },
  { id: 'nahlaot', name: 'Nahlaot', box: [31.7785, 35.2075, 31.7837, 35.2135], weights: { ottoman: 7, mandate: 1.5, modern: 1.5, blocks: 0.7 } },
  { id: 'mea_shearim', name: 'Mea Shearim, Geula, Bukharan Quarter', box: [31.7845, 35.2135, 31.79, 35.2265], weights: { ottoman: 5, mandate: 3.5, blocks: 1.5, commercial: 1.2, modern: 0.8 } },
  { id: 'prophets', name: 'Street of the Prophets, Musrara, Russian Compound', box: [31.7795, 35.2215, 31.7845, 35.2305], weights: { ottoman: 5, mandate: 3, commercial: 1, villa: 1.5, modern: 1.2 } },
  { id: 'sheikh_jarrah', name: 'American Colony, Sheikh Jarrah, Bab a-Zahra', box: [31.7825, 35.2265, 31.79, 35.2375], weights: { ottoman: 2, mandate: 3, villa: 3, commercial: 1.2, blocks: 1.2, modern: 1.2 } },
  { id: 'mamilla', name: 'Mamilla, King David Street, Mahane Israel', box: [31.7735, 35.2185, 31.7795, 35.2275], weights: { mandate: 4, modern: 3, ottoman: 2, commercial: 1.5 } },
  { id: 'yemin_moshe', name: 'Yemin Moshe', box: [31.7695, 35.2215, 31.7752, 35.2265], weights: { ottoman: 7, mandate: 1.5, modern: 1 } },
  { id: 'rehavia', name: 'Rehavia', box: [31.77, 35.205, 31.7785, 35.2175], weights: { mandate: 7, blocks: 1.6, modern: 2, villa: 0.8 }, prefer: { mandate: 'international' } },
  { id: 'talbiya', name: 'Talbiya', box: [31.7665, 35.212, 31.7735, 35.2215], weights: { villa: 5, mandate: 3, blocks: 1.2, modern: 1.8 }, prefer: { villa: 'triple' } },
  { id: 'german_colony', name: 'German Colony', box: [31.76, 35.2165, 31.7672, 35.224], weights: { villa: 6, ottoman: 1.5, mandate: 2, modern: 1.4 }, prefer: { villa: 'templer' } },
  { id: 'katamon', name: 'Katamon', box: [31.76, 35.205, 31.77, 35.2165], weights: { villa: 3.5, mandate: 3.5, blocks: 3, modern: 1.4 } },
  { id: 'silwan', name: 'Silwan, Abu Tor, Ras al-Amud', box: [31.765, 35.2265, 31.7748, 35.2455], weights: { blocks: 4, mandate: 2.5, oldcity: 1.5, ottoman: 1, modern: 1 } },
  { id: 'east', name: 'Mount of Olives, At-Tur', box: [31.765, 35.2365, 31.79, 35.253], weights: { blocks: 4, mandate: 2.5, ottoman: 1, modern: 1.4 } },
];
/** Fallback for the rest of the city. */
export const DEFAULT_AREA = { id: 'city', name: 'Jerusalem', weights: { mandate: 2.5, blocks: 3, modern: 2.5, ottoman: 1, villa: 0.8, commercial: 0.4 } };
