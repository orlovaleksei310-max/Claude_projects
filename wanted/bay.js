/* bay.js - the Greater Neon Bay region: a Seattle-style metro area (big downtown, lakes, sound, floating bridges, freeways,
   suburbs, small towns, farmland, a national park and the mountains). Pure data: game.js turns it into blocks. */
(function () {
  'use strict';
  const NX = 60, NY = 78;   // blocks (each block is 320 px, so the region is 19,200 x 24,960 px)
  function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // mixes of block types
  const DENSE = [['bld', 0.64], ['plaza', 0.08], ['lot', 0.12], ['park', 0.06], ['ware', 0.1]];
  const MID = [['bld', 0.46], ['house', 0.22], ['lot', 0.14], ['park', 0.1], ['plaza', 0.08]];
  const SUB = [['house', 0.7], ['park', 0.1], ['lot', 0.05], ['bld', 0.15]];
  const HOMES = [['house', 0.82], ['park', 0.12], ['lot', 0.06]];
  const RICH = [['estate', 0.64], ['park', 0.2], ['plaza', 0.04], ['bld', 0.12]];
  const IND = [['ware', 0.46], ['dock', 0.08], ['lot', 0.2], ['bld', 0.26]];
  const CAMPUS = [['bld', 0.4], ['lot', 0.28], ['house', 0.2], ['park', 0.12]];
  const FARMS = [['farm', 0.55], ['meadow', 0.3], ['forest', 0.15]];
  const PARKY = [['park', 0.42], ['house', 0.38], ['forest', 0.2]];
  const pickMix = (mix, r) => { let a = 0; for (const [t, p] of mix) { a += p; if (r < a) return t; } return mix[0][0]; };

  // towns and neighbourhoods: [id, name, centre i, centre j, radius i, radius j, core mix, ring mix, coreFrac]
  const TOWNS = [
    ['downtown', 'Downtown Neon Bay', 24.2, 32, 3.9, 6.4, DENSE, MID, 0.62],
    ['belltown', 'Belltown', 23, 28.2, 2.6, 1.9, DENSE, MID, 0.45],
    ['capitol', 'Capitol Rise', 29.4, 32, 1.7, 4.2, MID, HOMES, 0.3],
    ['fairmont', 'Fairmont', 24, 23, 3.2, 2.4, MID, HOMES, 0.3],
    ['ballast', 'Ballast', 19.3, 23, 2.6, 2.3, IND, HOMES, 0.25],
    ['northgate', 'Northgate', 26, 17.5, 3.4, 2.8, MID, SUB, 0.3],
    ['westpoint', 'West Point', 17.6, 41, 2.4, 3.8, PARKY, PARKY, 0.3],
    ['harborrow', 'Harbor Row', 24, 43, 3.4, 2.8, IND, IND, 0.5],
    ['beacon', 'Beacon Hill', 28.3, 46, 2.2, 3.2, HOMES, HOMES, 0.3],
    ['georgetown', 'Georgetown', 24, 48.3, 2.8, 2.1, IND, HOMES, 0.4],
    ['seatac', 'Sea-Tac', 26.5, 53.4, 3.2, 2.6, [['lot', 0.34], ['ware', 0.3], ['plaza', 0.12], ['bld', 0.24]], IND, 0.5],
    ['rentonvale', 'Rentonvale', 33, 56, 3.2, 2.6, SUB, SUB, 0.3],
    ['kirkwood', 'Kirkwood', 36, 21, 2.9, 3.2, SUB, HOMES, 0.3],
    ['redwater', 'Redwater', 44, 24, 3.6, 3.4, CAMPUS, SUB, 0.45],
    ['bellview', 'Bellview', 41, 36, 3.3, 3.8, DENSE, MID, 0.55],
    ['hillcrest', 'Hillcrest Heights', 36, 32.6, 1.8, 3, RICH, RICH, 0.6],
    ['bothwell', 'Bothwell', 35, 11, 3.2, 3.2, SUB, HOMES, 0.3],
    ['pinecrest', 'Pinecrest Estates', 43, 12, 3, 3, RICH, RICH, 0.6],
    ['issa', 'Issa Falls', 46, 45, 3, 3, MID, SUB, 0.35],
    ['snoq', 'Snoq Falls', 52, 34, 1.9, 1.9, SUB, HOMES, 0.3],
    ['everdale', 'Everdale', 29.5, 4.2, 3.8, 3.2, IND, MID, 0.5],
    ['lynnhaven', 'Lynnhaven', 24, 11.5, 3.2, 2.8, SUB, HOMES, 0.3],
    ['edmund', 'Edmund Beach', 18.6, 14.5, 2.2, 2.4, HOMES, HOMES, 0.3],
    ['kent', 'Kent Valley', 27.5, 59.5, 3.3, 2.5, IND, SUB, 0.45],
    ['auburn', 'Auburn Flats', 34.5, 63.5, 3.1, 2.7, SUB, FARMS, 0.35],
    ['federal', 'Federal Heights', 20.5, 62.5, 3.2, 2.2, SUB, HOMES, 0.3],
    ['maple', 'Maple Grove', 26.5, 67.8, 3.6, 3, SUB, HOMES, 0.3],
    ['rusty', 'Port Rusty', 19, 72.8, 5.4, 3.3, IND, MID, 0.55],
    ['gig', 'Gig Harbor', 4, 73.5, 2.6, 2.6, SUB, HOMES, 0.3],
    ['willow', 'Willow Creek', 43, 62, 6.5, 5.5, FARMS, FARMS, 0.5]
  ];
  const AREA_EXTRA = { sound: 'Puget Sound', lake: 'Lake Washington', redwood: 'Redwood National Park', cascade: 'Cascade Range', rural: 'Countryside', canal: 'Ship Canal' };

  // special buildings: [i, j, id, name, key]
  const SPECIALS = [
    [24, 30, 'tower', 'Skyline Tower', 'tower'], [22, 33, 'police', 'Police HQ', 'police1'], [26, 29, 'hospital', 'Neon General', 'hosp1'], [23, 35, 'gun', 'Bang Auto Parts', 'gun1'],
    [25, 36, 'safe', 'Safehouse', 'safe'], [22, 29, 'garage', 'Fresh Coat Garage', 'garage1'], [25, 33, 'bank', 'Neon Bank', 'bank'], [26, 31, 'mall', 'Neon Mall', 'mall'], [24, 34, 'station', 'Downtown Station', 'st-down'],
    [41, 35, 'bank', 'Bellview Trust', 'bellbank'], [40, 34, 'police', 'Bellview PD', 'police2'], [42, 37, 'hospital', 'Bellview Medical', 'hosp2'], [40, 37, 'gun', 'Bang Auto Parts Eastside', 'gun2'], [41, 38, 'garage', 'Eastside Paint & Body', 'garage2'],
    [36, 32, 'manor', 'Hillcrest Manor', 'manor'],
    [43, 12, 'jacob', "Jacob's Mansion", 'jacob'],
    [3, 33, 'ranger', 'Ranger Station', 'ranger'],
    [29, 4, 'station', 'Everdale Station', 'st-ever'], [28, 5, 'police', 'Everdale PD', 'police3'], [30, 4, 'gun', 'Bang Auto Parts Everdale', 'gun3'],
    [24, 11, 'station', 'Lynnhaven Station', 'st-lynn'], [24, 23, 'station', 'Fairmont Station', 'st-fair'], [28, 46, 'station', 'Beacon Hill Station', 'st-beacon'],
    [26, 53, 'station', 'Sea-Tac Station', 'st-seatac'], [26, 54, 'airport', 'Sea-Tac Airport', 'airport'], [27, 59, 'station', 'Kent Station', 'st-kent'], [26, 67, 'station', 'Maple Grove Station', 'st-maple'],
    [19, 72, 'station', 'Port Rusty Station', 'st-rusty'], [20, 71, 'fence', "Rusty's Pawn", 'fence'], [22, 73, 'chop', 'Tow Yard', 'chop'], [14, 72, 'dock', 'The Docks', 'dock'],
    [18, 74, 'police', 'Port Rusty PD', 'police4'], [17, 72, 'hospital', 'Port Rusty General', 'hosp3'], [21, 74, 'garage', 'Rusty Paint & Body', 'garage3'], [20, 72, 'gun', 'Bang Auto Parts Port', 'gun4'],
    [33, 56, 'hospital', 'Rentonvale Clinic', 'hosp4'], [36, 21, 'police', 'Kirkwood PD', 'police5'], [44, 24, 'hospital', 'Redwater Medical', 'hosp5']
  ];
  // road lines through the wild: [name, [[i,j] corner nodes...]] (freeways, bridges and the park road); consecutive nodes share a row or column
  const FREEWAYS = [
    ['I-5', [[28, 1], [28, 62], [24, 62], [24, 77]]],
    ['I-405', [[38, 7], [38, 60]]],
    ['I-90', [[20, 40], [56, 40]]],
    ['SR-520', [[28, 30], [40, 30], [40, 24], [44, 24]]],
    ['SR-522', [[28, 18], [38, 18]]],
    ['SR-900', [[28, 50], [38, 50]]],
    ['SR-16', [[3, 67], [14, 67]]]
  ];
  const ROADS = [['Park Road', [[3, 6], [3, 67]]], ['Cascade Road', [[44, 24], [52, 24], [52, 34]]], ['Willow Road', [[38, 55], [38, 66], [48, 66]]]];
  const BRIDGE_LINES = [   // water crossings (the edges that are wet get a deck): [axis, line, from, to]
    ['h', 18, 31, 35], ['h', 30, 31, 35], ['h', 40, 31, 35], ['h', 50, 31, 35], ['h', 67, 9, 14],
    ['v', 21, 26, 27], ['v', 24, 26, 27], ['v', 28, 26, 27], ['v', 30, 26, 27]
  ];

  window.BAYGEN = function () {
    const rng = mulberry(2024), hs = (a, b, c) => { const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return n - Math.floor(n); };
    const T = [], AR = [], areaNames = [], areaIdx = {};
    const areaOf = (id, name) => { if (areaIdx[id] === undefined) { areaIdx[id] = areaNames.length; areaNames.push({ id, name }); } return areaIdx[id]; };
    for (let i = 0; i < NX; i++) { T[i] = new Array(NY).fill('forest'); AR[i] = new Array(NY).fill(0); }
    const inb = (i, j) => i >= 0 && j >= 0 && i < NX && j < NY;
    const rural = areaOf('rural', AREA_EXTRA.rural);
    // ---- base land: forests, meadows, farms; the Cascades in the east
    const lf = (i, j) => Math.sin(i * 0.31 + j * 0.17) + Math.sin(i * 0.13 - j * 0.29 + 1.7) + Math.sin((i + j) * 0.09);
    for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
      const n = lf(i, j), r = hs(i, j, 3); let t;
      if (i >= 51) t = (r < 0.55 + (i - 51) * 0.04) ? 'peak' : 'forest'; else if (n > 1.1) t = 'meadow'; else if (n < -0.4) t = 'forest'; else t = r < 0.5 ? 'forest' : r < 0.78 ? 'meadow' : 'farm';
      T[i][j] = t; AR[i][j] = i >= 51 ? areaOf('cascade', AREA_EXTRA.cascade) : rural;
    }
    // Mount Rainier in the south-east
    for (let i = 46; i < NX; i++) for (let j = 66; j < NY; j++) if (Math.hypot(i - 52.5, j - 71.5) < 5.4) { T[i][j] = hs(i, j, 8) < 0.7 ? 'peak' : 'forest'; AR[i][j] = areaOf('cascade', AREA_EXTRA.cascade); }
    // ---- the national park on the western peninsula
    const park = areaOf('redwood', AREA_EXTRA.redwood);
    for (let i = 0; i <= 5; i++) for (let j = 4; j <= 66; j++) { const r = hs(i, j, 5); T[i][j] = r < 0.62 ? 'forest' : r < 0.84 ? 'meadow' : 'peak'; AR[i][j] = park; }
    for (let i = 0; i <= 9; i++) for (let j = 62; j <= 77; j++) { T[i][j] = 'forest'; AR[i][j] = park; }
    // ---- water: Puget Sound, the Ship Canal and Lake Union, Lake Washington, Lake Crescent
    const sound = areaOf('sound', AREA_EXTRA.sound), lake = areaOf('lake', AREA_EXTRA.lake), canal = areaOf('canal', AREA_EXTRA.canal);
    const coast = j => { if (j >= 62) return 12; const bay = 4.6 * Math.exp(-Math.pow((j - 32) / 3.2, 2)); return Math.round(15.5 + 2 * Math.sin(j * 0.17 + 0.5) + 1.2 * Math.sin(j * 0.47) + bay); };
    for (let j = 0; j < NY; j++) { const c = coast(j); for (let i = (j >= 4 && j <= 66 ? 6 : j >= 62 ? 10 : 0); i <= c; i++) { T[i][j] = 'water'; AR[i][j] = sound; } }
    // peninsula tip west of the narrows is land; north of j=4 is open water
    for (let i = 0; i <= 5; i++) for (let j = 0; j < 4; j++) { T[i][j] = 'water'; AR[i][j] = sound; }
    // West Point peninsula pokes into the sound
    for (let i = 14; i <= 19; i++) for (let j = 37; j <= 45; j++) if (Math.hypot((i - 17.5) / 3.2, (j - 41) / 5) < 1) { T[i][j] = 'park'; AR[i][j] = areaOf('westpoint', 'West Point'); }
    const lakeSpan = j => (j >= 20 && j <= 48) ? [31, 34] : ((j >= 14 && j < 20) || (j > 48 && j <= 53)) ? [32, 33] : null;
    for (let j = 0; j < NY; j++) { const s = lakeSpan(j); if (s) for (let i = s[0]; i <= s[1]; i++) { T[i][j] = 'water'; AR[i][j] = lake; } }
    for (let i = coast(26) + 1; i <= 30; i++) { T[i][26] = 'water'; AR[i][26] = canal; }
    for (const [i, j] of [[25, 27], [26, 27]]) { T[i][j] = 'water'; AR[i][j] = canal; }
    for (const [i, j] of [[2, 38], [3, 38], [2, 39], [3, 39]]) { T[i][j] = 'water'; AR[i][j] = park; }
    // ---- towns: the closer to the centre, the denser; the nearest centre wins
    const protectedWater = (i, j) => T[i][j] === 'water';
    const townIdx = TOWNS.map(t => areaOf(t[0], t[1]));
    for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
      if (protectedWater(i, j)) continue; let best = -1, bd = 1e9;
      TOWNS.forEach((t, k) => { const d = Math.pow((i + 0.5 - t[2] - 0.5) / t[4], 2) + Math.pow((j + 0.5 - t[3] - 0.5) / t[5], 2); if (d < 1 && d < bd) { bd = d; best = k; } });
      if (best < 0) continue; const t = TOWNS[best], core = bd < t[8] * t[8], mix = core ? t[6] : t[7];
      T[i][j] = pickMix(mix, rng()); AR[i][j] = townIdx[best];
    }
    // suburban sprawl: land between towns fills in with houses, thinning out away from each centre
    for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
      if (protectedWater(i, j) || AR[i][j] !== rural && AR[i][j] !== undefined && AR[i][j] < 0) continue; if (!['forest', 'meadow', 'farm'].includes(T[i][j]) || AR[i][j] !== rural) continue;
      let best = -1, bd = 1e9; TOWNS.forEach((t, k) => { if (t[7] === FARMS || t[0] === 'snoq') return; const d = Math.pow((i - t[2]) / t[4], 2) + Math.pow((j - t[3]) / t[5], 2); if (d < bd) { bd = d; best = k; } });
      if (best < 0 || bd > 3.4) continue; if (rng() < Math.min(0.85, (3.4 - bd) / 1.6)) { T[i][j] = pickMix(SUB, rng()); AR[i][j] = townIdx[best]; }
    }
    // Mercer Island sits in the middle of the lake (I-90 crosses it)
    for (const [i, j] of [[32, 39], [33, 39], [32, 40], [33, 40]]) { T[i][j] = 'estate'; AR[i][j] = areaOf('mercer', 'Mercer Isle'); }
    // the Elliott Bay waterfront: docks along the shore south of downtown
    for (let j = 36; j <= 44; j++) { const i = coast(j) + 1; if (inb(i, j) && T[i][j] !== 'water' && T[i][j] !== 'estate' && (T[i][j] === 'bld' || T[i][j] === 'lot' || T[i][j] === 'ware') && rng() < 0.6) T[i][j] = 'dock'; }
    // ---- special buildings
    const special = {};
    for (const [i, j, id, name, key] of SPECIALS) { if (!inb(i, j)) continue; special[i + ',' + j] = { id, name, key }; }
    // ---- roads that exist even in the wild (freeways, bridges, park road): edge sets
    const road = {}, fwy = {}, bridge = {};
    const mark = (set, i, j, d, name) => { set[i + ',' + j + ',' + d] = name || 1; };
    const walk = (nodes, fn) => { for (let k = 0; k + 1 < nodes.length; k++) { let [a, b] = nodes[k]; const [c, d] = nodes[k + 1]; while (a !== c || b !== d) { if (a !== c) { const s = Math.sign(c - a); fn(Math.min(a, a + s), b, 0); a += s; } else { const s = Math.sign(d - b); fn(a, Math.min(b, b + s), 1); b += s; } } } };
    for (const [name, nodes] of FREEWAYS) walk(nodes, (i, j, d) => { mark(road, i, j, d, name); mark(fwy, i, j, d, name); });
    for (const [name, nodes] of ROADS) walk(nodes, (i, j, d) => mark(road, i, j, d, name));
    for (const [ax, L, a, b] of BRIDGE_LINES) { for (let k = a; k < b; k++) { if (ax === 'h') { mark(road, k, L, 0, 'Bridge'); mark(bridge, k, L, 0); } else { mark(road, L, k, 1, 'Bridge'); mark(bridge, L, k, 1); } } }
    // the Narrows, Montlake-style cut and other crossings are part of the freeway list; stations in order from north to south
    const stations = SPECIALS.filter(s => s[2] === 'station').sort((a, b) => a[1] - b[1]).map(s => ({ i: s[0], j: s[1], name: s[3], key: s[4] }));
    const MAJOR = ['downtown', 'bellview', 'rusty', 'everdale', 'lynnhaven', 'redwater', 'kirkwood', 'issa', 'maple', 'kent', 'auburn', 'bothwell', 'pinecrest', 'hillcrest', 'rentonvale', 'seatac', 'harborrow', 'northgate', 'fairmont', 'westpoint', 'gig', 'willow', 'snoq', 'federal'];
    const labels = TOWNS.filter(t => MAJOR.includes(t[0])).map(t => ({ name: t[1], i: t[2], j: t[3] }));
    return { NX, NY, T, AR, labels, areas: areaNames, special, road, fwy, bridge, stations, freeNames: FREEWAYS.map(f => f[0]), mapLabels: [['PUGET SOUND', 10.5, 20, '#bfe3ff'], ['LAKE WASH.', 32.5, 22, '#bfe3ff'], ['CASCADES', 55, 14, '#fff'], ['REDWOOD NP', 3, 50, '#d8ffd0']] };
  };
})();
