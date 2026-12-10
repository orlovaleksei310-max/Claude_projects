/* pdx.js - the Portland Metro region (Oregon): downtown Portland on the Willamette, the Columbia River to the north,
   Forest Park, the Coast Range in the west, Mount Hood in the east, suburbs and farm towns. Same data shape as bay.js. */
(function () {
  'use strict';
  const NX = 48, NY = 60;   // blocks of 320 px: 15,360 x 19,200 px
  function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const DENSE = [['bld', 0.64], ['plaza', 0.08], ['lot', 0.12], ['park', 0.06], ['ware', 0.1]];
  const MID = [['bld', 0.46], ['house', 0.22], ['lot', 0.14], ['park', 0.1], ['plaza', 0.08]];
  const SUB = [['house', 0.7], ['park', 0.1], ['lot', 0.05], ['bld', 0.15]];
  const HOMES = [['house', 0.82], ['park', 0.12], ['lot', 0.06]];
  const RICH = [['estate', 0.64], ['park', 0.2], ['plaza', 0.04], ['bld', 0.12]];
  const IND = [['ware', 0.46], ['dock', 0.08], ['lot', 0.2], ['bld', 0.26]];
  const CAMPUS = [['bld', 0.4], ['lot', 0.28], ['house', 0.2], ['park', 0.12]];
  const FARMS = [['farm', 0.55], ['meadow', 0.3], ['forest', 0.15]];
  const PARKY = [['park', 0.42], ['house', 0.38], ['forest', 0.2]];
  const AIRMIX = [['lot', 0.34], ['ware', 0.3], ['plaza', 0.12], ['bld', 0.24]];
  const pickMix = (mix, r) => { let a = 0; for (const [t, p] of mix) { a += p; if (r < a) return t; } return mix[0][0]; };
  // [id, name, centre i, centre j, radius i, radius j, core mix, ring mix, coreFrac]
  const TOWNS = [
    ['dtp', 'Downtown Portland', 19.5, 25.5, 3.2, 4.2, DENSE, MID, 0.6],
    ['pearl', 'Pearl District', 19.5, 17.5, 2.2, 2.4, DENSE, MID, 0.45],
    ['lloyd', 'Lloyd District', 28, 20.5, 2.6, 2.6, DENSE, MID, 0.45],
    ['hawthorne', 'Hawthorne', 28.5, 29.5, 2.6, 3, MID, HOMES, 0.35],
    ['sellwood', 'Sellwood', 27.5, 39.5, 2.6, 3, HOMES, HOMES, 0.3],
    ['alberta', 'Alberta Arts', 28, 10.5, 3, 2.4, HOMES, HOMES, 0.3],
    ['stjohns', 'St. Johns', 18, 8.5, 2.4, 2.2, IND, HOMES, 0.45],
    ['ohsu', 'Council Crest', 17, 31, 2.4, 2.6, RICH, RICH, 0.5],
    ['beaverton', 'Beaverton', 11, 25.5, 3.8, 3.2, MID, SUB, 0.35],
    ['hillsboro', 'Hillsboro', 5.5, 20, 3.6, 3.6, CAMPUS, SUB, 0.4],
    ['cedarmill', 'Cedar Mill', 8, 12, 2.6, 2.6, SUB, HOMES, 0.3],
    ['tigard', 'Tigard', 14, 37, 3, 3, SUB, HOMES, 0.3],
    ['lakeoswego', 'Lake Oswego', 18.5, 42, 2.6, 2.6, RICH, RICH, 0.6],
    ['tualatin', 'Tualatin', 12, 47, 3, 2.6, IND, SUB, 0.4],
    ['wilsonville', 'Wilsonville', 18, 53, 3.2, 2.8, SUB, CAMPUS, 0.3],
    ['oregoncity', 'Oregon City', 27, 50, 3, 2.8, MID, SUB, 0.35],
    ['happyvalley', 'Happy Valley', 34, 42, 3, 3, SUB, HOMES, 0.3],
    ['gresham', 'Gresham', 38, 22, 4, 3.6, MID, SUB, 0.4],
    ['troutdale', 'Troutdale', 42, 11, 3, 2.6, SUB, FARMS, 0.3],
    ['vancouver', 'Vancouver', 27, 0.6, 5, 1.2, SUB, SUB, 0.4],
    ['pdxair', 'Airport District', 31, 7, 2.6, 2, AIRMIX, IND, 0.5],
    ['sandy', 'Sandy', 44, 28, 2.6, 2.4, SUB, FARMS, 0.3],
    ['canby', 'Canby Farms', 25, 57, 5, 2.6, FARMS, FARMS, 0.5],
    ['farms', 'Willamette Valley', 8, 54, 7, 5, FARMS, FARMS, 0.5]
  ];
  const AREA_EXTRA = { rural: 'Oregon Countryside', columbia: 'Columbia River', willamette: 'Willamette River', hood: 'Mount Hood National Forest', coast: 'Coast Range', forestpark: 'Forest Park', lake: 'Oswego Lake' };
  // [i, j, id, name, key]
  const SPECIALS = [
    [20, 24, 'tower', 'Portland Dispatch Tower', 'tower'], [19, 27, 'police', 'Portland Central PD', 'police1'], [17, 30, 'hospital', 'OHSU Hospital', 'hosp1'],
    [21, 26, 'gun', 'Bang Auto Parts PDX', 'gun1'], [20, 28, 'safe', 'Portland Home', 'safe'], [20, 22, 'garage', 'Rose City Paint & Body', 'garage1'],
    [19, 24, 'bank', 'Rose City Bank', 'bank'], [28, 21, 'mall', 'Lloyd Center', 'mall'], [21, 25, 'station', 'Downtown PDX Station', 'st-down'],
    [27, 22, 'station', 'Lloyd Station', 'st-lloyd'], [38, 23, 'station', 'Gresham Station', 'st-gresham'], [31, 8, 'station', 'Airport Station', 'st-air'],
    [11, 26, 'station', 'Beaverton Station', 'st-beav'], [5, 21, 'station', 'Hillsboro Station', 'st-hills'], [27, 45, 'station', 'Milwaukie Station', 'st-milw'],
    [28, 31, 'station', 'Hawthorne Station', 'st-haw'], [31, 6, 'airport', 'Portland Intl Airport', 'airport'],
    [28, 23, 'hospital', 'Providence Hospital', 'hosp2'], [29, 29, 'police', 'East Precinct', 'police2'], [37, 22, 'police', 'Gresham PD', 'police3'],
    [36, 22, 'garage', 'Gresham Auto Body', 'garage2'], [11, 24, 'hospital', 'Beaverton Medical', 'hosp3'], [13, 12, 'ranger', 'Forest Park Ranger', 'ranger'],
    [18, 41, 'manor', 'Lake Oswego Manor', 'manor'], [28, 30, 'fence', 'Hawthorne Antiques', 'fence'], [18, 8, 'dock', 'Port of Portland', 'dock'],
    [38, 21, 'bank', 'Gresham Credit Union', 'bank2'], [14, 36, 'police', 'Tigard PD', 'police4'], [27, 49, 'hospital', 'Oregon City Clinic', 'hosp4']
  ];
  const FREEWAYS = [
    ['I-5', [[25, 1], [25, 36], [21, 36], [21, 58]]],
    ['I-405', [[25, 18], [21, 18], [21, 36]]],
    ['I-84', [[25, 12], [47, 12]]],
    ['I-205', [[34, 1], [34, 56]]],
    ['US-26', [[1, 22], [21, 22]]],
    ['OR-217', [[10, 22], [10, 46], [21, 46]]],
    ['US-26 East', [[25, 34], [47, 34]]]
  ];
  const ROADS = [['Mt Hood Hwy', [[42, 34], [42, 56]]], ['Gorge Road', [[40, 12], [40, 5]]], ['Skyline Blvd', [[12, 5], [12, 22]]]];
  const BRIDGE_LINES = [['v', 25, 2, 4], ['v', 34, 2, 4], ['h', 10, 22, 24], ['h', 14, 22, 24], ['h', 18, 22, 24], ['h', 20, 22, 24], ['h', 26, 22, 24], ['h', 31, 22, 24], ['h', 36, 22, 24]];

  window.PDXGEN = function () {
    const rng = mulberry(1851), hs = (a, b, c) => { const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return n - Math.floor(n); };
    const T = [], AR = [], areaNames = [], areaIdx = {};
    const areaOf = (id, name) => { if (areaIdx[id] === undefined) { areaIdx[id] = areaNames.length; areaNames.push({ id, name }); } return areaIdx[id]; };
    for (let i = 0; i < NX; i++) { T[i] = new Array(NY).fill('forest'); AR[i] = new Array(NY).fill(0); }
    const rural = areaOf('rural', AREA_EXTRA.rural);
    const lf = (i, j) => Math.sin(i * 0.31 + j * 0.17) + Math.sin(i * 0.13 - j * 0.29 + 1.7) + Math.sin((i + j) * 0.09);
    const hood = areaOf('hood', AREA_EXTRA.hood), coast = areaOf('coast', AREA_EXTRA.coast);
    for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
      const n = lf(i, j), r = hs(i, j, 3); let t = n > 1.1 ? 'meadow' : n < -0.4 ? 'forest' : r < 0.45 ? 'forest' : r < 0.72 ? 'meadow' : 'farm'; AR[i][j] = rural;
      if (i <= 3) { t = r < 0.5 ? 'peak' : 'forest'; AR[i][j] = coast; }
      if (i >= 40 && j >= 14) { t = (r < 0.3 + (i - 40) * 0.05) ? 'peak' : 'forest'; AR[i][j] = hood; }
      T[i][j] = t;
    }
    for (let i = 36; i < NX; i++) for (let j = 38; j < NY; j++) if (Math.hypot(i - 44, j - 50) < 6) { T[i][j] = hs(i, j, 8) < 0.75 ? 'peak' : 'forest'; AR[i][j] = hood; }
    const fp = areaOf('forestpark', AREA_EXTRA.forestpark);
    for (let i = 8; i <= 17; i++) for (let j = 5; j <= 19; j++) { const r = hs(i, j, 5); T[i][j] = r < 0.7 ? 'forest' : 'meadow'; AR[i][j] = fp; }
    // rivers
    const col = areaOf('columbia', AREA_EXTRA.columbia), wil = areaOf('willamette', AREA_EXTRA.willamette), lake = areaOf('lake', AREA_EXTRA.lake);
    for (let i = 0; i < NX; i++) for (const j of [2, 3]) { T[i][j] = 'water'; AR[i][j] = col; }
    for (let j = 4; j < NY; j++) for (const i of [22, 23]) { T[i][j] = 'water'; AR[i][j] = wil; }
    for (const [i, j] of [[15, 40], [16, 40], [15, 41], [16, 41], [15, 42], [16, 42]]) { T[i][j] = 'water'; AR[i][j] = lake; }
    // towns
    const townIdx = TOWNS.map(t => areaOf(t[0], t[1]));
    for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
      if (T[i][j] === 'water') continue; let best = -1, bd = 1e9;
      TOWNS.forEach((t, k) => { const d = Math.pow((i - t[2]) / t[4], 2) + Math.pow((j - t[3]) / t[5], 2); if (d < 1 && d < bd) { bd = d; best = k; } });
      if (best < 0) continue; const t = TOWNS[best], core = bd < t[8] * t[8]; T[i][j] = pickMix(core ? t[6] : t[7], rng()); AR[i][j] = townIdx[best];
    }
    // suburban sprawl between towns
    for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
      if (T[i][j] === 'water' || AR[i][j] !== rural || !['forest', 'meadow', 'farm'].includes(T[i][j])) continue; let best = -1, bd = 1e9;
      TOWNS.forEach((t, k) => { if (t[7] === FARMS || t[0] === 'sandy') return; const d = Math.pow((i - t[2]) / t[4], 2) + Math.pow((j - t[3]) / t[5], 2); if (d < bd) { bd = d; best = k; } });
      if (best >= 0 && bd <= 3.2 && rng() < Math.min(0.85, (3.2 - bd) / 1.6)) { T[i][j] = pickMix(SUB, rng()); AR[i][j] = townIdx[best]; }
    }
    const special = {}; for (const [i, j, id, name, key] of SPECIALS) special[i + ',' + j] = { id, name, key };
    const road = {}, fwy = {}, bridge = {};
    const mark = (set, i, j, d, name) => { set[i + ',' + j + ',' + d] = name || 1; };
    const walk = (nodes, fn) => { for (let k = 0; k + 1 < nodes.length; k++) { let [a, b] = nodes[k]; const [c, d] = nodes[k + 1]; while (a !== c || b !== d) { if (a !== c) { const s = Math.sign(c - a); fn(Math.min(a, a + s), b, 0); a += s; } else { const s = Math.sign(d - b); fn(a, Math.min(b, b + s), 1); b += s; } } } };
    for (const [name, nodes] of FREEWAYS) walk(nodes, (i, j, d) => { mark(road, i, j, d, name); mark(fwy, i, j, d, name); });
    for (const [name, nodes] of ROADS) walk(nodes, (i, j, d) => mark(road, i, j, d, name));
    for (const [ax, L, a, b] of BRIDGE_LINES) for (let k = a; k < b; k++) { if (ax === 'h') { mark(road, k, L, 0, 'Bridge'); mark(bridge, k, L, 0); } else { mark(road, L, k, 1, 'Bridge'); mark(bridge, L, k, 1); } }
    const stations = SPECIALS.filter(s => s[2] === 'station').sort((a, b) => a[1] - b[1]).map(s => ({ i: s[0], j: s[1], name: s[3], key: s[4] }));
    const MAJOR = ['dtp', 'pearl', 'lloyd', 'hawthorne', 'beaverton', 'hillsboro', 'tigard', 'lakeoswego', 'oregoncity', 'gresham', 'troutdale', 'vancouver', 'pdxair', 'stjohns', 'wilsonville', 'sandy', 'happyvalley'];
    const labels = TOWNS.filter(t => MAJOR.includes(t[0])).map(t => ({ name: t[1], i: t[2], j: t[3] }));
    const mapLabels = [['COLUMBIA RIVER', 14, 3.2, '#bfe3ff'], ['WILLAMETTE', 22.6, 47, '#bfe3ff'], ['MT HOOD', 44, 54, '#fff'], ['COAST RANGE', 1.8, 36, '#d8ffd0'], ['FOREST PARK', 12, 15, '#d8ffd0']];
    return { NX, NY, T, AR, labels, areas: areaNames, special, road, fwy, bridge, stations, freeNames: FREEWAYS.map(f => f[0]), mapLabels };
  };
})();
