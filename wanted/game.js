/* WANTED - a top-down open-world action game set in Greater Neon Bay, a Seattle-style metro region (cartoon action, 12+: no blood, knocked-out characters see stars). The map comes from bay.js. */
(() => {
  'use strict';
  const cv = document.getElementById('game'), ctx = cv.getContext('2d'), W = 960, H = 640, TAU = Math.PI * 2;
  const SS = /hq/.test(location.hash) ? 2 : Math.min(2, Math.max(1, window.devicePixelRatio || 1)); if (SS > 1) { cv.width = W * SS; cv.height = H * SS; ctx.scale(SS, SS); } ctx.imageSmoothingQuality = 'high';
  const rnd = (a, b) => a + Math.random() * (b - a), rint = (a, b) => Math.floor(rnd(a, b + 1)), pick = a => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';
  function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function shade(hex, f) { const n = parseInt(hex.slice(1), 16); const r = clamp(Math.round((n >> 16) * f), 0, 255), g = clamp(Math.round(((n >> 8) & 255) * f), 0, 255), b = clamp(Math.round((n & 255) * f), 0, 255); return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1); }

  // ------------------------------------------------------------------ audio (tiny synth, no files)
  let AC = null, muted = false, eng = null;
  function ac() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } } return AC; }
  function blip(f, d, type, v, slide) {
    if (muted) return; const a = ac(); if (!a) return; const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
    o.type = type || 'square'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f * (slide || 1)), t + d);
    g.gain.setValueAtTime(v || 0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(a.destination); o.start(); o.stop(t + d);
  }
  function engine(on, sp) {
    const a = ac(); if (!a || muted) { if (eng) { eng.g.gain.value = 0; } return; }
    if (!eng) { const o = a.createOscillator(), g = a.createGain(); o.type = 'sawtooth'; g.gain.value = 0; o.connect(g); g.connect(a.destination); o.start(); eng = { o, g }; }
    eng.g.gain.value = on ? 0.018 : 0; eng.o.frequency.value = 55 + sp * 120;
  }

  // ------------------------------------------------------------------ the region: 60 x 78 blocks, roads on the grid lines (only where there is something to connect)
  const B = 320, R = 88, INS = 20, LANE = 22;
  let NX = 10, NY = 10, WORLD = 3200, WORLDY = 3200, HWY = false, DIST = null;   // the district you are in (each district is its own grid of blocks)
  // One huge seamless region (a Seattle-style metro area): a big downtown, lakes and a sound crossed by bridges, freeways, suburbs, small towns, farms, a national park and mountains. See bay.js.
  const HW = {};
  const BAY = window.BAYGEN();
  const DISTS = { bay: { name: 'Greater Neon Bay', NX: BAY.NX, NY: BAY.NY, bay: BAY, seed: 7, tags: 0.3, atms: 0.12, special: BAY.special } };
  const WORLDS = {}; let trans = null, rampCd = 0, clock = 0;
  function pickMix(mix, r) { let a = 0; for (const [t, p] of mix) { a += p; if (r < a) return t; } return mix[0][0]; }
  const BCOL = ['#d98c6b', '#7aa6c2', '#c9b26a', '#9a86c9', '#6bb59a', '#d26a7a', '#8fa0b5', '#e0a95a', '#b5c26a', '#c97ab0'];
  let cells = [], zones = [], jobs = [];
  let worldSeed = 7;
  function cellRect(i, j) { const x0 = i * B + (i > 0 && !HWY ? R / 2 : 0), x1 = (i + 1) * B - (i < NX - 1 && !HWY ? R / 2 : 0), y0 = j * B + (j > 0 ? R / 2 : 0), y1 = (j + 1) * B - (j < NY - 1 ? R / 2 : 0); return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; }
  const node = (i, j) => ({ x: i * B, y: j * B });
  const NOWALK = { water: 1, wild: 1, forest: 1, peak: 1, meadow: 1, farm: 1 }, walkable = t => !NOWALK[t];
  function buildWorld(id) {
    const cfg = DISTS[id]; NX = cfg.NX || cfg.N; NY = cfg.NY || cfg.N; HWY = !!cfg.hwy; WORLD = NX * B; WORLDY = NY * B;
    const SPECIAL = cfg.special || {}, WATER = new Set(cfg.water || []);
    const rng = mulberry(cfg.seed), rr = (a, b) => a + rng() * (b - a); cells = []; zones = []; jobs = [];
    for (let i = 0; i < NX; i++) { cells[i] = []; for (let j = 0; j < NY; j++) {
      const key = i + ',' + j, r = cellRect(i, j), c = { i, j, x: r.x, y: r.y, w: r.w, h: r.h, solids: [], deco: [], type: 'bld', special: null };
      const roll = rng(), bt = cfg.bay ? cfg.bay.T[i][j] : null, sp = SPECIAL[key]; c.area = cfg.bay ? cfg.bay.AR[i][j] : 0;
      if (WATER.has(key) || bt === 'water') c.type = 'water'; else if (sp) { c.special = sp.id || sp; c.spName = sp.name; c.spKey = sp.key; c.type = c.special === 'bank' ? 'arena' : c.special === 'mall' ? 'plaza' : c.special === 'dock' ? 'dock' : 'bld'; }
      else c.type = HWY ? 'wild' : bt || pickMix(cfg.mix, roll);
      const ix = c.x + INS, iy = c.y + INS, iw = c.w - INS * 2, ih = c.h - INS * 2, cx = c.x + c.w / 2, cy = c.y + c.h / 2;
      const addB = (x, y, w, h, col, lv, extra) => { const s = Object.assign({ x, y, w, h, kind: 'bld', col, lv, sd: rng() }, extra || {}); c.solids.push(s); return s; };
      if (c.type === 'water') c.solids.push({ x: c.x, y: c.y, w: c.w, h: c.h, kind: 'water' });
      else if (c.type === 'bld') {
        if (c.special) { addB(ix, iy, iw, ih, { police: '#4a6fa5', hospital: '#e8eef2', gun: '#d9863a', safe: '#8a5fb5', garage: '#3fa58a', station: '#4a8fa8', fence: '#8a7a5a', manor: '#e0d2b4', chop: '#b5583a', tower: '#35456b', jacob: '#d8c6a4', ranger: '#7a5a32' }[c.special], c.special === 'tower' ? 7 : 2, { big: true, sign: c.special }); }
        else { const lay = Math.floor(rng() * 4), g = 10, col = () => BCOL[Math.floor(rng() * BCOL.length)];
          if (lay === 0) addB(ix, iy, iw, ih, col(), 1 + Math.floor(rng() * 3));
          else if (lay === 1) { const w1 = Math.floor(iw * rr(0.4, 0.6)); addB(ix, iy, w1 - g / 2, ih, col(), 1 + Math.floor(rng() * 3)); addB(ix + w1 + g / 2, iy, iw - w1 - g / 2, ih, col(), 1 + Math.floor(rng() * 3)); }
          else if (lay === 2) { const h1 = Math.floor(ih * rr(0.4, 0.6)); addB(ix, iy, iw, h1 - g / 2, col(), 1 + Math.floor(rng() * 3)); addB(ix, iy + h1 + g / 2, iw, ih - h1 - g / 2, col(), 1 + Math.floor(rng() * 3)); }
          else { const hw = (iw - g) / 2, hh = (ih - g) / 2; for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) addB(ix + ox * (hw + g), iy + oy * (hh + g), hw, hh, col(), 1 + Math.floor(rng() * 3)); } }
      } else if (c.type === 'house') {
        const hw = iw / 2 - 14, hh = ih / 2 - 40;
        for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { if (rng() < 0.12) continue; const x = ix + ox * (iw / 2) + 8, y = iy + oy * (ih / 2) + 8; addB(x, y, hw, hh, BCOL[Math.floor(rng() * BCOL.length)], 1, { house: true }); jobs.push({ type: 'burgle', x: x + hw / 2, y: y + hh + 14, until: 0, rich: false }); }
        for (let k = 0; k < 5; k++) { const tx = ix + 12 + rng() * (iw - 24), ty = iy + 12 + rng() * (ih - 24); c.solids.push({ x: tx - 8, y: ty - 8, w: 16, h: 16, kind: 'tree', r: 14 + rng() * 8 }); }
      } else if (c.type === 'estate') {
        const mh = Math.floor(ih * 0.42); addB(ix + 10, iy + 8, iw - 20, mh, '#e8dcc4', 3, { house: true }); jobs.push({ type: 'burgle', x: ix + iw / 2, y: iy + 8 + mh + 14, until: 0, rich: true });
        c.solids.push({ x: cx - 40, y: iy + ih * 0.64, w: 80, h: 50, kind: 'pond' });
        for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) c.solids.push({ x: ix + 6 + ox * (iw - 36), y: iy + ih * 0.5 + oy * (ih * 0.36), w: 24, h: 24, kind: 'planter' });
        for (let k = 0; k < 4; k++) { const tx = ix + 14 + rng() * (iw - 28), ty = iy + 14 + rng() * (ih - 28); c.solids.push({ x: tx - 8, y: ty - 8, w: 16, h: 16, kind: 'tree', r: 14 + rng() * 8 }); }
      } else if (c.type === 'ware') {
        const wc = ['#8a8f98', '#a3814a', '#7a8a9a', '#b0a090'], two = rng() < 0.4;
        if (!two) addB(ix, iy, iw, Math.floor(ih * 0.7), wc[Math.floor(rng() * 4)], 2, {}); else { addB(ix, iy, Math.floor(iw * 0.48), Math.floor(ih * 0.75), wc[Math.floor(rng() * 4)], 2, {}); addB(ix + Math.floor(iw * 0.52), iy, Math.floor(iw * 0.48), Math.floor(ih * 0.75), wc[Math.floor(rng() * 4)], 2, {}); }
        for (let k = 0; k < 4; k++) { const w = 24 + Math.floor(rng() * 12); c.solids.push({ x: ix + 10 + rng() * (iw - 50), y: iy + ih * 0.8 + rng() * (ih * 0.1), w, h: w, kind: 'crate' }); }
      } else if (c.type === 'farm') {
        addB(ix + 8 + rng() * 60, iy + 8 + rng() * 60, 76, 54, '#b5453a', 2, {});
        for (let k = 0; k < 4; k++) { const w = 22 + Math.floor(rng() * 10); c.solids.push({ x: ix + 10 + rng() * (iw - 50), y: iy + ih * 0.6 + rng() * (ih * 0.3), w, h: w, kind: 'crate' }); }
      } else if (c.type === 'meadow') {
        for (let k = 0; k < 3; k++) { const tx = ix + 20 + rng() * (iw - 40), ty = iy + 20 + rng() * (ih - 40); c.solids.push({ x: tx - 8, y: ty - 8, w: 16, h: 16, kind: 'tree', r: 14 + rng() * 10 }); }
      } else if (c.type === 'peak') {
        for (let k = 0; k < 9; k++) { const tx = ix + 10 + rng() * (iw - 20), ty = iy + 10 + rng() * (ih - 20); c.solids.push({ x: tx - 8, y: ty - 8, w: 16, h: 16, kind: 'tree', r: 13 + rng() * 10 }); }
      } else if (c.type === 'forest') {
        for (let k = 0; k < 14; k++) { const tx = ix + 10 + rng() * (iw - 20), ty = iy + 10 + rng() * (ih - 20); c.solids.push({ x: tx - 8, y: ty - 8, w: 16, h: 16, kind: 'tree', r: 16 + rng() * 14 }); }
      } else if (c.type === 'wild') {
        const n = (cfg.scenic ? 8 : 3) + Math.floor(rng() * 4); for (let k = 0; k < n; k++) { const tx = c.x + 24 + rng() * (c.w - 48), ty = c.y + 24 + rng() * (c.h - 48); c.solids.push({ x: tx - 8, y: ty - 8, w: 16, h: 16, kind: 'tree', r: 16 + rng() * 12 }); }
      } else if (c.type === 'park') {
        const n = 7 + Math.floor(rng() * 4); for (let k = 0; k < n; k++) { const tx = ix + 14 + rng() * (iw - 28), ty = iy + 14 + rng() * (ih - 28); if (Math.abs(tx - cx) < 22 || Math.abs(ty - cy) < 22) continue; c.solids.push({ x: tx - 8, y: ty - 8, w: 16, h: 16, kind: 'tree', r: 22 + rng() * 10 }); }
        if (rng() < 0.5) c.solids.push({ x: cx - 40, y: cy - 30, w: 80, h: 60, kind: 'pond' });
      } else if (c.type === 'plaza') {
        c.solids.push({ x: cx - 28, y: cy - 28, w: 56, h: 56, kind: 'fountain' });
        for (const [ox, oy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) c.solids.push({ x: cx + ox * 90 - 12, y: cy + oy * 90 - 12, w: 24, h: 24, kind: 'planter' });
        if (c.special === 'mall') { c.solids.push({ x: ix, y: iy, w: iw, h: 54, kind: 'bld', col: '#e0a1d4', lv: 3, big: true, sign: 'mall', sd: 0.3 }); c.solids.push({ x: cx - 70, y: cy + 50, w: 30, h: 20, kind: 'crate' }, { x: cx + 40, y: cy + 50, w: 30, h: 20, kind: 'crate' }); }
      } else if (c.type === 'lot') {
        for (let k = 0; k < 5; k++) { const pc = BCOL[Math.floor(rng() * BCOL.length)], px = ix + 16 + k * 36; if (rng() < 0.7) c.solids.push({ x: px, y: iy + 10, w: 24, h: 46, kind: 'pcar', col: pc }); if (rng() < 0.6) c.solids.push({ x: px, y: iy + ih - 56, w: 24, h: 46, kind: 'pcar', col: BCOL[Math.floor(rng() * BCOL.length)] }); }
      } else if (c.type === 'dock') {
        for (let k = 0; k < 9; k++) { const w = 26 + Math.floor(rng() * 14); c.solids.push({ x: ix + 20 + rng() * (iw - 70), y: iy + 20 + rng() * (ih - 70), w, h: w, kind: 'crate' }); }
      } else if (c.type === 'arena') {
        c.solids.push({ x: ix, y: iy, w: iw, h: 70, kind: 'bld', col: '#d9d2c0', lv: 3, big: true, sign: 'bank', sd: 0.5 });
        for (const [ox, oy] of [[-1, 0], [1, 0], [-1, 1], [1, 1], [0, 0.5]]) c.solids.push({ x: cx + ox * 70 - 15, y: cy + 20 + oy * 55 - 15, w: 30, h: 30, kind: 'crate' });
      }
      // overlapping crates / trees (placed at random) get culled so nothing is drawn on top of a building
      c.solids = c.solids.filter((s, k) => k === 0 || s.kind === 'bld' || s.kind === 'water' || !c.solids.some((o, m) => m < k && (o.kind === 'bld' || o.kind === 'pond' || o.kind === 'fountain') && s.x < o.x + o.w + 6 && s.x + s.w > o.x - 6 && s.y < o.y + o.h + 6 && s.y + s.h > o.y - 6));
      if (!HWY && (c.type === 'bld' || c.type === 'ware') && !c.special) for (const s of c.solids) if (s.kind === 'bld' && Math.abs(s.y + s.h - (iy + ih)) < 1.5) { const q = rng(); if (q < (cfg.atms || 0)) jobs.push({ type: 'atm', x: s.x + Math.min(24, s.w / 3), y: s.y + s.h + 13, until: 0 }); else if (q < (cfg.atms || 0) + (cfg.tags || 0)) jobs.push({ type: 'tag', x: s.x + s.w * (0.3 + rng() * 0.4), y: s.y + s.h + 13, until: 0, col: Math.floor(rng() * 5) }); }
      if (HWY && cfg.exits) for (const ex of cfg.exits) c.solids = c.solids.filter(q => (q.x + q.w < ex.x - 80 - (q.r || 0) || q.x > ex.x + 80 + (q.r || 0) || q.y + q.h < B + R / 2) && !(q.y < B && q.x + q.w > ex.x - 400 && q.x < ex.x - 80));
      cells[i][j] = c;
      if (c.special) { const zx = c.x + c.w / 2, zy = c.y - 28; zones.push({ id: c.special, key: c.spKey, x: zx, y: zy, r: c.special === 'chop' ? 54 : 42, name: c.spName || { police: 'Police HQ', hospital: 'Neon General', gun: 'BANG & CO', safe: 'Safehouse', garage: 'Fresh Coat Garage', bank: 'Neon Bank', mall: 'Neon Mall', dock: 'The Docks', station: 'Metro Station', fence: "Rusty's Pawn", chop: 'Chop Shop', manor: 'Hillcrest Manor', tower: 'Skyline Tower', jacob: "Jacob's Mansion", ranger: 'Ranger Station' }[c.special], col: { police: '#5a8ae0', hospital: '#ffffff', gun: '#ff9a3a', safe: '#b98aff', garage: '#4fe0b0', bank: '#e6d9a0', mall: '#ff9ad9', dock: '#9ac0ff', station: '#6fd0ff', fence: '#c9a46a', chop: '#ff7a4a', manor: '#f0e0b0', tower: '#ff8a8a', jacob: '#ffd0a0', ranger: '#9be09b' }[c.special] }); }
    } }
    for (const rp of cfg.ramps || []) { const h = HW[rp.hw], other = id === h.a ? h.b : h.a; zones.push({ id: 'ramp', hw: rp.hw, exit: !!rp.exit, x: rp.x, y: rp.y, dx: rp.dx, dy: rp.dy, r: 66, name: rp.name || ((rp.hw === 'hw5' ? 'Road to ' : 'Highway to ') + DISTS[other].name), col: '#ffd23f' }); }
    const road = new Uint8Array((NX + 1) * (NY + 1)), roadable = t => t !== 'water' && t !== 'forest' && t !== 'peak' && t !== 'meadow', wetSolids = [];
    if (cfg.bay) {
      const BR = cfg.bay.road, FW = cfg.bay.fwy, BG = cfg.bay.bridge;
      for (let i = 1; i < NX; i++) for (let j = 1; j < NY; j++) for (let d = 0; d < 2; d++) {
        if (d === 0 ? i > NX - 2 : j > NY - 2) continue;
        const A = d === 0 ? cells[i][j - 1] : cells[i - 1][j], Bc = cells[i][j], k = i + ',' + j + ',' + d, expl = !!BR[k], wet = A.type === 'water' && Bc.type === 'water';
        if (expl || roadable(A.type) || roadable(Bc.type)) { road[i * (NY + 1) + j] |= d === 0 ? 1 : 2; if (FW[k]) road[i * (NY + 1) + j] |= d === 0 ? 4 : 8; if (wet && BG[k]) road[i * (NY + 1) + j] |= d === 0 ? 16 : 32; }
        else if (wet) Bc.solids.push(d === 0 ? { x: i * B + R / 2, y: j * B - R / 2, w: B - R, h: R, kind: 'water' } : { x: i * B - R / 2, y: j * B + R / 2, w: R, h: B - R, kind: 'water' });
      }
      for (let i = 1; i < NX; i++) for (let j = 1; j < NY; j++) { if (cells[i - 1][j - 1].type === 'water' && cells[i][j - 1].type === 'water' && cells[i - 1][j].type === 'water' && cells[i][j].type === 'water') {
        const r = (a, b) => road[a * (NY + 1) + b]; if (!((r(i, j) & 3) || (i > 1 && (r(i - 1, j) & 1)) || (j > 1 && (r(i, j - 1) & 2)))) cells[i][j].solids.push({ x: i * B - R / 2, y: j * B - R / 2, w: R, h: R, kind: 'water' }); } }
    } else for (let i = 1; i < NX; i++) for (let j = 1; j < NY; j++) road[i * (NY + 1) + j] = 3;
    jobs = jobs.filter(j => !pointSolid(j.x, j.y) && !pointSolid(j.x, j.y - 5));
    return { id, name: cfg.name, NX, NY, hwy: HWY, cells, zones, jobs, road, bay: cfg.bay || null };
  }
  function useDistrict(id) { DIST = WORLDS[id]; NX = DIST.NX; NY = DIST.NY; HWY = DIST.hwy; WORLD = NX * B; WORLDY = NY * B; cells = DIST.cells; zones = DIST.zones; jobs = DIST.jobs; }
  // a zone by its unique key (Skyline Tower, Neon Bank...) or, failing that, the nearest zone of that kind
  const zoneBy = (id, x, y) => { const k = zones.find(z => z.key === id); if (k) return k; let b = null, bd = 1e12; const px = x === undefined ? P.x : x, py = y === undefined ? P.y : y; for (const z of zones) if (z.id === id) { const d = (z.x - px) * (z.x - px) + (z.y - py) * (z.y - py); if (d < bd) { bd = d; b = z; } } return b; };
  const rdBits = (i, j) => (i < 0 || j < 0 || i > NX || j > NY) ? 0 : DIST.road[i * (NY + 1) + j];
  // is the road from node (i,j) one block in direction d there (and not under water)?
  function edgeOpen(i, j, d) { const ni = i + DV[d].x, nj = j + DV[d].y; if (ni < 1 || ni > NX - 1 || nj < 1 || nj > NY - 1) return false; return d === 0 ? (rdBits(i, j) & 1) > 0 : d === 1 ? (rdBits(i, j) & 2) > 0 : d === 2 ? (rdBits(i - 1, j) & 1) > 0 : (rdBits(i, j - 1) & 2) > 0; }
  function edgeFwy(i, j, d) { return d === 0 ? (rdBits(i, j) & 4) > 0 : d === 1 ? (rdBits(i, j) & 8) > 0 : d === 2 ? (rdBits(i - 1, j) & 4) > 0 : (rdBits(i, j - 1) & 8) > 0; }
  const nearCell = (dx, dy) => ({ i: clamp(Math.floor((P.x + dx) / B), 0, NX - 1), j: clamp(Math.floor((P.y + dy) / B), 0, NY - 1) });
  const nodeNear = (R2) => nearNode(P.x + rnd(-R2, R2), P.y + rnd(-R2, R2));
  const areaAt = (x, y) => { const i = clamp(Math.floor(x / B), 0, NX - 1), j = clamp(Math.floor(y / B), 0, NY - 1), c = cells[i][j]; return DIST.bay ? DIST.bay.areas[c.area] : { id: 'bay', name: DIST.name }; };
  // collision: circle against the solid rectangles of nearby blocks
  let INT = null;   // the building you are inside (null = out in the city)
  function solidsNear(x, y) { if (INT) return INT.solids; const ci = clamp(Math.floor(x / B), 0, NX - 1), cj = clamp(Math.floor(y / B), 0, NY - 1), out = []; for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) { const c = cells[i] && cells[i][j]; if (c) for (const s of c.solids) out.push(s); } return out; }
  function pushOut(x, y, r) {
    let hit = false, nx = 0, ny = 0;
    for (const s of solidsNear(x, y)) {
      const px = clamp(x, s.x, s.x + s.w), py = clamp(y, s.y, s.y + s.h); let dx = x - px, dy = y - py; const d2 = dx * dx + dy * dy;
      if (d2 >= r * r) continue; hit = true;
      if (d2 < 1e-6) { const l = x - s.x, rt = s.x + s.w - x, t = y - s.y, bt = s.y + s.h - y, m = Math.min(l, rt, t, bt); if (m === l) { x = s.x - r; nx -= 1; } else if (m === rt) { x = s.x + s.w + r; nx += 1; } else if (m === t) { y = s.y - r; ny -= 1; } else { y = s.y + s.h + r; ny += 1; } }
      else { const d = Math.sqrt(d2); x = px + dx / d * r; y = py + dy / d * r; nx += dx / d; ny += dy / d; }
    }
    const bw = INT ? INT.def.w : WORLD, bh = INT ? INT.def.h : WORLDY;
    if (x < r) { x = r; hit = true; nx += 1; } if (y < r) { y = r; hit = true; ny += 1; } if (x > bw - r) { x = bw - r; hit = true; nx -= 1; } if (y > bh - r) { y = bh - r; hit = true; ny -= 1; }
    return { x, y, hit, nx, ny };
  }
  function pointSolid(x, y) { for (const s of solidsNear(x, y)) if (x > s.x && x < s.x + s.w && y > s.y && y < s.y + s.h) return s; return null; }
  function los(a, b) { const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(d / 14); for (let k = 1; k < n; k++) { const t = k / n, s = pointSolid(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t); if (s && s.kind !== 'tree' && s.kind !== 'pond' && s.kind !== 'water') return false; } return true; }

  // ------------------------------------------------------------------ state
  let world3d = false; const TILT = 0.6;   // camera tilt: the world is squashed vertically for a Don't Starve style three-quarter view
  const S = { MENU: 0, PLAY: 1, SHOP: 2, PAUSE: 3, BANK: 4, TRAIN: 5, TALK: 6 };
  let state = S.MENU, time = 0, dayT = 0.3, shake = 0, buttons = [];
  let cars = [], peds = [], foes = [], bullets = [], items = [], parts = [], floats = [];
  let heat = 0, lostT = 0, sirenT = 0, copCd = 0, flow = null, flowT = 0, banner = null, busted = 0, paused = false, msgs = [], garageT = 0, shopMsg = '';
  const cam = { x: 0, y: 0, z: 1 };
  const WEAPONS = [
    { n: 'Fists', dmg: 12, rate: 0.38, melee: true, col: '#f1c9a0', price: 0, pack: 0, max: 0 },
    { n: 'Pistol', dmg: 16, rate: 0.28, spd: 780, spr: 0.035, pel: 1, range: 560, col: '#ffe08a', price: 250, pack: 24, packPrice: 25, max: 144 },
    { n: 'SMG', dmg: 9, rate: 0.075, spd: 820, spr: 0.12, pel: 1, range: 520, col: '#9ad0ff', price: 350, pack: 60, packPrice: 40, max: 300 },
    { n: 'Shotgun', dmg: 9, rate: 0.75, spd: 700, spr: 0.3, pel: 6, range: 300, col: '#ff9a6b', price: 600, pack: 16, packPrice: 50, max: 64 },
    { n: 'Rifle', dmg: 34, rate: 0.4, spd: 1150, spr: 0.012, pel: 1, range: 900, col: '#b4f08a', price: 1000, pack: 30, packPrice: 60, max: 120 }
  ];
  const P = { x: 0, y: 0, a: 0, hp: 100, max: 100, flags: {}, haul: 0, armor: 0, cash: 0, w: 0, wp: [], veh: null, cd: 0, r: 10, flash: 0, sprint: 0, ko: 0, vx: 0, vy: 0, anim: 0, kills: 0 };
  function freshPlayer() { P.hp = 100; P.armor = 0; P.cash = 200; P.w = 0; P.veh = null; P.wp = [{ own: true, ammo: 0 }, { own: false, ammo: 0 }, { own: false, ammo: 0 }, { own: false, ammo: 0 }, { own: false, ammo: 0 }]; P.bag = new Array(9).fill(null); P.bank = 0; P.outfit = 0; heat = 0; lostT = 0; P.flags = {}; P.haul = 0; syncRevenge(); applyFlags(); }
  // 9-slot backpack: guns, medkits and armor vests each take a slot (medkits and vests stack up to 5). Fists are always available.
  const bagFree = () => P.bag.findIndex(s => !s);
  function addGunToBag(w) { const i = bagFree(); if (i < 0) return false; P.bag[i] = { t: 'gun', w }; P.wp[w].own = true; return true; }
  function addStack(t) { let i = P.bag.findIndex(s => s && s.t === t && s.n < 5); if (i < 0) { i = bagFree(); if (i < 0) return false; P.bag[i] = { t, n: 0 }; } P.bag[i].n++; return true; }
  function useSlot(i) {
    const s = P.bag[i]; if (!s) return;
    if (s.t === 'gun') { P.w = s.w; blip(700, 0.04, 'triangle', 0.03, 1.2); return; }
    if (s.t === 'loot') { say('Stolen loot. Sell it at Rusty\'s Pawn in Port Rusty.', '#ffd23f'); return; }
    if (s.t === 'med') { if (P.hp >= P.max) { say('You are already healthy.'); return; } P.hp = Math.min(P.max, P.hp + 45); floater(P.x, P.y - 16, '+45 HP', '#ff8aa0'); blip(700, 0.15, 'sine', 0.05, 1.5); }
    else { if (P.armor >= 100) { say('Armor is already full.'); return; } P.armor = Math.min(100, P.armor + 50); floater(P.x, P.y - 16, '+50 ARMOR', '#9ad0ff'); blip(600, 0.15, 'sine', 0.05, 1.5); }
    if (--s.n <= 0) P.bag[i] = null;
  }
  function cycleWeapon(dir) { const list = [0].concat(P.bag.filter(s => s && s.t === 'gun').map(s => s.w)); let k = list.indexOf(P.w); if (k < 0) k = 0; P.w = list[(k + dir + list.length) % list.length]; blip(700, 0.04, 'triangle', 0.03, 1.2); }
  function punch() {
    if (P.cd > 0) return; P.cd = 0.38; P.punchT = 0.16; blip(170, 0.07, 'triangle', 0.05, 0.6); const px = P.x + Math.cos(P.a) * 24, py = P.y + Math.sin(P.a) * 24;
    if (!INT) for (const f of foes) if (!f.down && Math.hypot(f.x - px, f.y - py) < 20 + f.r) { f.hp -= 12; f.vx = Math.cos(P.a) * 90; f.vy = Math.sin(P.a) * 90; f.x += Math.cos(P.a) * 5; f.y += Math.sin(P.a) * 5; floater(f.x, f.y - 14, '12', '#ffe08a'); puff(px, py, '#fff', 4, 90, 0.25); blip(120, 0.08, 'sawtooth', 0.05, 0.6); if (f.fac === 'cop') addHeat(6); }
    if (!INT) for (const p of peds) if (!p.ko && Math.hypot(p.x - px, p.y - py) < 24) { p.hp -= 12; scarePeds(p.x, p.y, 200); puff(px, py, '#fff', 4, 90, 0.25); if (p.hp <= 0) knockPed(p, P.a, 150, true); }
  }
  const DV = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];
  const laneOff = d => ({ x: -DV[d].y * LANE, y: DV[d].x * LANE });   // right-hand traffic
  const stars = () => heat < 12 ? 0 : Math.min(5, 1 + Math.floor((heat - 12) / 22));   // 1 star at 12 heat, then every 22
  function addHeat(n, force) { const was = stars(); if (!force && !copNear(450)) n *= 0.35;   // crimes nobody official sees barely count
    heat = clamp(heat + n, 0, 100); if (n > 0) lostT = 0; if (stars() > was) { blip(900, 0.15, 'square', 0.05, 0.6); say('WANTED LEVEL ' + '★'.repeat(stars())); } }
  function say(t, c) { msgs.unshift({ t, c: c || '#fff', life: 3.2 }); if (msgs.length > 4) msgs.pop(); }
  function puff(x, y, col, n, sp, life) { for (let k = 0; k < n; k++) { const a = rnd(0, TAU), v = rnd(sp * 0.3, sp); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.25, life || 0.5), max: life || 0.5, col, r: rnd(2, 4) }); } }
  function floater(x, y, t, c) { floats.push({ x, y, t, c: c || '#fff', life: 1.2 }); }

  // ------------------------------------------------------------------ vehicles
  const MODELS = {
    sedan: { len: 46, wid: 24, top: 200, acc: 150, hp: 100, cols: ['#d9534f', '#4a90d9', '#e8e8e8', '#5cb85c', '#8a8d99', '#f0ad4e'] },
    hatch: { len: 40, wid: 22, top: 215, acc: 170, hp: 80, cols: ['#ff7ab8', '#7ad7ff', '#ffd23f', '#b48aff', '#7affb0'] },
    van: { len: 56, wid: 26, top: 165, acc: 110, hp: 150, cols: ['#f2f2f2', '#6b7a99', '#c9a96a'] },
    taxi: { len: 46, wid: 24, top: 205, acc: 150, hp: 100, cols: ['#ffcc00'] },
    sports: { len: 46, wid: 23, top: 330, acc: 270, hp: 110, cols: ['#ffcc00', '#e8402a', '#2a9df4'] },
    cop: { len: 46, wid: 24, top: 300, acc: 250, hp: 130, cols: ['#f4f6fa'] },
    swat: { len: 58, wid: 29, top: 260, acc: 210, hp: 280, cols: ['#2d3340'] }
  };
  function mkCar(x, y, a, model, kind, col) {
    const m = MODELS[model]; return { x, y, a, v: 0, hp: m.hp, max: m.hp, m: model, col: col || pick(m.cols), len: m.len, wid: m.wid, kind, dir: 0, ti: 0, tj: 0, wps: [], pend: null, stuck: 0, smoke: 0, dead: 0, cops: 0, sy: 0, honk: 0, flash: 0, driver: kind !== 'parked', target: false, hitT: 0 };
  }
  function carCircles(c) { const o = c.len * 0.26, r = c.wid * 0.58; return [{ x: c.x + Math.cos(c.a) * o, y: c.y + Math.sin(c.a) * o, r }, { x: c.x - Math.cos(c.a) * o, y: c.y - Math.sin(c.a) * o, r }]; }
  function stepCar(c, thr, str, brake, dt) {
    const m = MODELS[c.m], top = m.top * (c.boost || 1); if (c.dead) { thr = 0; str = 0; }
    if (thr > 0) c.v += m.acc * thr * dt * (c.v < 0 ? 2.6 : 1) * (1 - Math.max(0, c.v) / (top * 1.05));
    else if (thr < 0) c.v += (c.v > 8 ? -m.acc * 2.4 : -m.acc * 0.55) * -thr * dt * (c.v < -top * 0.35 ? 0 : 1);
    else c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), 70 * dt);
    if (brake) c.v *= Math.pow(0.03, dt);
    c.v = clamp(c.v, -top * 0.4, top * 1.02);
    const turn = str * 2.5 * clamp(Math.abs(c.v) / 110, 0, 1) * (c.v < 0 ? -1 : 1) * (1 - Math.abs(c.v) / (top * 2.2)) * (brake ? 1.45 : 1);
    c.a += turn * dt; c.sy = turn; c.braking = !!brake || (thr < 0 && c.v > 8);
    c.x += Math.cos(c.a) * c.v * dt; c.y += Math.sin(c.a) * c.v * dt;
    // buildings
    for (const k of carCircles(c)) { const r = pushOut(k.x, k.y, k.r); if (r.hit) { c.x += r.x - k.x; c.y += r.y - k.y; const imp = Math.abs(c.v); if (imp > 70 && c.hitT <= 0) { hurtCar(c, imp * 0.1); c.hitT = 0.25; shake = Math.max(shake, Math.min(8, imp / 40)); blip(110, 0.12, 'sawtooth', 0.05, 0.5); puff(k.x, k.y, '#ddd', 4, 80, 0.4); } c.v *= 0.55; if (c === P.veh) c.v *= 0.9; } }
    c.hitT -= dt; c.honk -= dt;
  }
  function hurtCar(c, d) { if (c.dead) return; c.hp -= d; if (c.hp <= 0) { c.hp = 0; c.dead = 40; c.v *= 0.3; puff(c.x, c.y, '#555', 14, 90, 0.9); if (c === P.veh) { say('The car broke down!', '#ffb'); exitCar(true); } } }
  function collideCars() {
    const all = cars; for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) {
      const A = all[a], Bc = all[b]; if (Math.abs(A.x - Bc.x) > 70 || Math.abs(A.y - Bc.y) > 70) continue;
      if (A.kind === 'parked' && Bc.kind === 'parked') continue;
      for (const p of carCircles(A)) for (const q of carCircles(Bc)) { const d = Math.hypot(p.x - q.x, p.y - q.y), mr = p.r + q.r; if (d < mr && d > 0.01) {
        const nx = (p.x - q.x) / d, ny = (p.y - q.y) / d, ov = (mr - d) / 2, rel = Math.abs(A.v) + Math.abs(Bc.v);
        A.x += nx * ov; A.y += ny * ov; Bc.x -= nx * ov; Bc.y -= ny * ov;
        if (rel > 90 && A.hitT <= 0) { const dm = rel * 0.07; hurtCar(A, dm); hurtCar(Bc, dm); A.hitT = Bc.hitT = 0.3; blip(95, 0.1, 'sawtooth', 0.05, 0.5); puff((p.x + q.x) / 2, (p.y + q.y) / 2, '#fff', 3, 90, 0.3); if (A === P.veh || Bc === P.veh) { shake = Math.max(shake, 6); const o = A === P.veh ? Bc : A; if (o.kind === 'cop') addHeat(8); else if (o.kind === 'traffic') { o.honk = 1; if (copNear(400)) addHeat(6); } } }
        const t = A.v; A.v = A.v * 0.6 + Bc.v * 0.15; Bc.v = Bc.v * 0.6 + t * 0.15;
      } }
    }
  }
  function copNear(d) { for (const c of cars) if (c.kind === 'cop' && !c.dead && Math.hypot(c.x - P.x, c.y - P.y) < d) return true; for (const f of foes) if (f.fac === 'cop' && !f.ko && Math.hypot(f.x - P.x, f.y - P.y) < d) return true; return false; }
  // traffic AI: drives on the right-hand lane of the road grid, planning a path through each intersection
  function planTurn(c) {
    const T = node(c.ti, c.tj), opts = []; for (let d = 0; d < 4; d++) { if (d === (c.dir + 2) % 4) continue; const ni = c.ti + DV[d].x, nj = c.tj + DV[d].y; if (edgeOpen(c.ti, c.tj, d)) opts.push(d); }
    if (!opts.length) { c.dead = 1; c.vanish = true; return; }
    const dout = (c.kind === 'cop' ? pick(opts) : (opts.includes(c.dir) && Math.random() < 0.55 ? c.dir : pick(opts))), lo = laneOff(dout), li = laneOff(c.dir);
    const E = { x: T.x + DV[dout].x * 58 + lo.x, y: T.y + DV[dout].y * 58 + lo.y };
    let M; if (dout === c.dir) M = { x: T.x + li.x, y: T.y + li.y }; else if (DV[c.dir].x !== 0) M = { x: T.x + lo.x, y: T.y + li.y }; else M = { x: T.x + li.x, y: T.y + lo.y };
    c.wps = [M, E]; c.pend = { dir: dout, ti: c.ti + DV[dout].x, tj: c.tj + DV[dout].y };
  }
  function aheadBlocked(c, d) {
    const px = c.x + Math.cos(c.a) * (c.len * 0.5 + d), py = c.y + Math.sin(c.a) * (c.len * 0.5 + d);
    for (const o of cars) if (o !== c && !o.dead || (o !== c && o.dead && o.kind !== 'cop')) { if (o === c) continue; if (Math.abs(o.x - px) < 38 && Math.abs(o.y - py) < 38 && Math.hypot(o.x - px, o.y - py) < 34) return true; }
    if (!P.veh && Math.hypot(P.x - px, P.y - py) < 26) return true;
    for (const p of peds) if (!p.ko && Math.hypot(p.x - px, p.y - py) < 24) return true;
    return false;
  }
  const onFwy = c => { const pi = c.ti - DV[c.dir].x, pj = c.tj - DV[c.dir].y; return edgeFwy(pi, pj, c.dir); };
  function trafficAI(c, dt) {
    let tx, ty, spd = 130 * (c.spdMul || 1) * (onFwy(c) ? 1.6 : 1);
    if (c.wps.length) { const w = c.wps[0]; tx = w.x; ty = w.y; spd = 85 * (c.spdMul || 1); if (Math.hypot(c.x - w.x, c.y - w.y) < 20) { c.wps.shift(); if (!c.wps.length && c.pend) { c.dir = c.pend.dir; c.ti = c.pend.ti; c.tj = c.pend.tj; c.pend = null; } } }
    else { const T = node(c.ti, c.tj), lo = laneOff(c.dir); tx = T.x - DV[c.dir].x * 58 + lo.x; ty = T.y - DV[c.dir].y * 58 + lo.y; if (Math.hypot(c.x - tx, c.y - ty) < 36 || (c.x - tx) * DV[c.dir].x + (c.y - ty) * DV[c.dir].y > 0) planTurn(c); if (c.wps.length) { tx = c.wps[0].x; ty = c.wps[0].y; } }
    const blocked = aheadBlocked(c, 14 + Math.abs(c.v) * 0.28); if (blocked) c.blockT = (c.blockT || 0) + dt; else c.blockT = 0;
    const want = Math.atan2(ty - c.y, tx - c.x), str = clamp(angDiff(want, c.a) * 2.4, -1, 1);
    stepCar(c, blocked ? -0.5 : (c.v < spd ? 0.7 : -0.2), str, blocked && c.v > 20, dt);
    if (Math.abs(c.v) < 6) c.stuck += dt; else c.stuck = 0; if ((c.stuck > 14 || c.blockT > 18) && !c.target) c.vanish = true;
  }
  function nearNode(x, y) { return { i: clamp(Math.round(x / B), 1, NX - 1), j: clamp(Math.round(y / B), 1, NY - 1) }; }
  function computeFlow() {
    let g = nearNode(P.x, P.y); for (let r = 1; r <= 4 && !(edgeOpen(g.i, g.j, 0) || edgeOpen(g.i, g.j, 1) || edgeOpen(g.i, g.j, 2) || edgeOpen(g.i, g.j, 3)); r++) { let f = null; for (let a = -r; a <= r && !f; a++) for (let b = -r; b <= r && !f; b++) { const ni = g.i + a, nj = g.j + b; if (ni >= 1 && ni <= NX - 1 && nj >= 1 && nj <= NY - 1 && [0, 1, 2, 3].some(d => edgeOpen(ni, nj, d))) f = { i: ni, j: nj }; } if (f) g = f; }
    flow = []; for (let i = 0; i <= NX; i++) flow.push(new Int16Array(NY + 1).fill(999)); flow[g.i][g.j] = 0; const q = [[g.i, g.j]];
    for (let h = 0; h < q.length; h++) { const i = q[h][0], j = q[h][1]; for (let k = 0; k < 4; k++) { const a = i + DV[k].x, b = j + DV[k].y; if (edgeOpen(i, j, k) && flow[a][b] === 999) { flow[a][b] = flow[i][j] + 1; q.push([a, b]); } } }
  }
  function copAI(c, dt) {
    const d = Math.hypot(P.x - c.x, P.y - c.y), star = stars(); let tx = P.x, ty = P.y;
    if (!(d < 280 && los(c, P))) {
      const n = nearNode(c.x, c.y), here = flow ? flow[n.i][n.j] : 0; let best = null, bv = here;
      for (let kd = 0; kd < 4; kd++) { const dd = DV[kd], a = n.i + dd.x, b = n.j + dd.y; if (flow && edgeOpen(n.i, n.j, kd) && flow[a][b] < bv) { bv = flow[a][b]; best = { x: a * B, y: b * B }; } }
      if (best) { tx = best.x; ty = best.y; } else if (here !== 0 && here < 999) { tx = n.i * B; ty = n.j * B; }
    }
    if (!P.veh && d < 230 && c.cops > 0) { c.v *= Math.pow(0.1, dt); if (Math.abs(c.v) < 40) dropCops(c); }
    const want = Math.atan2(ty - c.y, tx - c.x); let thr = 1, str = clamp(angDiff(want, c.a) * 2.6, -1, 1);
    if (Math.abs(angDiff(want, c.a)) > 1.3 && c.v > 120) thr = 0.2;
    if (c.stuck > 1.2) { thr = -1; str = -str || 1; if (c.stuck > 2.4) c.stuck = 0; }
    c.boost = 1 + star * 0.03; if (!P.veh && d < 230 && c.cops === 0) thr = 0.15; stepCar(c, thr, str, false, dt); c.flash += dt * 8;
    if (Math.abs(c.v) < 10) c.stuck += dt; else if (Math.abs(c.v) > 40) c.stuck = 0;
    if (c.stuck > 5 && !c.dead) { const n = nearNode(c.x, c.y); c.x = n.i * B + 20; c.y = n.j * B + 60; c.stuck = 0; c.v = 0; }
    if (star === 0 && !c.dead) c.leave = (c.leave || 0) + dt; else c.leave = 0;
  }
  function dropCops(c) {
    const n = c.cops; c.cops = 0; for (let k = 0; k < n; k++) { const a = c.a + (k ? -1.6 : 1.6), swat = c.m === 'swat'; foes.push({ x: c.x + Math.cos(a) * 34, y: c.y + Math.sin(a) * 34, r: 10, hp: swat ? 85 : 45, max: swat ? 85 : 45, fac: 'cop', kind: swat ? 'swat' : 'cop', cd: rnd(0.5, 1.5), ko: 0, a: 0, anim: 0, burst: 0, vx: 0, vy: 0 }); }
  }
  function spawnTraffic() {
    for (let t = 0; t < 24; t++) {
      const q0 = nodeNear(1500), i = q0.i, j = q0.j, d = rint(0, 3), ni = i + DV[d].x, nj = j + DV[d].y; if (!edgeOpen(i, j, d)) continue;
      const f = rnd(0.2, 0.8), lo = laneOff(d), x = i * B + DV[d].x * B * f + lo.x, y = j * B + DV[d].y * B * f + lo.y; if (Math.hypot(x - P.x, y - P.y) < 520 || Math.hypot(x - P.x, y - P.y) > 1500) continue;
      if (cars.some(o => Math.hypot(o.x - x, o.y - y) < 70)) continue;
      const r = Math.random(), model = r < 0.3 ? 'sedan' : r < 0.55 ? 'hatch' : r < 0.7 ? 'van' : r < 0.85 ? 'taxi' : 'sports'; const c = mkCar(x, y, d * Math.PI / 2, model, 'traffic'); c.dir = d; c.ti = ni; c.tj = nj; c.v = 90; cars.push(c); return c;
    } return null;
  }
  function spawnCop(swat) {
    if (HWY) { for (let t = 0; t < 8; t++) { const sg = Math.random() < 0.5 ? 1 : -1, x = clamp(P.x + sg * rnd(650, 1100), 100, WORLD - 100), d = sg > 0 ? 2 : 0, y = B + laneOff(d).y; if (Math.abs(x - P.x) < 560 || cars.some(o => Math.hypot(o.x - x, o.y - y) < 70)) continue; const c = mkCar(x, y, d * Math.PI / 2, swat ? 'swat' : 'cop', 'cop'); c.cops = swat ? 3 : 2; c.dir = d; cars.push(c); return c; } return null; }
    for (let t = 0; t < 30; t++) {
      const q0 = nodeNear(1300), i = q0.i, j = q0.j, d = rint(0, 3), ni = i + DV[d].x, nj = j + DV[d].y; if (!edgeOpen(i, j, d)) continue;
      const f = rnd(0.2, 0.8), x = i * B + DV[d].x * B * f, y = j * B + DV[d].y * B * f; const dd = Math.hypot(x - P.x, y - P.y); if (dd < 560 || dd > 1300) continue;
      if (cars.some(o => Math.hypot(o.x - x, o.y - y) < 70)) continue;
      const c = mkCar(x, y, Math.atan2(P.y - y, P.x - x), swat ? 'swat' : 'cop', 'cop'); c.cops = swat ? 3 : 2; c.dir = d; cars.push(c); return c;
    } return null;
  }

  // ------------------------------------------------------------------ pedestrians (they walk the sidewalk rings and cross at the corners)
  const SKIN = ['#f1c9a0', '#e0ac7e', '#c68a5c', '#8d5a3a', '#f6d7b8'], SHIRT = ['#e8546a', '#4fa3e8', '#f2c14e', '#6fcf7c', '#b07be8', '#ff9248', '#ffffff', '#3ac9c9'];
  function pnPos(n) { const c = cells[n.i][n.j], m = 10; return [{ x: c.x + m, y: c.y + m }, { x: c.x + c.w - m, y: c.y + m }, { x: c.x + c.w - m, y: c.y + c.h - m }, { x: c.x + m, y: c.y + c.h - m }][n.k]; }
  function pnNext(n, prev) {
    const o = [], add = (i, j, k) => { if (i >= 0 && i < NX && j >= 0 && j < NY && walkable(cells[i][j].type)) o.push({ i, j, k }); };
    add(n.i, n.j, (n.k + 1) % 4); add(n.i, n.j, (n.k + 3) % 4);
    if (n.k === 0) { add(n.i - 1, n.j, 1); add(n.i, n.j - 1, 3); } else if (n.k === 1) { add(n.i + 1, n.j, 0); add(n.i, n.j - 1, 2); } else if (n.k === 2) { add(n.i + 1, n.j, 3); add(n.i, n.j + 1, 1); } else { add(n.i - 1, n.j, 2); add(n.i, n.j + 1, 0); }
    const f = o.filter(a => !(prev && a.i === prev.i && a.j === prev.j && a.k === prev.k)); const l = f.length ? f : o; return l.length ? pick(l) : null;
  }
  function spawnPed() {
    for (let t = 0; t < 10; t++) {
      const q0 = nearCell(rnd(-1100, 1100), rnd(-1100, 1100)), i = q0.i, j = q0.j; if (!walkable(cells[i][j].type)) continue; const n = { i, j, k: rint(0, 3) }, p0 = pnPos(n), nx = pnNext(n, null); if (!nx) continue;
      const dd = Math.hypot(p0.x - P.x, p0.y - P.y); if (dd < 480 || dd > 1100) continue;
      peds.push({ x: p0.x, y: p0.y, r: 9, hp: 20, n: nx, prev: n, tx: pnPos(nx).x, ty: pnPos(nx).y, sp: rnd(28, 50), skin: pick(SKIN), shirt: pick(SHIRT), hair: pick(['#222', '#5a3a1e', '#c9a14a', '#8a2b2b', '#444']), ko: 0, fear: 0, a: 0, anim: rnd(0, 6), vx: 0, vy: 0, fx: 0, fy: 0 }); return;
    }
  }
  function scarePeds(x, y, rad) { for (const p of peds) if (!p.ko && Math.hypot(p.x - x, p.y - y) < rad) { p.fear = 4; p.fx = x; p.fy = y; } }
  function knockPed(p, ang, power, byPlayer) {
    if (p.ko) return; p.ko = 4; p.vx = Math.cos(ang) * power; p.vy = Math.sin(ang) * power; blip(300, 0.1, 'triangle', 0.05, 0.5);
    for (let k = 0; k < 3; k++) parts.push({ star: true, x: p.x, y: p.y, life: 4, max: 4, a: k * 2.1, host: p });
    if (byPlayer) { addHeat(copNear(500) ? 14 : 3); if (Math.random() < 0.5) items.push({ x: p.x, y: p.y, t: 'cash', v: rint(5, 25) }); }
  }
  function updatePeds(dt) {
    for (const p of peds) {
      p.anim += dt * 8;
      if (p.ko > 0) { p.ko -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.pow(0.02, dt); p.vy *= Math.pow(0.02, dt); const r = pushOut(p.x, p.y, 8); p.x = r.x; p.y = r.y; continue; }
      let mx, my, sp = p.sp;
      if (p.fear > 0) { p.fear -= dt; const a = Math.atan2(p.y - p.fy, p.x - p.fx) + Math.sin(p.anim * 0.3) * 0.5; mx = Math.cos(a); my = Math.sin(a); sp = 115; if (p.fear <= 0) { const nn = nearPedNode(p); p.n = nn; p.prev = null; const q = pnPos(nn); p.tx = q.x; p.ty = q.y; } }
      else { const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy); if (d < 7) { const nx = pnNext(p.n, p.prev); p.prev = p.n; if (nx) { p.n = nx; const q = pnPos(nx); p.tx = q.x; p.ty = q.y; } } mx = dx / (d || 1); my = dy / (d || 1); }
      p.a = Math.atan2(my, mx); p.x += mx * sp * dt; p.y += my * sp * dt; const r = pushOut(p.x, p.y, 8); p.x = r.x; p.y = r.y;
    }
  }
  function nearPedNode(p) { let best = null, bd = 1e9; const ci = clamp(Math.floor(p.x / B), 0, NX - 1), cj = clamp(Math.floor(p.y / B), 0, NY - 1); for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) { if (i < 0 || j < 0 || i >= NX || j >= NY || !walkable(cells[i][j].type)) continue; for (let k = 0; k < 4; k++) { const q = pnPos({ i, j, k }), d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = { i, j, k }; } } } return best || { i: ci, j: cj, k: 0 }; }

  // ------------------------------------------------------------------ guns, bullets, enemies
  function fireBullet(o, ang, wp, own, dmgMul) {
    for (let k = 0; k < wp.pel; k++) { const a = ang + rnd(-wp.spr, wp.spr), sp = wp.spd * rnd(0.92, 1.05); bullets.push({ x: o.x + Math.cos(a) * 16, y: o.y + Math.sin(a) * 16, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg: wp.dmg * (dmgMul || 1), own, life: wp.range / wp.spd, col: wp.col, pel: wp.pel }); }
  }
  function playerFire() {
    if (P.w === 0) { if (P.ko <= 0) punch(); return; }
    const w = WEAPONS[P.w], st = P.wp[P.w]; if (P.cd > 0 || P.ko > 0) return; const free = INT && INT.rangeT > 0; if (st.ammo <= 0 && !free) { if (P.cd <= 0) { blip(200, 0.05, 'square', 0.03, 0.8); P.cd = 0.25; } return; }
    P.cd = w.rate; if (!free) st.ammo--; fireBullet(P, P.a, w, 'p'); P.flash = 0.07; blip(P.w === 3 ? 130 : P.w === 4 ? 170 : 380, 0.08, 'square', 0.045, 0.45);
    shake = Math.max(shake, P.w === 3 ? 4 : 1.5); if (!INT) { if (copNear(420)) addHeat(0.7); scarePeds(P.x, P.y, 240); }
  }
  const FOE = { thug: { hp: 42, r: 10, spd: 78, dmg: 4, rate: 1.3, spr: 0.18, col: '#e8703a', pel: 1, bul: 430 }, brute: { hp: 95, r: 13, spd: 62, dmg: 3.5, rate: 1.9, spr: 0.3, col: '#c4402a', pel: 3, bul: 380 }, boss: { hp: 520, r: 17, spd: 70, dmg: 4, rate: 1.6, spr: 0.22, col: '#7a2bd9', pel: 3, bul: 450 }, cop: { hp: 45, r: 10, spd: 95, dmg: 4, rate: 1.1, spr: 0.14, col: '#7ad0ff', pel: 1, bul: 460 }, swat: { hp: 85, r: 11, spd: 88, dmg: 4.5, rate: 1.3, spr: 0.18, col: '#7ad0ff', pel: 2, bul: 420 } };
  function mkFoe(x, y, kind, fac) { const f = FOE[kind]; return { x, y, r: f.r, hp: f.hp, max: f.hp, fac: fac || 'gang', kind, cd: rnd(0.6, 1.8), ko: 0, a: 0, anim: rnd(0, 6), burst: 0, vx: 0, vy: 0, mission: false, home: { x, y } }; }
  function foeShoot(f, tgt) {
    const d = FOE[f.kind], a = Math.atan2(tgt.y - f.y, tgt.x - f.x); f.a = a;
    for (let k = 0; k < d.pel; k++) { const aa = a + rnd(-d.spr, d.spr) * (d.pel > 1 ? 1.4 : 1); bullets.push({ x: f.x + Math.cos(aa) * 14, y: f.y + Math.sin(aa) * 14, vx: Math.cos(aa) * d.bul, vy: Math.sin(aa) * d.bul, dmg: d.dmg, own: f.fac === 'cop' ? 'c' : 'g', life: 0.9, col: f.fac === 'cop' ? '#9fe8ff' : '#ffb25a', pel: 1 }); }
    blip(f.fac === 'cop' ? 520 : 300, 0.07, 'square', 0.025, 0.5);
  }
  function hurtPlayer(d) {
    if (busted > 0 || P.invul > 0) return; if (P.armor > 0) { const ab = Math.min(P.armor, d * 0.7); P.armor -= ab; d -= ab; } P.hp -= d; P.flash2 = 0.15; shake = Math.max(shake, 3);
    if (P.hp <= 0) bust();
  }
  function updateBullets(dt) {
    for (let k = bullets.length - 1; k >= 0; k--) {
      const b = bullets[k]; b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; let dead = b.life <= 0;
      if (!dead) { const s = pointSolid(b.x, b.y); if (s && s.kind !== 'water' && s.kind !== 'pond' && !(s.kind === 'tree' && Math.random() < 0.5)) { dead = true; puff(b.x, b.y, '#ddd', 3, 90, 0.25); } }
      if (!dead && b.own === 'p' && INT) { if (rangeHit(b)) dead = true; }
      else if (!dead && b.own === 'p') {
        for (const f of foes) if (!f.ko && Math.hypot(f.x - b.x, f.y - b.y) < f.r + 3) { f.hp -= b.dmg; dead = true; puff(b.x, b.y, '#fff', 4, 100, 0.3); floater(f.x, f.y - 14, '' + Math.round(b.dmg), '#ffe08a'); blip(500, 0.04, 'triangle', 0.03, 0.8); if (f.fac === 'cop') { addHeat(f.hp <= 0 ? 25 : 4); } else if (f.fac === 'gang' && f.hp <= 0 && f.kind !== 'boss') { /* gang KO */ } break; }
        if (!dead) for (const p of peds) if (!p.ko && Math.hypot(p.x - b.x, p.y - b.y) < 11) { p.hp -= b.dmg; dead = true; scarePeds(p.x, p.y, 200); if (p.hp <= 0) knockPed(p, Math.atan2(b.vy, b.vx), 160, true); break; }
        if (!dead) for (const c of cars) if (c !== P.veh) for (const q of carCircles(c)) if (Math.hypot(q.x - b.x, q.y - b.y) < q.r + 2) { dead = true; puff(b.x, b.y, '#ffd', 3, 90, 0.2); if (c.kind === 'cop') { hurtCar(c, b.dmg * 0.3); addHeat(1); } else hurtCar(c, b.dmg * 0.25); if (c.kind === 'traffic') { c.honk = 1; scarePeds(c.x, c.y, 160); } break; }
      } else if (!dead) {
        const tg = P.veh || P; const rr = P.veh ? P.veh.wid * 0.7 : 10; if (!P.veh || true) { if (Math.hypot(P.x - b.x, P.y - b.y) < rr + 2 && busted <= 0) { dead = true; hurtPlayer(P.veh ? b.dmg * 0.4 : b.dmg); if (P.veh) hurtCar(P.veh, b.dmg * 0.3); puff(b.x, b.y, '#fff', 3, 80, 0.25); } }
        if (!dead && b.own === 'c') for (const p of peds) if (!p.ko && Math.hypot(p.x - b.x, p.y - b.y) < 9) { scarePeds(p.x, p.y, 140); }
      }
      if (dead) bullets.splice(k, 1);
    }
  }

  // ------------------------------------------------------------------ player: on foot and behind the wheel
  const inp = { mx: 0, my: 0, ax: 0, ay: 0, aimA: null, fire: false, brake: false, sprint: false, act: false, hold: false, swap: 0, pick: -1 };
  function enterCar(c) {
    if (c.dead) { say('That car is wrecked.', '#ffb'); return; }
    if (c.kind === 'traffic') { const a = c.a + Math.PI / 2; peds.push({ x: c.x + Math.cos(a) * 30, y: c.y + Math.sin(a) * 30, r: 9, hp: 20, n: null, prev: null, tx: 0, ty: 0, sp: 50, skin: pick(SKIN), shirt: pick(SHIRT), hair: '#333', ko: 0, fear: 5, a, anim: 0, vx: 0, vy: 0, fx: c.x, fy: c.y }); peds[peds.length - 1].n = nearPedNode(peds[peds.length - 1]); addHeat(copNear(450) ? 20 : 4); say('Carjacked!', '#ffd23f'); }
    c.kind = 'player'; c.driver = true; c.wps = []; P.veh = c; c.target = false; blip(260, 0.1, 'triangle', 0.05, 1.5);
  }
  function exitCar(forced) {
    const c = P.veh; if (!c) return; P.veh = null; c.kind = 'parked'; c.driver = false; let a = c.a - Math.PI / 2, ok = false;
    for (const s of [1, -1]) { const aa = c.a + s * Math.PI / 2, x = c.x + Math.cos(aa) * (c.wid * 0.5 + 16), y = c.y + Math.sin(aa) * (c.wid * 0.5 + 16), r = pushOut(x, y, 10); if (!r.hit) { P.x = x; P.y = y; ok = true; break; } }
    if (!ok) { const r = pushOut(c.x + Math.cos(a) * 32, c.y + Math.sin(a) * 32, 10); P.x = r.x; P.y = r.y; }
    P.vx = P.vy = 0; engine(false, 0);
  }
  function nearestCar(d) { let best = null, bd = d; for (const c of cars) { const k = Math.hypot(c.x - P.x, c.y - P.y); if (k < bd && c !== P.veh) { bd = k; best = c; } } return best; }
  function playerUpdate(dt) {
    P.cd -= dt; P.flash -= dt; P.flash2 = (P.flash2 || 0) - dt; P.invul = (P.invul || 0) - dt; P.anim += dt * 9;
    if (busted > 0) return;
    P.punchT = (P.punchT || 0) - dt;
    if (P.swap) { cycleWeapon(P.swap); P.swap = 0; }
    if (inp.pick >= 0) { if (inp.pick === 99) { P.w = 0; blip(700, 0.04, 'triangle', 0.03, 1.2); } else useSlot(inp.pick); inp.pick = -1; }
    if (P.veh) {
      const c = P.veh; let thr = 0, rot = 0; const mag = Math.min(1, Math.hypot(inp.mx, inp.my));
      if (mag > 0.1) { const diff = angDiff(Math.atan2(inp.my, inp.mx), c.a), ad = Math.abs(diff); rot = clamp(diff, -4.2 * dt, 4.2 * dt); c.a += rot; thr = mag * (ad < 1.3 ? 1 : 0.4); if (ad > 2.2 && c.v > 60) thr = -0.6; }
      stepCar(c, thr, 0, inp.brake, dt); c.sy = rot / Math.max(dt, 1e-3) * 0.4; P.x = c.x; P.y = c.y; P.a = c.a;
      engine(true, Math.abs(c.v) / MODELS[c.m].top); if (c.dead > 0) { c.dead -= dt; }
      if (inp.act) { if (Math.abs(c.v) < 170) exitCar(); else say('Slow down first!', '#ffb'); }
      if (c.hp < c.max * 0.4 && Math.random() < dt * 8) puff(c.x + Math.cos(c.a) * 18, c.y + Math.sin(c.a) * 18, c.hp < c.max * 0.2 ? '#444' : '#bbb', 1, 30, 0.8);
      // garage: park inside the glowing ring to clean the car and shake off the police
      const g = zoneBy('garage'); if (g && Math.hypot(c.x - g.x, c.y - g.y) < g.r && Math.abs(c.v) < 70) { garageT += dt; if (garageT > 0.9) { if (P.cash >= 150 || (heat === 0 && c.hp >= c.max)) { if (heat > 0 || c.hp < c.max) { P.cash -= 150; heat = 0; lostT = 0; c.hp = c.max; c.dead = 0; c.col = pick(MODELS[c.m].cols.concat(['#ff7ab8', '#7affb0', '#7ad7ff'])); say('Fresh Coat! New paint, no more heat. -$150', '#7affd2'); blip(660, 0.3, 'triangle', 0.06, 1.6); } } else say('Need $150 for a fresh coat.', '#ffb'); garageT = -3; } } else if (garageT > 0) garageT = 0; else if (garageT < 0) garageT = Math.min(0, garageT + dt);
    } else {
      engine(false, 0); const m = Math.hypot(inp.mx, inp.my), sp = inp.sprint ? 165 : 135;
      let vx = 0, vy = 0; if (m > 0.05) { vx = inp.mx / Math.max(1, m) * sp; vy = inp.my / Math.max(1, m) * sp; }
      P.vx += (vx - P.vx) * Math.min(1, dt * 14); P.vy += (vy - P.vy) * Math.min(1, dt * 14); P.x += P.vx * dt; P.y += P.vy * dt;
      const r = pushOut(P.x, P.y, P.r); P.x = r.x; P.y = r.y;
      if (inp.aimA !== null) P.a = inp.aimA; else P.a = Math.atan2(inp.ay - P.y, inp.ax - P.x);
      if (inp.fire) playerFire();
      if (inp.act) { if (INT) interiorAct(); else { const z = nearZone(); if (z && ENTER[z.id]) enterBuilding(z); else if (z && z.id === 'station') openTrain(); else if (!holdTarget()) { const c = nearestCar(58); if (c) enterCar(c); } } }
      // cars and enemies can bump you
      if (!INT) for (const c of cars) if ((Math.abs(c.v) > 60) && !c.dead && Math.abs(c.x - P.x) < 50 && Math.abs(c.y - P.y) < 50) for (const q of carCircles(c)) if (Math.hypot(q.x - P.x, q.y - P.y) < q.r + P.r) { hurtPlayer(Math.abs(c.v) * 0.07); const a = Math.atan2(P.y - q.y, P.x - q.x); P.vx += Math.cos(a) * 160; P.vy += Math.sin(a) * 160; blip(140, 0.1, 'sawtooth', 0.05, 0.5); c.v *= 0.6; if (c.kind === 'cop') { P.invul = 0.4; } break; }
    }
  }
  const nearZone = () => { for (const z of zones) if (Math.hypot(z.x - P.x, z.y - P.y) < z.r) return z; return null; };
  function carHits(dt) {
    for (const c of cars) { if (Math.abs(c.v) < 55 || c.dead) continue;
      for (const p of peds) if (!p.ko && Math.abs(p.x - c.x) < 40 && Math.abs(p.y - c.y) < 40) for (const q of carCircles(c)) if (Math.hypot(q.x - p.x, q.y - p.y) < q.r + 8) { knockPed(p, Math.atan2(p.y - q.y, p.x - q.x) * 0.4 + c.a * 0.6, Math.abs(c.v) * 0.9, c === P.veh); scarePeds(p.x, p.y, 220); c.v *= 0.9; break; }
      for (const f of foes) if (!f.ko && f.hp > 0 && Math.abs(f.x - c.x) < 40 && Math.abs(f.y - c.y) < 40) for (const q of carCircles(c)) if (Math.hypot(q.x - f.x, q.y - f.y) < q.r + f.r) { f.hp -= Math.abs(c.v) * 0.16; f.vx = Math.cos(c.a) * 120; f.vy = Math.sin(c.a) * 120; c.v *= 0.85; blip(150, 0.1, 'triangle', 0.05, 0.6); if (f.fac === 'cop') addHeat(10); break; }
    }
  }

  // ------------------------------------------------------------------ pickups, spawning and the police
  function spawnItem() {
    if (HWY) return;
    for (let t = 0; t < 10; t++) { const q0 = nearCell(rnd(-1300, 1300), rnd(-1300, 1300)), i = q0.i, j = q0.j; if (!walkable(cells[i][j].type)) continue; const q = pnPos({ i, j, k: rint(0, 3) }); const x = q.x + rnd(-30, 30), y = q.y + rnd(-30, 30); const d = Math.hypot(x - P.x, y - P.y); if (d < 200 || d > 1300 || pointSolid(x, y)) continue;
      const r = Math.random(), it = { x, y }; if (r < 0.34) { it.t = 'cash'; it.v = rint(10, 45); } else if (r < 0.62) it.t = 'health'; else if (r < 0.82) it.t = 'armor'; else it.t = 'ammo'; items.push(it); return; }
  }
  function updateItems(dt) {
    for (let k = items.length - 1; k >= 0; k--) { const it = items[k]; if (Math.hypot(it.x - P.x, it.y - P.y) < (P.veh ? 40 : 22) && busted <= 0) {
      if (it.t === 'cash') { P.cash += it.v; floater(it.x, it.y - 10, '+$' + it.v, '#7aff9a'); blip(900, 0.08, 'triangle', 0.04, 1.4); }
      else if (it.t === 'health') { if (!addStack('med')) { if (!it.warned) { it.warned = true; say('Backpack full!', '#ffb'); } continue; } floater(it.x, it.y - 10, '+MEDKIT', '#ff8aa0'); blip(700, 0.15, 'sine', 0.05, 1.5); }
      else if (it.t === 'armor') { if (!addStack('armor')) { if (!it.warned) { it.warned = true; say('Backpack full!', '#ffb'); } continue; } floater(it.x, it.y - 10, '+ARMOR VEST', '#9ad0ff'); blip(600, 0.15, 'sine', 0.05, 1.5); }
      else { let got = false; for (let w = 1; w < 5; w++) if (P.wp[w].own) { P.wp[w].ammo = Math.min(WEAPONS[w].max, P.wp[w].ammo + WEAPONS[w].pack); got = true; } if (!got) continue; floater(it.x, it.y - 10, '+AMMO', '#ffe08a'); blip(500, 0.1, 'triangle', 0.05, 1.3); }
      items.splice(k, 1); } else if (Math.hypot(it.x - P.x, it.y - P.y) > 1900) items.splice(k, 1); }
  }
  function manage(dt) {
    // despawn far entities, spawn new ones near the player but out of sight
    cars = cars.filter(c => !c.vanish && (c === P.veh || c.target || Math.hypot(c.x - P.x, c.y - P.y) < 1700 || (c.kind === 'parked' && Math.hypot(c.x - P.x, c.y - P.y) < 2400)) && !(c.kind === 'cop' && c.leave > 12 && Math.hypot(c.x - P.x, c.y - P.y) > 500) && !(c.dead > 0 && c.dead < 0.5 && c !== P.veh) );
    for (const c of cars) if (c.dead > 0 && c !== P.veh) c.dead -= dt;
    peds = peds.filter(p => (p.ko <= 0 || p.ko > 0.05) && Math.hypot(p.x - P.x, p.y - P.y) < 1400);
    const traffic = cars.filter(c => c.kind === 'traffic').length; if (traffic < 24) spawnTraffic();
    if (peds.length < 46) spawnPed();
    if (items.length < 16) spawnItem();
    // police: more stars, more cars
    const star = stars(), want = [0, 1, 3, 4, 5, 6][star], have = cars.filter(c => c.kind === 'cop' && !c.dead).length;
    if (star > 0) { copCd -= dt; if (have < want && copCd <= 0) { spawnCop(star >= 4 && Math.random() < 0.35); copCd = 2.2; } }
    // wanted level slowly cools off when no cop can see you
    if (star > 0) { if (copNear(380) && los({ x: P.x, y: P.y }, nearestCopPos())) lostT = 0; else lostT += dt; if (lostT > 5) { heat = Math.max(0, heat - dt * 9 * decayMul()); if (stars() === 0) { say('The police lost you.', '#7affd2'); heat = 0; } } } else if (heat > 0) heat = Math.max(0, heat - dt * 3 * decayMul());
    if (star > 0 && have > 0) { sirenT -= dt; if (sirenT <= 0 && cars.some(c => c.kind === 'cop' && Math.hypot(c.x - P.x, c.y - P.y) < 700)) { blip(850, 0.2, 'sine', 0.03, 1); setTimeout(() => blip(650, 0.2, 'sine', 0.03, 1), 220); sirenT = 0.5; } }
  }
  function nearestCopPos() { let b = P, bd = 1e9; for (const c of cars) if (c.kind === 'cop') { const d = Math.hypot(c.x - P.x, c.y - P.y); if (d < bd) { bd = d; b = c; } } for (const f of foes) if (f.fac === 'cop' && !f.ko) { const d = Math.hypot(f.x - P.x, f.y - P.y); if (d < bd) { bd = d; b = f; } } return { x: b.x, y: b.y }; }
  function updateFoes2(dt) {
    for (let k = foes.length - 1; k >= 0; k--) {
      const f = foes[k]; f.anim += dt * 8; const d = FOE[f.kind];
      if (f.hp <= 0 && !f.down) { f.down = true; f.ko = 3; f.vx = rnd(-50, 50); f.vy = rnd(-50, 50); for (let s = 0; s < 3; s++) parts.push({ star: true, x: f.x, y: f.y, life: 3, max: 3, a: s * 2.1, host: f }); if (f.fac === 'gang') { items.push({ x: f.x, y: f.y, t: 'cash', v: f.kind === 'boss' ? 500 : f.kind === 'brute' ? 60 : 30 }); P.kills++; } blip(260, 0.12, 'triangle', 0.05, 0.5); }
      if (f.down) { f.ko -= dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= Math.pow(0.02, dt); f.vy *= Math.pow(0.02, dt); if (f.ko <= 0 && !f.mission) foes.splice(k, 1); continue; }
      if (f.fac === 'cop' && stars() === 0 && Math.hypot(f.x - P.x, f.y - P.y) > 600) { foes.splice(k, 1); continue; }
      const tgt = P, dd = Math.hypot(tgt.x - f.x, tgt.y - f.y), see = busted <= 0 && dd < (f.fac === 'cop' ? 400 : 340) && los(f, P);
      if (see) f.aware = 4; else f.aware = (f.aware || 0) - dt;
      let mx = 0, my = 0, sp = d.spd; const toP = Math.atan2(tgt.y - f.y, tgt.x - f.x);
      if (f.aware > 0 || f.fac === 'cop') { if (dd > 190 || !see) { const a = toP + Math.sin(f.anim * 0.2 + f.cd * 3) * 0.45; mx = Math.cos(a); my = Math.sin(a); if (f.fac === 'cop' && dd > 320) sp *= 1.2; } else if (dd < 95) { mx = -Math.cos(toP) * 0.6; my = -Math.sin(toP) * 0.6; } else { mx = Math.cos(f.anim * 0.1 + f.cd * 5) * 0.5; my = Math.sin(f.anim * 0.13 + f.cd * 3) * 0.5; } }
      else if (Math.hypot(f.x - f.home.x, f.y - f.home.y) > 50) { const a = Math.atan2(f.home.y - f.y, f.home.x - f.x); mx = Math.cos(a) * 0.5; my = Math.sin(a) * 0.5; }
      f.x += mx * sp * dt; f.y += my * sp * dt; const r = pushOut(f.x, f.y, f.r); f.x = r.x; f.y = r.y; f.a = see ? toP : (mx || my ? Math.atan2(my, mx) : f.a);
      f.cd -= dt; if (see && f.cd <= 0) { foeShoot(f, tgt); f.burst++; f.cd = f.burst % 3 === 0 ? d.rate * 1.7 : d.rate * 0.5 + rnd(0, 0.2); }
    }
  }

  // ------------------------------------------------------------------ missions
  const MISSIONS = []; let M = { idx: 0, step: -1, run: false, t: 0, car: null, sayT: 0 };
  function buildMissions() {
    MISSIONS.length = 0; const ZK = k => WORLDS.bay.zones.find(q => q.key === k), nd = (i, j) => ({ x: i * B, y: j * B });
    const tw = ZK('tower'), mall = ZK('mall'), dock = ZK('dock'), manor = ZK('manor'), jac = ZK('jacob'), rng = ZK('ranger'), bb = ZK('bellbank');
    const HAUL = { deliver: true, text: 'Bring the haul to the Boss at Skyline Tower' };
    const GOLD = { x: 25 * B - 40, y: 30 * B + 24, a: 0, model: 'sports', col: '#ffcc00' };
    MISSIONS.push({ name: 'HOT PACKAGE', start: tw, reward: 500, steps: [
      { say: 'BOSS: Welcome to Neon Bay, rookie. All you have is your fists, so listen close. The region is huge: downtown here, Lake Washington to the east, Puget Sound to the west, towns all around. Highways and bridges tie it together.' },
      { say: 'BOSS: First job. A package sits in Harbor Row, south of downtown. A buyer in Bellview, across the lake, is waiting for it. Grab it, take the I-90 floating bridge, and be quick.' },
      { goto: { x: 24 * B, y: 43 * B, r: 70 }, text: 'Pick up the package in Harbor Row (south of downtown)' },
      { chat: 'MIA (phone): Package is hot. Head for I-90 east, over the floating bridge. Do not stop for anything.' },
      { goto: { x: 41 * B, y: 36 * B, r: 80 }, text: 'Deliver it to Bellview before time runs out! (I-90 east, over the lake)', time: 150 } ] });
    MISSIONS.push({ name: 'TAG TEAM', start: tw, reward: 600, steps: [
      { say: 'BOSS: The Velvet Crew paints these walls. Time to show them who owns the town. Find walls with orange dashed boxes and HOLD E to spray.' },
      { job: 'tag', n: 3, text: 'Spray 3 tags on walls (orange dashed boxes)' } ] });
    MISSIONS.push({ name: 'LOW PROFILE', start: tw, reward: 500, haul: true, steps: [
      { say: 'BOSS: The Velvet Crew moves its cash in an unmarked van every week out of the Harbor Row warehouses. Do not hit it yet. Follow it first.' },
      { goto: { x: 24 * B, y: 43 * B, r: 260 }, text: 'Get to the warehouses in Harbor Row' },
      { chat: 'DEX (phone): Van is rolling out of the lot. Stay about a block back. Too close and he bolts.' },
      { tail: { x: 24 * B, y: 44 * B, secs: 40, model: 'van', col: '#c9a96a' }, text: 'Tail the Velvet Crew van (stay 100 m back)' },
      { chat: 'DEX (phone): He made you! Do NOT let him get away!' },
      { chase: { reuse: true, fast: 1.7, loot: 2400 }, text: 'Run the van off the road (ram it or shoot it)' },
      { escape: 2, text: 'Witnesses! Lose the police (2 stars)' }, HAUL ] });
    MISSIONS.push({ name: 'SMASH AND GRAB', start: tw, reward: 400, haul: true, steps: [
      { say: 'BOSS: The jewelry case in the Neon Mall. Dex left you a gold sports car as a getaway. Smash the case, grab the stones and be back here.' },
      { chat: 'MIA (phone): Gold car is parked just east of the tower. Keep it close, you will need it.' },
      { car: GOLD, text: 'Get in the gold car (walk up and press E)' },
      { job: 'jewel', n: 1, at: 'mall', text: 'Rob the jewelry case inside the Neon Mall (HOLD E)' },
      { chat: 'DEX (phone): Cops are inbound. Get out of there, and DRIVE.' },
      { escape: 2, text: 'Lose the police! (2 stars)' }, HAUL ] });
    MISSIONS.push({ name: 'MALL BRAWL', start: tw, reward: 1600, steps: [
      { say: 'BOSS: The Velvet Crew runs the Neon Mall. Time to clear it out. A gun from BANG & CO would help.' },
      { goto: { x: mall.x, y: 32 * B - 14, r: 110 }, text: 'Go to the Neon Mall' },
      { kill: { x: mall.x, y: 31.5 * B + 70, list: ['thug', 'thug', 'thug', 'thug', 'thug', 'thug'] }, text: 'Knock out the Velvet Crew' },
      { chat: 'MIA (phone): Reinforcements pulling up out front!' },
      { kill: { x: mall.x, y: 31.5 * B + 70, list: ['brute', 'brute', 'thug', 'thug', 'thug'] }, text: 'Round two! More are coming' } ] });
    MISSIONS.push({ name: 'BANK JOB', start: tw, reward: 800, haul: true, steps: [
      { say: 'BOSS: The Neon Bank. A proper job, with a crew. Dex is your driver, Mia watches the cameras. Walk in, hold up the teller, and bring me the take.' },
      { chat: 'DEX (phone): I stashed a van a block south of the bank. Get in, drive up to the door, and leave the engine running.' },
      { car: { x: 25 * B - 40, y: 35 * B + 24, a: Math.PI / 2, model: 'van', col: '#6b7a99' }, text: 'Take the crew van (walk up and press E)' },
      { job: 'rob', n: 1, at: 'bank', text: 'Hold up the teller inside the Neon Bank (HOLD E)' },
      { chat: 'MIA (phone): Alarm tripped! You have seconds. RUN!' },
      { escape: 3, text: 'Lose the police! (3 stars) Tip: a freeway is a long straight road to lose them on' }, HAUL ] });
    MISSIONS.push({ name: 'HOUSE CALLS', start: tw, reward: 400, haul: true, steps: [
      { say: 'BOSS: Maple Grove is full of suburban houses with nobody home. Take I-5 south, empty them, and bring me every dollar.' },
      { goto: { x: 26 * B, y: 66 * B, r: 300 }, text: 'Drive to Maple Grove (far south, follow I-5)' },
      { job: 'burgle', n: 3, text: 'Break into 3 houses (HOLD E at a pink door ring)' },
      { chat: 'MIA (phone): Neighbors are calling it in. Come home before the cops get there.' }, HAUL ] });
    MISSIONS.push({ name: 'HOT WHEELS', start: tw, reward: 1800, steps: [
      { say: 'BOSS: Take this red car for a spin. Heads up, the cops are watching it.' },
      { car: { x: 26 * B - 30, y: 36 * B + 24, a: Math.PI / 2, model: 'sports', col: '#e8402a' }, text: 'Get in the red car' },
      { escape: 3, text: 'Lose the police! (3 stars)' } ] });
    MISSIONS.push({ name: 'HILLCREST HEIST', start: tw, reward: 1000, haul: true, steps: [
      { say: 'BOSS: The rich folks in Hillcrest Heights keep a vault in their manor, on the far shore of Lake Washington. Cross the SR-520 bridge, crack it, and bring it all back.' },
      { goto: { x: manor.x, y: manor.y, r: 160 }, text: 'Drive to Hillcrest Manor (east, across the SR-520 bridge)' },
      { job: 'vault', n: 1, at: 'manor', text: 'Crack the vault inside Hillcrest Manor' },
      { chat: 'MIA (phone): Silent alarm! Heights PD is two minutes out.' },
      { escape: 2, text: 'Lose the police! (2 stars)' }, HAUL ] });
    MISSIONS.push({ name: 'CHOP SHOP', start: tw, reward: 1600, steps: [
      { say: 'BOSS: Port Rusty is the big port city way down south. Rusty at the Chop Shop pays well for fast cars. Steal the red one parked on the road there, then drive it into the ring in front of the shop.' },
      { goto: { x: 20 * B, y: 72 * B, r: 300 }, text: 'Drive to Port Rusty (far south, I-5 then keep going)' },
      { car: { x: 21 * B - 40, y: 72 * B + 24, a: 0, model: 'sports', col: '#e8402a' }, text: 'Steal the red sports car' },
      { job: 'chop', n: 1, text: 'Drive it into the Chop Shop ring' },
      { say: 'BOSS: Good. One more. The blue one by the warehouses.' },
      { car: { x: 18 * B - 30, y: 74 * B + 24, a: 0, model: 'sports', col: '#2a9df4' }, text: 'Steal the blue sports car' },
      { job: 'chop', n: 1, text: 'Chop it too' } ] });
    MISSIONS.push({ name: 'DOCK CLEANUP', start: tw, reward: 1500, steps: [
      { say: 'BOSS: The Harbor Gang runs the docks in Port Rusty. Gear up first, then show them the door.' },
      { goto: { x: dock.x, y: dock.y + 20, r: 80 }, text: 'Head to the docks' },
      { kill: { x: dock.x, y: dock.y + 90, list: ['thug', 'thug', 'thug', 'thug', 'thug', 'brute'] }, text: 'Knock out the Harbor Gang' } ] });
    MISSIONS.push({ name: 'RUNAWAY RAT', start: tw, reward: 2200, steps: [
      { say: 'BOSS: A kid called Weasel is about to sing to the cops about everything. He is somewhere around Port Rusty. Make sure he never gets to the station.' },
      { goto: { x: 19 * B, y: 71 * B, r: 400 }, text: 'Go to Port Rusty' },
      { chat: 'DEX (phone): Blue sports car near the docks. That is Weasel. He bolts when he sees you.' },
      { chase: { x: 18 * B, y: 71 * B, model: 'sports', col: '#2a9df4', fast: 1.8 }, text: 'Hunt down Weasel (ram him or shoot his car)' },
      { escape: 2, text: 'Too loud. Lose the police (2 stars)' } ] });
    MISSIONS.push({ name: "JACOB'S MANSION", start: tw, reward: 600, haul: true, steps: [
      { say: 'BOSS: A man called Jacob owns a mansion in Pinecrest Estates, far to the north-east, past Bothwell. Rich, careless, and in my way.' },
      { say: 'BOSS: Take a car, I-5 north, then I-405 and the country roads. Rob Jacob, then run. And listen: everything you take is MINE until you bring it back here. Then you get your cut. Do not come back with the cops behind you.' },
      { goto: { x: jac.x, y: jac.y + 40, r: 200 }, text: 'Drive to Pinecrest Estates (far north-east)' },
      { job: 'jvault', n: 1, at: 'jacob', text: "Rob Jacob's mansion: crack the vault inside" },
      { chat: 'DEX (phone): Sirens already? Whatever you took, hold on to it. The Boss pays on delivery.' },
      { escape: 3, text: 'Run! Lose the police (3 stars)' }, HAUL ] });
    MISSIONS.push({ name: 'BRIDGE RUN', start: tw, reward: 2000, haul: true, steps: [
      { say: 'BOSS: Bellview Trust, on the Eastside. Lots of tech money, lots of cameras. Dex has no car for you this time. Steal whatever you can.' },
      { goto: { x: bb.x, y: bb.y + 40, r: 120 }, text: 'Drive to Bellview Trust (east, across the lake)' },
      { job: 'rob', n: 1, at: 'bellbank', text: 'Hold up the teller inside Bellview Trust (HOLD E)' },
      { chat: 'MIA (phone): The Eastside cops are fast. Get back over a bridge, it is the only way home!' },
      { escape: 3, text: 'Lose the police! (3 stars)' }, HAUL ] });
    MISSIONS.push({ name: 'TIMBER!', start: tw, reward: 2400, steps: [
      { say: 'BOSS: Poachers and loggers are working Redwood National Park, all the way west across the Narrows. They are cutting into my cut. Go and clear them out.' },
      { goto: { x: rng.x, y: rng.y, r: 180 }, text: 'Drive to Redwood National Park (far south-west, over the Narrows bridge)' },
      { kill: { x: rng.x, y: rng.y - 20, list: ['thug', 'thug', 'thug', 'thug', 'brute', 'brute'] }, text: 'Knock out the poachers' } ] });
    MISSIONS.push({ name: 'BIG MACK', start: tw, reward: 6000, steps: [
      { say: 'BOSS: Big Mack and his crew moved into Hillcrest Manor after your little visit. Finish him.' },
      { goto: { x: manor.x, y: manor.y, r: 90 }, text: 'Go to Hillcrest Manor' },
      { kill: { x: manor.x, y: manor.y - 10, list: ['boss', 'thug', 'thug', 'thug', 'thug', 'brute'] }, text: 'Defeat Big Mack and his crew' } ] });
  }
  function startMission() {
    const m = MISSIONS[M.idx]; M.run = true; M.mult = 1; M.step = -1; M.t = 0; M.jobs = 0; M.contact = false; M.spooked = false; M.far = 0; M.near = 0; P.haul = 0; say('MISSION: ' + m.name, '#ffd23f'); banner = { t: 'MISSION: ' + m.name, sub: '', life: 2.4 }; nextStep();
  }
  const stepD = () => null;
  function nextStep() { const m = MISSIONS[M.idx]; M.step++; M.t = 0; M.sayT = 0; M.spawned = false; M.jobs = 0; if (M.step >= m.steps.length) return passMission(); }
  function spawnStep(s) {
    if (s.car) { const c = mkCar(s.car.x, s.car.y, s.car.a, s.car.model, 'parked', s.car.col); c.target = true; cars.push(c); M.car = c; }
    if (s.kill) { M.foesAlive = 0; for (const k of s.kill.list) { const a = rnd(0, TAU), rr = rnd(20, 110); let x = s.kill.x + Math.cos(a) * rr, y = s.kill.y + Math.sin(a) * rr; for (let t = 0; t < 8 && pointSolid(x, y); t++) { x = s.kill.x + rnd(-100, 100); y = s.kill.y + rnd(-90, 90); } const f = mkFoe(x, y, k, 'gang'); f.mission = true; f.home = { x, y }; foes.push(f); } }
    if (s.kill) { for (const [t, n] of (s.kill.list.includes('boss') ? [['health', 3], ['armor', 2]] : [['health', 2], ['armor', 1]])) for (let q = 0; q < n; q++) { let x = s.kill.x + rnd(-130, 130), y = s.kill.y + rnd(-110, 110); for (let t2 = 0; t2 < 10 && pointSolid(x, y); t2++) { x = s.kill.x + rnd(-130, 130); y = s.kill.y + rnd(-110, 110); } items.push({ x, y, t }); } }
    if (s.escape) { heat = Math.max(heat, s.escape * 22 - 4); lostT = 0; for (let k = 0; k < 2; k++) spawnCop(false); }
    if (s.tail || s.chase) { const q = s.tail || s.chase; M.contact = false; M.spooked = false; M.far = 0; M.near = 0;
      if (q.reuse && M.car && !M.car.dead) { M.car.spdMul = q.fast || 1.8; M.spooked = true; M.contact = true; }
      else { const n = nearNode(q.x, q.y); let c = null; for (let t = 0; t < 12 && !c; t++) { const d = rint(0, 3), ni = n.i + DV[d].x, nj = n.j + DV[d].y; if (!edgeOpen(n.i, n.j, d)) continue; const lo = laneOff(d); c = mkCar(n.i * B + DV[d].x * B * 0.25 + lo.x, n.j * B + DV[d].y * B * 0.25 + lo.y, d * Math.PI / 2, q.model || 'sports', 'traffic', q.col); c.dir = d; c.ti = ni; c.tj = nj; c.v = 60; }
        if (c) { c.target = true; c.spdMul = s.tail ? 0.9 : 1; c.flash = 0; cars.push(c); M.car = c; } } }
  }
  function passMission() {
    const m = MISSIONS[M.idx]; M.run = false; P.haul = 0; for (const c of cars) c.target = false; const rw = m.fixed ? m.reward : Math.round(m.reward * (M.mult || 1) * bossMul()); P.cash += rw; if (m.after) m.after(); banner = { t: 'MISSION PASSED', sub: m.name + '   +$' + rw, life: 3.4, good: true }; blip(520, 0.12, 'triangle', 0.06, 1.2); setTimeout(() => blip(780, 0.2, 'triangle', 0.06, 1.3), 140);
    M.idx++; if (M.idx >= MISSIONS.length) { banner = { t: 'YOU RULE NEON BAY!', sub: 'All missions complete. Keep exploring: gear up, stay out of trouble (or not).', life: 6, good: true }; } save();
    foes = foes.filter(f => !f.mission); heat = Math.min(heat, 40);
  }
  function failMission(why) { if (!M.run) return; M.run = false; if (P.haul > 0) why = (why || '') + ' The haul is lost.'; P.haul = 0; foes = foes.filter(f => !f.mission); cars = cars.filter(c => !(c.target)); banner = { t: 'MISSION FAILED', sub: why || '', life: 3, bad: true }; blip(200, 0.4, 'sawtooth', 0.06, 0.5); }
  function tickMission(dt) {
    if (!M.run) return;
    const m = MISSIONS[M.idx], s = m.steps[M.step]; M.t += dt; if (!s) return;
    if (s.chat) { say(s.chat, '#9ad0ff'); blip(900, 0.08, 'sine', 0.04, 1.2); nextStep(); return; }
    if (s.say) { M.sayT = M.t; if (M.t > 3.6) nextStep(); return; }
    if (s.time && M.t > s.time) return failMission('Out of time!');
    if (s.travel) { if (DIST.id === s.travel) nextStep(); return; }
    const sd = stepD(m, s);
    if (!M.spawned && (!sd || sd === DIST.id)) { M.spawned = true; spawnStep(s); }
    if (sd && sd !== DIST.id) return;
    if (s.car) { if (P.veh === M.car) nextStep(); else if (M.car && M.car.dead) failMission('The car was wrecked.'); }
    else if (s.tail || s.chase) { const q = s.tail || s.chase, c = M.car;
      if (!c || !cars.includes(c)) return failMission(s.tail ? 'You lost him.' : 'He got away.');
      const d = Math.hypot(c.x - P.x, c.y - P.y);
      if (s.chase) { if (c.dead) { if (q.loot && MISSIONS[M.idx].haul) { P.haul += q.loot; floater(c.x, c.y - 20, '+$' + q.loot + ' (haul)', '#7aff9a'); say('Cash spills out of the wreck: +$' + q.loot + ' added to the haul.', '#ffd23f'); } nextStep(); return; }
        if (!M.spooked && d < 260) { M.spooked = true; c.spdMul = q.fast || 1.8; say('He spotted you and floors it!', '#ff9a9a'); }
        M.far = M.spooked && d > 950 ? M.far + dt : 0; if (M.far > 8) return failMission('He got away.'); }
      else { if (!M.contact && d < 300) { M.contact = true; M.t = 0; say('Contact. Keep your distance and stay on his tail.', '#9ad0ff'); }
        if (M.contact) { M.far = d > 420 ? M.far + dt : 0; M.near = d < 70 ? M.near + dt : 0; if (M.far > 7) return failMission('You lost him.'); if (M.near > 3) return failMission('He spotted you. Stay further back!'); if (M.t >= q.secs) nextStep(); } } }
    else if (s.deliver) { if (P.haul <= 0 && M.t > 0.6) nextStep(); }
    else if (s.goto) { if (Math.hypot(s.goto.x - P.x, s.goto.y - P.y) < s.goto.r && (!s.goto.inCar || P.veh)) { blip(700, 0.1, 'triangle', 0.05, 1.3); nextStep(); } }
    else if (s.kill) { M.foesAlive = foes.filter(f => f.mission && f.hp > 0).length; if (M.foesAlive === 0) nextStep(); }
    else if (s.escape) { if (M.t > 3 && stars() === 0) nextStep(); }
    else if (s.job) { if (M.jobs >= s.n) { blip(700, 0.1, 'triangle', 0.05, 1.3); nextStep(); } }
  }
  function curObjective() {
    if (!M.run) { if (M.idx >= MISSIONS.length) return null; const m = MISSIONS[M.idx]; if (INT) return INT.id === 'tower' ? { text: 'Talk to the Boss to start: ' + m.name, none: true } : null; if (false) return { text: 'Next job: ' + m.name + '  (report to the Boss in Downtown)', none: true }; const t = zoneBy('tower'); return { x: t.x, y: t.y, mission: true, text: 'Next job: ' + m.name + '  (see the Boss, Skyline Tower)' }; }
    const m = MISSIONS[M.idx], s = m.steps[M.step]; if (!s || s.chat) return null; if (s.say) return { text: s.say, none: true, say: true };
    if (s.tail || s.chase) { const c = M.car, sd0 = stepD(m, s); if (sd0 && sd0 !== DIST.id) return { text: 'Go to ' + DISTS[sd0].name + ' (Metro station or highway ramp)', none: true }; if (!c) return { text: s.text, none: true }; const dd = Math.round(Math.hypot(c.x - P.x, c.y - P.y) / 10); return { x: c.x, y: c.y, enemy: !!s.chase, text: s.text + ' (' + dd + ' m' + (s.tail && M.contact ? ', ' + Math.max(0, Math.ceil(s.tail.secs - M.t)) + 's' : '') + ')', r: 30 }; }
    if (s.deliver) { if (INT) return { text: s.text, none: true }; if (false) return { text: 'Return to Downtown (Metro station or highway ramp) with the haul', none: true }; const t = zoneBy('tower'); return { x: t.x, y: t.y, text: s.text + ' ($' + P.haul + ')', r: 70 }; }
    if (s.travel) return { text: s.text + ' (' + (s.how || 'Metro or highway') + ')', none: true }; if (s.escape) return { text: s.text, none: true };
    const sd = stepD(m, s); if (sd && sd !== DIST.id) return { text: 'Go to ' + DISTS[sd].name + ' (Metro station or highway ramp)', none: true };
    if (INT) return { text: s.text, none: true };
    if (s.goto) return { x: s.goto.x, y: s.goto.y, text: s.text, r: s.goto.r }; if (s.car && M.car) return { x: M.car.x, y: M.car.y, text: s.text };
    if (s.kill) { let b = null, bd = 1e9; for (const f of foes) if (f.mission && f.hp > 0) { const d = Math.hypot(f.x - P.x, f.y - P.y); if (d < bd) { bd = d; b = f; } } return { x: b ? b.x : P.x, y: b ? b.y : P.y, text: s.text + ' (' + foes.filter(f => f.mission && f.hp > 0).length + ' left)', enemy: true }; }
    if (s.job) { let t = s.at ? zoneBy(s.at) : (s.job === 'chop' ? zoneBy('chop') : null); if (t) return { x: t.x, y: t.y, text: s.text, r: 50 }; let b = null, bd = 1e9; for (const j of jobs) if (j.type === s.job && clock >= j.until) { const d = Math.hypot(j.x - P.x, j.y - P.y); if (d < bd) { bd = d; b = j; } } return b ? { x: b.x, y: b.y, text: s.text + ' (' + Math.max(0, s.n - M.jobs) + ' to go)', r: 36 } : { text: s.text, none: true }; }
    return null;
  }

  // ------------------------------------------------------------------ busted, saving, shop
  function bust() {
    if (busted > 0) return; busted = 3.2; P.hp = 0; P.cause = stars() > 0 && copNear(300) ? 'BUSTED!' : 'KNOCKED OUT!'; if (P.veh) exitCar(true); blip(180, 0.6, 'sawtooth', 0.07, 0.4);
  }
  function respawnPlayer() {
    if (INT) { if (INT.back) { P.x = INT.back.x; P.y = INT.back.y; } INT = null; }
    if (false) { useDistrict('downtown'); cars = []; peds = []; items = []; flow = null; M.spawned = false; }
    const z = zoneBy(P.cause === 'BUSTED!' ? 'police' : 'hospital'); const fee = Math.min(P.cash, Math.max(20, Math.floor(P.cash * 0.1))); P.cash -= fee; P.x = z.x; P.y = z.y + 36; P.hp = 70; P.armor = 0; P.vx = P.vy = 0; heat = 0; lostT = 0; busted = 0; P.invul = 2;
    foes = foes.filter(f => f.fac !== 'cop' && !f.mission); bullets = []; cars = cars.filter(c => c.kind !== 'cop'); if (M.run) failMission('You were taken out.'); say(z.name + ': you were let go.   -$' + fee, '#ffb');
  }
  function save() { try { localStorage.setItem('wantedSave', JSON.stringify({ cash: P.cash, idx: M.idx, wp: P.wp.map(w => ({ own: w.own, ammo: w.ammo })), bag: P.bag, bank: P.bank, outfit: P.outfit, armor: P.armor, dayT, kills: P.kills, flags: P.flags, ver: 2 })); } catch (e) { /* storage blocked */ } }
  function loadSave() {
    try { const d = JSON.parse(localStorage.getItem('wantedSave') || 'null'); if (!d) return false; P.cash = d.cash; P.flags = d.flags || {}; syncRevenge(); if (d.ver !== 2) { delete P.flags.rev; delete P.flags.revAt; } applyFlags(); M.idx = d.ver === 2 ? clamp(d.idx | 0, 0, MISSIONS.length) : 0;
      let wp = (d.wp || []).map(w => ({ own: !!w.own, ammo: w.ammo | 0 })); if (wp.length === 4) wp.unshift({ own: true, ammo: 0 });   // older saves had no fists slot
      while (wp.length < 5) wp.push({ own: false, ammo: 0 }); wp[0] = { own: true, ammo: 0 }; for (let k = 1; k < 5; k++) wp[k].ammo = Math.min(wp[k].ammo, WEAPONS[k].max); P.wp = wp;
      if (Array.isArray(d.bag)) P.bag = d.bag.slice(0, 9).concat(new Array(Math.max(0, 9 - d.bag.length)).fill(null)); else { P.bag = new Array(9).fill(null); let n = 0; for (let k = 1; k < 5; k++) if (wp[k].own) P.bag[n++] = { t: 'gun', w: k }; }
      for (let k = 1; k < 5; k++) if (P.wp[k].own && !P.bag.some(b => b && b.t === 'gun' && b.w === k)) P.wp[k].own = false;
      P.armor = d.armor || 0; P.bank = d.bank || 0; P.outfit = (d.outfit | 0) % OUTFITS.length; dayT = d.dayT || 0.3; P.kills = d.kills || 0; P.w = 0; return true; } catch (e) { return false; }
  }

  // ------------------------------------------------------------------ fast travel: the Link light rail
  const FARE = 25;
  function startTravel(label, fn) { trans = { t: 0, dur: 1.5, label, fn, done: false }; }
  function arrive(id, x, y, a, keepCar) {
    INT = null; useDistrict('bay'); if (x < 0) x += WORLD; const car = keepCar ? P.veh : null;
    cars = car ? [car] : []; peds = []; foes = []; items = []; bullets = []; parts = []; floats = []; flow = null; flowT = 0; garageT = 0;
    P.x = x; P.y = y; P.vx = P.vy = 0; P.a = a; if (car) { car.x = x; car.y = y; car.a = a; } else P.veh = null;
    cam.x = x; cam.y = y; lostT = Math.max(lostT, 5); { const cs = M.run && MISSIONS[M.idx].steps[M.step]; if (cs && (cs.car || cs.kill)) M.spawned = false; } rampCd = 4;
    for (let k = 0; k < 30; k++) { spawnTraffic(); spawnPed(); spawnItem(); } computeFlow(); banner = { t: areaAt(x, y).name.toUpperCase(), sub: '', life: 2.4 }; curAreaId = areaAt(x, y).id;
  }
  function openTrain() { if (stars() > 0) { say('Cops are watching the platform. Lose them first.', '#ffb'); return; } state = S.TRAIN; shopMsg = ''; }
  function rideTo(k) {
    if (P.cash < FARE) { shopMsg = 'Need $' + FARE + ' for a ticket.'; return; } P.cash -= FARE; state = S.PLAY;
    startTravel('Riding the Link to ' + STOPN[k] + '...', () => { const z = STOPS[k]; arrive(null, z.x, z.y + 38, Math.PI / 2, false); });
  }
  function drawTrain() {
    ctx.fillStyle = 'rgba(8,6,20,.94)'; ctx.fillRect(0, 0, W, H); label('LINK LIGHT RAIL', W / 2, 80, 40, '#6fd0ff'); label('One line runs the length of the region. Ticket $' + FARE + '. Driving is free but the region is big.', W / 2, 112, 15, '#cdd');
    const here = (nearZone() || {}).stop; let n = 0; STOPS.forEach((z, k) => { if (k === here) return; button(STOPN[k] + '   $' + FARE, W / 2 - 330 + (n % 2) * 340, 140 + Math.floor(n / 2) * 50, 320, 42, () => rideTo(k), '#6fd0ff'); n++; });
    const y = 140 + Math.ceil(n / 2) * 50; label(shopMsg, W / 2, y + 14, 20, '#ffd23f'); button('CANCEL', W / 2 - 90, y + 30, 180, 48, () => { state = S.PLAY; }, '#ff8a5a');
  }
  function drawTrans() { const k = trans.t / trans.dur, a = clamp((k < 0.5 ? k : 1 - k) * 2.6, 0, 1); ctx.fillStyle = 'rgba(8,6,20,' + a + ')'; ctx.fillRect(0, 0, W, H); if (a > 0.6) label(trans.label, W / 2, H / 2, 28, '#fff'); }

  // ------------------------------------------------------------------ the Link light rail: a real station, a train that runs the line forever, and you get off at the right stop
  let STOPS = [], STOPN = [], STOPS_S = [], NS = 1; const DW = 10, RD = 14, SEG = DW + RD, TFARE = 15; let LOOP = SEG;
  function initStops() { STOPS = zones.filter(z => z.id === 'station').sort((a, b) => a.y - b.y); STOPS.forEach((z, k) => { z.stop = k; }); STOPN = STOPS.map(z => z.name.replace(/ Station$/, '')); STOPS_S = STOPN; NS = STOPS.length; LOOP = SEG * NS; }
  function trainAt() { const ph = clock % LOOP, seg = Math.floor(ph / SEG), w = ph - seg * SEG; return w < DW ? { at: seg, dwell: DW - w, to: (seg + 1) % NS, fpos: seg } : { at: -1, from: seg, to: (seg + 1) % NS, prog: (w - DW) / RD, eta: SEG - w, fpos: seg + (w - DW) / RD }; }
  const nextTrainIn = stop => { let d = stop * SEG - (clock % LOOP); if (d <= 0) d += LOOP; return d; };
  function boardTrain() {
    const tr = trainAt(); if (tr.at !== INT.stop) { say('No train here yet. The next one arrives in ' + Math.ceil(nextTrainIn(INT.stop)) + 's.', '#ffb'); return; }
    if (P.cash < TFARE) { say('Need $' + TFARE + ' for a ticket.', '#ffb'); return; } P.cash -= TFARE;
    const def = INTERIORS.train; INT = { id: 'train', stop: INT.stop, scroll: 0, def, solids: def.solids.map(q => Object.assign({}, q)), npcs: def.npcs.map(n => Object.assign({ a: 1.5, anim: rnd(0, 6), home: { x: n.x, y: n.y }, tx: n.x, ty: n.y, wt: 0 }, n)), back: null, rangeT: 0, targets: [], score: 0, tSpawn: 0, t: 0 };
    P.x = 350; P.y = 150; P.a = Math.PI / 2; P.vx = P.vy = 0; cam.x = def.w / 2; cam.y = def.h / 2; banner = { t: 'ALL ABOARD', sub: 'Next stop: ' + STOPN[(INT.stop + 1) % NS], life: 2 }; blip(300, 0.3, 'triangle', 0.05, 0.8);
  }
  function leaveTrain() {
    const tr = trainAt(); if (tr.at < 0) { say('The doors are closed. Wait for the next stop.', '#ffb'); return; }
    const z = STOPS[tr.at]; startTravel('Stepping off at ' + STOPN[tr.at] + '...', () => { arrive(null, z.x, z.y + 38, Math.PI / 2, false); });
  }
  function bossTalk() { openTalk('boss'); }
  // ------------------------------------------------------------------ conversations: your answers set flags that change prices, payouts, heat and even the missions
  const fl = () => P.flags, bossMul = () => 1 + 0.1 * clamp(fl().boss || 0, -3, 3);
  const lootPrice = () => fl().rusty === 'friend' ? 135 : fl().rusty === 'rival' ? 85 : LOOT;
  const pm = p => Math.round(p * (fl().bob === 'fan' ? 0.85 : fl().bob === 'angry' ? 1.2 : 1));
  const decayMul = () => (fl().kimB ? 1.5 : 1) * (curAreaId === 'redwood' ? (fl().pat === 'friend' ? 2 : fl().pat === 'foe' ? 0.3 : 1) : 1);
  const cutPct = () => clamp(50 + 5 * (fl().boss || 0), 30, 70), cutAmt = () => Math.round(P.haul * cutPct() / 100);
  const TALKSPOT = { shop: 'bob', heal: 'lee', sell: 'rusty', boss: 'boss', tips: 'kim', rtips: 'pat' };
  let talk = null;
  const icFor = id => { const d = IC[id], j = fl().jacob; if (id !== 'jvault') return d;
    if (j === 'spared') return Object.assign({}, d, { heat: 30, msg: 'Jacob keeps his eyes shut. The vault is open, quietly.' });
    if (j === 'deal') return Object.assign({}, d, { cash: 1000, heat: 0, msg: 'Jacob switched off the alarm. A quiet job.' });
    if (j === 'threat') return Object.assign({}, d, { cash: 1000, msg: 'Jacob already gave you his wallet. The vault is thin.' });
    return d; };
  function applyFlags() { const f = fl(); P.max = 100 + (f.lee ? 25 : 0); P.hp = Math.min(P.hp, P.max);
    const ts = INTERIORS.tower.spots, i = ts.findIndex(q => q.id === 'bsafe'), want = f.safeCode && !f.safeDone;
    if (want && i < 0) ts.push({ x: 600, y: 120, r: 42, id: 'bsafe', hold: 6, label: "Crack the Boss's safe" }); else if (!want && i >= 0) ts.splice(i, 1); }
  function syncRevenge() { for (let i = MISSIONS.length - 1; i >= 0; i--) if (MISSIONS[i].rev) MISSIONS.splice(i, 1);
    const f = P.flags; if (!f || !f.rev || !MISSIONS.length) return; const tw = MISSIONS[0].start;
    MISSIONS.splice(clamp(f.revAt | 0, 0, MISSIONS.length), 0, { rev: 1, fixed: 1, name: 'THE BOSS STRIKES BACK', start: tw, reward: 1500, after: () => { P.flags.rev = 2; }, steps: [
      { say: 'BOSS: My safe is empty. Only one man knew that code. You went through Jacob, did you not? Nobody robs me.' },
      { say: 'BOSS: My boys are waiting outside. Survive them, and maybe we can talk.' },
      { kill: { x: tw.x, y: tw.y + 150, list: ['thug', 'thug', 'thug', 'thug', 'brute'] }, text: "Survive the Boss's goons" } ] }); }
  function doHeal() { if (P.hp >= P.max) say('You are already healthy.'); else if (P.cash >= 50 || P.hp < 30) { const free = P.hp < 30; P.cash = Math.max(0, P.cash - (free ? 0 : 50)); P.hp = P.max; say('Patched up!' + (free ? ' (on the house)' : ' -$50'), '#7affd2'); blip(660, 0.25, 'triangle', 0.05, 1.5); } else say('Need $50.', '#ffb'); }
  function doSell() { let n = 0; for (let i = 0; i < P.bag.length; i++) { const b = P.bag[i]; if (b && b.t === 'loot') { n += b.n; P.bag[i] = null; } } if (!n) say('Rusty: Bring me something worth stealing.', '#ffd'); else { const lp = lootPrice(); P.cash += n * lp; say('Rusty: ' + n + ' item' + (n > 1 ? 's' : '') + ' for $' + n * lp + '. I never saw you.', '#7aff9a'); blip(800, 0.2, 'triangle', 0.05, 1.4); onJob('fence', n); } }
  const pay = n => { if (P.cash < n) { say('You need $' + n + '.', '#ffb'); return false; } P.cash -= n; return true; };
  const BYE = { t: 'Goodbye.', go: null };
  const DLG = {
    jacob: { who: 'Jacob', start: () => fl().jacob ? 'again' : 'wake', n: {
      wake: { t: '(Jacob sits bolt upright in bed.) Who... what?! Who are you? What are you doing in my house?!', c: [
        { t: 'Sorry, wrong house.', go: 'spared', fx: () => { fl().jacob = 'spared'; } },
        { t: 'The Boss sent me.', go: 'boss' },
        { t: 'Hand over your money. Now.', go: 'threat', fx: () => { fl().jacob = 'threat'; P.cash += 500; addHeat(36, true); say('+$500, but Jacob hit the panic button!', '#ffd23f'); } }] },
      spared: { t: 'Wrong house?! ...Fine. Close the door on your way out. I am going back to sleep and I did not see a thing.', c: [BYE] },
      threat: { t: 'Take it! Take it all, just do not hurt me! (He hands you $500 and slaps the panic button. Sirens start somewhere.)', c: [BYE] },
      boss: { t: 'The Boss?! That snake... What does he want this time?', c: [
        { t: 'Pay me and I walk away. ($2000)', go: 'deal', fx: () => { fl().jacob = 'deal'; P.cash += 2000; say('+$2000 from Jacob', '#7aff9a'); } },
        { t: 'Tell me about him. What is he hiding?', go: 'info', fx: () => { fl().jacob = 'info'; fl().safeCode = 1; applyFlags(); say('You learned the code to the Boss\'s safe.', '#ffd23f'); } },
        { t: 'No deal. Open the vault.', go: 'enemy', fx: () => { fl().jacob = 'enemy'; addHeat(36, true); } }] },
      deal: { t: 'Two thousand in cash, and you never saw me. Deal. I will even switch off the vault alarm myself.', c: [BYE] },
      info: { t: 'Ha! You are not his dog, are you? Listen: he keeps a safe in his tower, behind the sofa. The code is 4-1-9-9. The old fool never changed it. Take his money, not mine.', c: [BYE] },
      enemy: { t: '(He slams a silent alarm under the bed.) You will regret this, thug! The police are already on their way, and that vault is bolted tight now.', c: [BYE] },
      again: { t: () => ({ spared: 'You again? Take what you want. I am not looking.', deal: 'We have a deal. Take the vault and go.', info: 'Did the code work? Do not tell the Boss where you heard it.', enemy: 'Get out of my house!', threat: 'Please... I already gave you everything!' })[fl().jacob], c: [BYE] } } },
    boss: { who: 'The Boss', start: () => (M.run && MISSIONS[M.idx].steps[M.step] && MISSIONS[M.idx].steps[M.step].deliver) ? 'deliver' : M.run ? 'busy' : M.idx >= MISSIONS.length ? 'done' : (fl().jacob === 'deal' && !fl().bd && M.idx > 0) ? 'debrief' : 'offer', n: {
      deliver: { t: () => 'Let me see the bag. $' + P.haul + ' in dirty cash. Hand it over and I will take care of your share.', c: [
        { t: () => 'Hand it over. (' + cutPct() + '% = $' + cutAmt() + ')', fx: () => { const c = cutAmt(); P.cash += c; P.haul = 0; say('The Boss pays your cut: +$' + c, '#7aff9a'); nextStep(); }, go: null },
        { t: 'Skim some off the top. (risky)', fx: () => { const c = cutAmt(), h = P.haul; P.haul = 0; if (Math.random() < 0.5) { const x = Math.round(h * 0.2); P.cash += c + x; say('He did not notice. Cut +$' + c + ' and +$' + x + ' skimmed.', '#7aff9a'); } else { P.cash += Math.round(c / 2); fl().boss = (fl().boss || 0) - 2; say('He caught you skimming. Half cut only, and he will remember it.', '#ff9a9a'); } nextStep(); }, go: null },
        { t: 'Keep it all and walk. (betray him)', fx: () => { P.cash += P.haul; P.haul = 0; fl().boss = (fl().boss || 0) - 4; say('You kept the money. The Boss will not forget this.', '#ff9a9a'); failMission('You robbed the Boss.'); }, go: null },
        { t: 'Not yet.', go: null }] },
      busy: { t: () => pick(['Why are you still here? Finish the job.', 'The clock is ticking, rookie.']), c: [BYE] },
      done: { t: 'You run this town now. Enjoy it.', c: [{ t: 'Smooth things over ($400).', req: () => (fl().boss || 0) < 0, fx: () => { if (!pay(400)) return false; fl().boss++; say('The Boss trusts you a little more.', '#ffd23f'); return false; } }, BYE] },
      debrief: { t: 'Jacob has been quiet since your visit. Too quiet. Tell me, rookie. Did he pay you off?', c: [
        { t: 'No, he put up a fight.', fx: () => { fl().bd = 1; }, go: () => { if (Math.random() < 0.5) { fl().boss = (fl().boss || 0) - 3; P.cash = Math.max(0, P.cash - 500); return 'caught'; } return 'lied'; } },
        { t: 'Yes. Here is half. ($1000)', req: () => P.cash >= 1000, fx: () => { P.cash -= 1000; fl().boss = (fl().boss || 0) + 2; fl().bd = 1; }, go: 'honest' },
        { t: 'Yes, and I am keeping it.', fx: () => { fl().boss = (fl().boss || 0) - 2; fl().bd = 1; }, go: 'keep' }] },
      caught: { t: 'Liar. I have eyes in that house. That will cost you $500, and I will remember it.', go: 'offer', c: [{ t: 'Understood.', go: 'offer' }] },
      lied: { t: 'Hm. I believe you. For now. Let us talk work.', c: [{ t: 'Sure.', go: 'offer' }] },
      honest: { t: 'An honest thief. Rare. Your next payouts will be sweeter.', c: [{ t: 'Good.', go: 'offer' }] },
      keep: { t: 'Greedy... but at least you did not lie. You will earn less from me for a while.', c: [{ t: 'Fair.', go: 'offer' }] },
      offer: { t: () => { const m = MISSIONS[M.idx], b = fl().boss || 0, mood = fl().rev === 1 && m.rev ? 'We have a problem, rookie. ' : b >= 2 ? 'My best man! ' : b <= -2 ? 'You are on thin ice. ' : '';
          return mood + (m.rev ? 'Somebody emptied my safe. Face the music.' : 'Next job: ' + m.name + '. Pays $' + (m.fixed ? m.reward : Math.round(m.reward * bossMul())) + '.' + (MISSIONS[M.idx].haul ? ' Plus your cut of the haul. Bring the money back to me.' : '') + ' Interested?'); }, c: [
        { t: 'I am in.', fx: () => { startMission(); }, go: null },
        { t: 'I want a bigger cut.', req: () => !MISSIONS[M.idx].fixed, go: 'haggle' },
        { t: 'Smooth things over ($400).', req: () => (fl().boss || 0) < 0, fx: () => { if (!pay(400)) return false; fl().boss++; return false; } },
        { t: 'Not now.', go: null }] },
      haggle: { t: 'A bigger cut? Hm. You had better be worth it. What do you want?', c: [
        { t: '30% more, or I walk.', fx: () => { startMission(); if ((fl().boss || 0) >= 0) { M.mult = 1.3; fl().boss = (fl().boss || 0) - 1; say('The Boss grumbles: payout +30%.', '#ffd23f'); } else { M.mult = 0.8; say('He sneers. You are in no position to ask: payout -20%.', '#ff9a9a'); } }, go: null },
        { t: 'Fine, standard pay.', fx: () => { startMission(); }, go: null },
        { t: 'Never mind.', go: 'offer' }] } } },
    rusty: { who: 'Rusty', start: () => 'hi', n: {
      hi: { t: () => ({ friend: 'Partner! Good to see you. Loot goes for top dollar here.', rival: 'You. Still alive? Prices are what they are.' })[fl().rusty] || 'Welcome to Rusty\'s. I buy stolen goods, no questions asked. $' + lootPrice() + ' a piece.', c: [
        { t: () => 'Sell my loot ($' + lootPrice() + ' each).', fx: () => { doSell(); return false; } },
        { t: 'Let us be partners. ($300)', req: () => !fl().rusty, fx: () => { if (!pay(300)) return false; fl().rusty = 'friend'; }, go: 'friend' },
        { t: 'Your prices are robbery. I will go to the Harbor Gang.', req: () => !fl().rusty, fx: () => { fl().rusty = 'rival'; }, go: 'rival' },
        BYE] },
      friend: { t: 'Partners! I will pay $135 a piece from now on. And I hear things, friend.', c: [{ t: 'Good doing business.', go: 'hi' }] },
      rival: { t: 'Then go. And do not expect $110 from me anymore: $85 a piece, take it or leave it.', c: [{ t: 'Whatever.', go: 'hi' }] } } },
    kim: { who: 'Officer Kim', start: () => 'hi', n: {
      hi: { t: () => fl().kimB ? 'Quiet day. Everything is under control, as far as I can see.' : 'Neon Bay PD. Keep your nose clean, citizen.', c: [
        { t: 'Any advice?', fx: () => { say(pick(['Officer Kim: Cops only chase what they can see.', 'Officer Kim: Garage paint jobs wash away your wanted level.', 'Officer Kim: The safehouse is a great place to hide when it gets hot.', 'Officer Kim: Try the shooting range. Free ammo and easy cash.']), '#9ad0ff'); return false; } },
        { t: 'Slip him an envelope. ($300)', req: () => !fl().kimB, fx: () => { if (!pay(300)) return false; fl().kimB = 1; }, go: 'bribed' },
        { t: 'I know things about the Boss.', req: () => !fl().kimS, fx: () => { fl().kimS = 1; P.cash += 200; fl().boss = (fl().boss || 0) - 1; say('+$200 for the tip', '#7aff9a'); }, go: 'snitch' },
        BYE] },
      bribed: { t: '(He pockets the envelope.) I did not see a thing. Your heat will fade 50% faster, as long as I am on shift.', c: [{ t: 'Pleasure.', go: 'hi' }] },
      snitch: { t: 'Interesting. Here is $200. We will keep this between us... but he will find out someone talked.', c: [{ t: 'Fine.', go: 'hi' }] } } },
    lee: { who: 'Dr. Lee', start: () => 'hi', n: {
      hi: { t: () => fl().lee ? 'You look strong as an ox. How can I help?' : 'Neon General. What seems to be the trouble?', c: [
        { t: 'Patch me up. ($50)', fx: () => { doHeal(); return false; } },
        { t: 'Vitamin shot. (+25 max HP forever, $200)', req: () => !fl().lee, fx: () => { if (!pay(200)) return false; fl().lee = 1; applyFlags(); P.hp = P.max; say('Max HP is now ' + P.max + '!', '#7affd2'); }, go: 'vit' },
        { t: 'Heard any gossip?', go: 'gossip' }, BYE] },
      vit: { t: '(A needle. A lollipop.) Do not tell the medical board. You will feel stronger already.', c: [{ t: 'Thanks, Doc.', go: 'hi' }] },
      gossip: { t: 'Half my patients are bank guards. Also, the ranger up in the park does not like anyone with a wanted level. Befriend her and she will cover for you.', c: [{ t: 'Good to know.', go: 'hi' }] } } },
    bob: { who: 'Bang Bob', start: () => 'hi', n: {
      hi: { t: () => ({ fan: 'My favorite customer! Prices are 15% off, friend.', angry: 'Back to insult my guns? Prices are up 20%, pal.' })[fl().bob] || 'Bang & Co! Finest guns in Neon Bay. What can I get you?', c: [
        { t: 'Show me your guns.', fx: () => { state = S.SHOP; shopMsg = ''; } },
        { t: 'Let me buy you a drink. ($100)', req: () => !fl().bob, fx: () => { if (!pay(100)) return false; fl().bob = 'fan'; }, go: 'fan' },
        { t: 'Your guns are junk.', req: () => !fl().bob, fx: () => { fl().bob = 'angry'; }, go: 'angry' }, BYE] },
      fan: { t: 'Now THAT is service. From now on, 15% off for you!', c: [{ t: 'Cheers.', go: 'hi' }] },
      angry: { t: 'Junk?! Get out of my sight. Nobody insults Bang Bob. Your prices just went up 20%.', c: [{ t: 'Whatever.', go: 'hi' }] } } },
    pat: { who: 'Ranger Pat', start: () => 'hi', n: {
      hi: { t: () => ({ friend: 'A friend of the forest! Welcome back.', foe: 'I am watching you. One wrong move and I radio the police.' })[fl().pat] || 'Welcome to Redwood National Park. Stay on the trails and the bears will leave you alone.', c: [
        { t: 'Tell me about the park.', fx: () => { say(pick(['Ranger Pat: Fine park, quiet, almost no cops out here.', 'Ranger Pat: The lake is lovely. Please do not drive into it.']), '#9be09b'); return false; } },
        { t: 'I will protect these woods.', req: () => !fl().pat, fx: () => { fl().pat = 'friend'; }, go: 'friend' },
        { t: 'I am here to hunt bears.', req: () => !fl().pat, fx: () => { fl().pat = 'foe'; }, go: 'foe' }, BYE] },
      friend: { t: 'Wonderful! In that case, I will look the other way. Your heat cools twice as fast in the park.', c: [{ t: 'Thanks.', go: 'hi' }] },
      foe: { t: '...You had better not. I will call it in. Your heat lingers longer in the park now.', c: [{ t: 'Relax.', go: 'hi' }] } } },
    prisoner: { who: 'Prisoner', start: () => fl().pris ? 'free' : 'hi', n: {
      hi: { t: 'Psst. Hey. I got caught with a bag of jewels. The cops never found my stash. Post my bail and I will tell you where it is.', c: [
        { t: 'Post his bail. ($300)', fx: () => { if (!pay(300)) return false; fl().pris = 1; for (let k = 0; k < 3; k++) addStack('loot'); say('You got 3 loot from the stash!', '#ffd23f'); }, go: 'thanks' },
        { t: 'Not my problem.', go: null }] },
      thanks: { t: 'You are a lifesaver! The stash was under a bench in the park. Take it all. (3 loot added to your backpack.)', c: [BYE] },
      free: { t: '(He winks through the bars.) Thanks again, friend.', c: [BYE] } } } };
  const talkNode = () => DLG[talk.id].n[talk.key], talkVal = v => typeof v === 'function' ? v() : v;
  const talkChoices = () => talkNode().c.filter(c => !c.req || c.req());
  const talkNpc = () => INT ? INT.npcs.find(n => n.proxy && Math.hypot(n.x - P.x, n.y - P.y) < 80) : null;
  function openTalk(id) { const d = DLG[id]; const npc = INT && INT.npcs.find(n => n.talk === id || n.name === d.who); talk = { id, key: d.start(), who: d.who, look: npc ? { shirt: npc.shirt, hair: npc.hair, hat: npc.hat, badge: npc.badge, band: npc.band } : { shirt: '#888', hair: '#222' } }; state = S.TALK; hold = null; blip(560, 0.08, 'triangle', 0.04, 1.2); }
  function chooseTalk(i) { if (state !== S.TALK) return; const c = talkChoices()[i]; if (!c) return; let go = c.go, r;
    if (c.fx) r = c.fx(); if (r === false) return; if (state !== S.TALK) return; if (typeof go === 'function') go = go();
    if (go === undefined) go = 'hi'; if (go === null || !DLG[talk.id].n[go]) { state = S.PLAY; talk = null; save(); } else talk.key = go; blip(620, 0.05, 'triangle', 0.04, 1.2); }
  function drawTalk() {
    ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(0, 0, W, H); const nd = talkNode(), ch = talkChoices(); ctx.font = '20px ' + FONT;
    const words = talkVal(nd.t).split(' '), lines = []; let ln = ''; for (const w of words) { const t = ln + w + ' '; if (ctx.measureText(t).width > 700 && ln) { lines.push(ln); ln = w + ' '; } else ln = t; } lines.push(ln);
    const ph = 62 + lines.length * 26 + 10 + ch.length * 46 + 8, top = H - 14 - ph; rrect(30, top, W - 60, ph, 16, 'rgba(14,10,28,.96)', '#ffd23f', 3);
    ctx.save(); ctx.translate(100, top + 100); ctx.scale(4.2, 4.2); drawPerson(0, 0, Math.PI / 2, { shirt: talk.look.shirt, skin: '#e8c39a', hair: talk.look.hair, hat: talk.look.hat, badge: talk.look.badge, band: talk.look.band, r: 10, walk: 0 }); ctx.restore();
    label(talk.who, 180, top + 36, 22, '#ffd23f', 'left'); ctx.font = '20px ' + FONT; ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; lines.forEach((l, k) => ctx.fillText(l, 180, top + 66 + k * 26));
    let y = top + 62 + lines.length * 26 + 14; ch.forEach((c, k) => { button((k + 1) + '. ' + talkVal(c.t), 180, y, 720, 38, () => chooseTalk(k), '#ffe3a8'); y += 46; });
    label('Press 1-' + ch.length + ' or click · Esc to leave', W - 60, top - 8, 13, '#ccd', 'right');
  }
  function drawMetroTrain() {
    const tr = trainAt(), st = INT.stop, TW = 560, cx = (640 - TW) / 2; let x = null, open = false;
    if (tr.at === st) { x = cx; open = true; } else if (tr.at < 0 && tr.from === st) { const k = tr.prog * RD; if (k < 3) x = cx + (k / 3) * 680; } else if (tr.at < 0 && tr.to === st) { const k = RD - tr.prog * RD; if (k < 3) x = cx - (k / 3) * 680; }
    if (x === null) return; ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x + 4, 20, TW, 82); rrect(x, 14, TW, 82, 12, '#d6dce6', '#4a5568', 3); ctx.fillStyle = '#e84a4a'; ctx.fillRect(x + 6, 56, TW - 12, 6);
    for (let k = 0; k < 8; k++) { const wx = x + 16 + k * 68; if (Math.abs(wx + 22 - (x + TW / 2)) < 50) { ctx.fillStyle = open ? '#2a3340' : '#9fd8ff'; ctx.fillRect(wx, 24, 44, 28); ctx.fillStyle = open ? '#ffe08a' : '#4a5568'; ctx.fillRect(wx + (open ? 4 : 20), 24, open ? 36 : 4, 28); } else { ctx.fillStyle = '#9fd8ff'; ctx.fillRect(wx, 24, 44, 28); } }
    ctx.fillStyle = Math.floor(time * 3) % 2 ? '#ffd23f' : '#777'; ctx.beginPath(); ctx.arc(x + 14, 78, 5, 0, TAU); ctx.arc(x + TW - 14, 78, 5, 0, TAU); ctx.fill();
  }
  function drawTrainWindows() { const d = INT.def; ctx.fillStyle = '#1b2a4a'; ctx.fillRect(0, -30, d.w, 26); for (let k = -1; k < 6; k++) { const bx = k * 160 - ((INT.scroll || 0) % 160), h = 10 + ((k + 9) * 37) % 14; ctx.fillStyle = '#35466e'; ctx.fillRect(bx, -4 - h, 70, h); ctx.fillStyle = '#ffe08a'; ctx.fillRect(bx + 10, -4 - h + 4, 6, 4); ctx.fillRect(bx + 30, -4 - h + 4, 6, 4); } }
  function drawMetroHud() {
    const tr = trainAt(), px = 10, py = 128, rowH = 17, hgt = 58 + NS * rowH + 14, lx = px + 24, y0 = py + 42; rrect(px, py, 214, hgt, 12, 'rgba(12,8,24,.8)', '#ffffff30', 2); label('LINK LIGHT RAIL', px + 107, py + 20, 13, '#6fd0ff');
    ctx.strokeStyle = '#6fd0ff66'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(lx, y0); ctx.lineTo(lx, y0 + (NS - 1) * rowH); ctx.stroke();
    STOPN.forEach((n, k) => { const y = y0 + k * rowH, here = INT.stop === k; ctx.fillStyle = here ? '#ffd23f' : '#fff'; ctx.beginPath(); ctx.arc(lx, y, here ? 6 : 4, 0, TAU); ctx.fill(); label(n, lx + 14, y + 4, 11, here ? '#ffd23f' : '#cdd', 'left'); });
    ctx.fillStyle = '#ff5a5a'; ctx.beginPath(); ctx.arc(lx, y0 + Math.min(tr.fpos, NS - 1) * rowH, 6, 0, TAU); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    const txt = INT.id === 'metro' ? (tr.at === INT.stop ? 'Train boarding! ' + Math.ceil(tr.dwell) + 's' : 'Next train in ' + Math.ceil(nextTrainIn(INT.stop)) + 's') : (tr.at >= 0 ? 'Stopped: ' + STOPN[tr.at] : 'Next: ' + STOPN[tr.to] + ' in ' + Math.ceil(tr.eta) + 's'); label(txt, px + 107, py + hgt - 12, 13, '#fff');
  }

  // ------------------------------------------------------------------ crimes you can pull off (hold E): graffiti, break-ins, ATMs, robberies, chop shop
  const JOBDEF = { tag: { need: 2.2, label: 'Spray a tag' }, atm: { need: 2.6, label: 'Crack the ATM' }, burgle: { need: 4, label: 'Break in' } };
  const TAGC = ['#ff4a8a', '#4ad0ff', '#ffd23f', '#7aff6a', '#c07aff'], IC = { jewel: { cash: 700, heat: 36, cd: 420, msg: 'The case is smashed! ALARM!' }, rob: { cash: 1200, heat: 58, cd: 600, msg: 'Cash in the bag! ALARM!' }, vault: { cash: 2200, heat: 36, cd: 600, loot: 2, msg: 'The vault is open! Grab it all!' }, painting: { cash: 450, heat: 14, cd: 420, msg: 'Nice painting. It fits under your coat.' }, jvault: { cash: 3000, heat: 58, cd: 600, loot: 3, msg: "Jacob's vault is open! RUN!" }, jpainting: { cash: 600, heat: 14, cd: 420, msg: 'Jacob will miss that painting.' }, bsafe: { cash: 2500, heat: 30, cd: 1e9, msg: "The Boss's safe is empty. He is going to be furious." } };
  let showMap = false, mapMode = 'world', hold = null, crimeCd = {}, chopT = 0; const ck = id => id + '@' + ((INT && INT.zk) || ''); const LOOT = 110;
  function onJob(type, n) { if (!M.run) return; const st = MISSIONS[M.idx].steps[M.step]; if (st && st.job === type && (!st.at || (INT && INT.zk === st.at))) M.jobs += (n || 1); }
  function holdTarget() {
    if (P.veh || busted > 0 || trans) return null;
    if (INT) { for (const sp of INT.def.spots) if (sp.hold && clock >= (crimeCd[ck(sp.id)] || 0) && Math.hypot(sp.x - P.x, sp.y - P.y) < sp.r) return { kind: 'int', id: sp.id, need: sp.hold * (sp.id === 'jvault' && fl().jacob === 'enemy' ? 1.5 : 1), label: sp.label, ref: sp }; return null; }
    let best = null, bd = 44; for (const j of jobs) { if (clock < j.until) continue; const d = Math.hypot(j.x - P.x, j.y - P.y); if (d < bd) { bd = d; best = j; } }
    if (!best) return null; const jd = JOBDEF[best.type]; return { kind: 'job', id: best.type, need: jd.need * (best.rich ? 1.4 : 1), label: jd.label + (best.type === 'burgle' ? (best.rich ? ' (mansion)' : ' (house)') : ''), ref: best };
  }
  function holdUpdate(dt) {
    const t = holdTarget(); if (!t || !inp.hold) { hold = null; return; }
    if (!hold || hold.ref !== t.ref) hold = { ref: t.ref, t: 0, need: t.need, id: t.id, kind: t.kind, label: t.label };
    hold.t += dt; if (Math.random() < dt * 14) puff(P.x + Math.cos(P.a) * 16, P.y + Math.sin(P.a) * 16, t.id === 'tag' ? TAGC[(Math.random() * 5) | 0] : '#ccc', 1, 50, 0.4);
    if (hold.t >= hold.need) { const h = hold; hold = null; finishCrime(h); }
  }
  const earn = v => { if (M.run && MISSIONS[M.idx].haul) P.haul += v; else P.cash += v; };
  function finishCrime(h) {
    const id = h.id, J = h.ref; blip(520, 0.12, 'triangle', 0.05, 1.3); scarePeds(P.x, P.y, 220);
    if (h.kind === 'job') {
      J.until = clock + (id === 'tag' ? 240 : id === 'atm' ? 300 : 420);
      if (id === 'tag') { P.cash += 25; floater(P.x, P.y - 18, '+$25 street cred', '#ffb36b'); addHeat(7); }
      else if (id === 'atm') { const v = rint(140, 280); earn(v); floater(P.x, P.y - 18, '+$' + v, '#7aff9a'); say('ATM cracked! The alarm is ringing.', '#ffd23f'); addHeat(10, true); }
      else if (id === 'burgle') { const v = J.rich ? rint(250, 500) : rint(70, 170); earn(v); let got = 0; for (let k = 0; k < (J.rich ? 2 : 1); k++) if (addStack('loot')) got++; floater(P.x, P.y - 18, '+$' + v, '#7aff9a'); say(got ? 'You grabbed $' + v + ' and some loot. Sell it at Rusty\'s Pawn in Port Rusty.' : 'You grabbed $' + v + ' but your backpack is full of loot.', '#ffd23f');
        if (Math.random() < (J.rich ? 0.6 : 0.35)) { say('ALARM! A neighbor called the police.', '#ff8a8a'); addHeat(26, true); } else addHeat(8); }
      onJob(id);
    } else {
      const d = icFor(id); crimeCd[ck(id)] = clock + d.cd; earn(d.cash); for (let k = 0; k < (d.loot || 0); k++) addStack('loot'); floater(P.x, P.y - 18, '+$' + d.cash + (M.run && MISSIONS[M.idx].haul ? ' (haul)' : ''), '#7aff9a'); say(d.msg, '#ffd23f'); addHeat(d.heat, true); shake = 8; blip(300, 0.4, 'sawtooth', 0.05, 1.5); onJob(id);
      if (id === 'bsafe') { const f = fl(); f.safeDone = 1; f.rev = 1; f.revAt = M.run ? M.idx + 1 : M.idx; syncRevenge(); applyFlags(); }
    }
  }
  function chopCheck(dt) {
    const z = zoneBy('chop'); if (!z || !P.veh) { chopT = 0; return; } const c = P.veh;
    if (Math.hypot(c.x - z.x, c.y - z.y) < z.r && Math.abs(c.v) < 90) { chopT += dt; if (chopT > 0.9) { chopT = 0; const pay = { sedan: 140, hatch: 110, van: 190, taxi: 160, sports: 420 }[c.m]; if (!pay) { say('The chop shop will not touch a police car.', '#ffb'); chopT = -3; return; } const v = Math.round(pay * (0.5 + 0.5 * c.hp / c.max) / 10) * 10; exitCar(true); cars = cars.filter(q => q !== c); if (M.car === c) M.car = null; P.cash += v; floater(P.x, P.y - 20, '+$' + v, '#7aff9a'); say('Chop shop: the ' + c.m + ' sold for $' + v + '.', '#7aff9a'); blip(700, 0.2, 'triangle', 0.05, 1.4); onJob('chop'); } } else chopT = 0;
  }
  function drawJobs() {
    const x0 = cam.x - W / 2 / cam.z - 30, x1 = cam.x + W / 2 / cam.z + 30, y0 = cam.y - H / 2 / cam.z - 30, y1 = cam.y + H / 2 / cam.z + 30, ms = M.run ? MISSIONS[M.idx].steps[M.step] : null;
    for (const j of jobs) { if (j.x < x0 || j.x > x1 || j.y < y0 || j.y > y1) continue; const ready = clock >= j.until, p = 0.5 + 0.5 * Math.sin(time * 4 + j.x), want = ms && ms.job === j.type && ready;
      if (want) { ctx.globalAlpha = 0.25 + p * 0.2; ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(j.x, j.y - 6, 30, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
      if (j.type === 'tag') { if (ready) { ctx.globalAlpha = 0.6 + p * 0.3; ctx.strokeStyle = '#ff9a3a'; ctx.lineWidth = 3; ctx.setLineDash([6, 5]); ctx.strokeRect(j.x - 18, j.y - 17, 36, 15); ctx.setLineDash([]); ctx.globalAlpha = 1; } else { ctx.strokeStyle = TAGC[j.col || 0]; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(j.x - 15, j.y - 7); ctx.bezierCurveTo(j.x - 7, j.y - 17, j.x + 1, j.y, j.x + 15, j.y - 12); ctx.stroke(); ctx.lineCap = 'butt'; } }
      else if (j.type === 'atm') { ctx.fillStyle = '#2a3a4a'; ctx.fillRect(j.x - 8, j.y - 16, 16, 15); ctx.fillStyle = ready ? '#7affd2' : '#555'; ctx.fillRect(j.x - 5, j.y - 13, 10, 6); if (ready) { ctx.globalAlpha = 0.5 + p * 0.4; ctx.strokeStyle = '#7affd2'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(j.x, j.y - 8, 14, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; } }
      else if (j.type === 'burgle') { if (ready) { ctx.globalAlpha = 0.5 + p * 0.4; ctx.strokeStyle = j.rich ? '#ffd23f' : '#ff7ab8'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(j.x, j.y - 5, 13 + p * 2, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; } else { ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.arc(j.x, j.y - 5, 6, 0, TAU); ctx.fill(); } }
    }
  }
  const TCOL = { bld: '#8a8794', park: '#4f9a52', plaza: '#b9aa86', lot: '#6b6f7a', dock: '#8a6c44', arena: '#7a7c86', water: '#2b7dc2', house: '#7fbf72', estate: '#58a06a', ware: '#8a847c', wild: '#4f8a46', farm: '#c8b366', forest: '#2f6a36', meadow: '#7fb868', peak: '#b9bcc4' };
  function drawFullMap() { if (mapMode === 'local') drawLocalMap(); else drawWorldMap(); }
  function drawLocalMap() {
    ctx.fillStyle = 'rgba(8,6,20,.95)'; ctx.fillRect(0, 0, W, H); const sc = (H - 130) / (14 * B), ox = W / 2, oy = 72 + (H - 130) / 2;
    label(areaAt(P.x, P.y).name.toUpperCase(), W / 2, 44, 28, '#ffd23f'); label('Z: whole region   ·   M or Esc: close', W / 2, H - 24, 14, '#aab');
    ctx.save(); ctx.beginPath(); ctx.rect(30, 66, W - 60, H - 118); ctx.clip(); ctx.translate(ox, oy); ctx.scale(sc, sc); ctx.translate(-P.x, -P.y); ctx.fillStyle = '#3a3d47'; ctx.fillRect(P.x - 4000, P.y - 4000, 8000, 8000);
    const hw = W / 2 / sc, hh2 = (H - 130) / 2 / sc, i0 = clamp(Math.floor((P.x - hw) / B), 0, NX - 1), i1 = clamp(Math.floor((P.x + hw) / B), 0, NX - 1), j0 = clamp(Math.floor((P.y - hh2) / B), 0, NY - 1), j1 = clamp(Math.floor((P.y + hh2) / B), 0, NY - 1);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const c = cells[i][j]; ctx.fillStyle = TCOL[c.type] || '#777'; ctx.fillRect(c.x, c.y, c.w, c.h); }
    const r = 1 / sc; for (const j of jobs) if (clock >= j.until && Math.abs(j.x - P.x) < hw && Math.abs(j.y - P.y) < hh2) { ctx.fillStyle = j.type === 'burgle' ? '#ff7ab8' : j.type === 'atm' ? '#7affd2' : '#ff9a3a'; ctx.fillRect(j.x - 2 * r, j.y - 2 * r, 4 * r, 4 * r); }
    ctx.textAlign = 'center'; for (const z of zones) { if (Math.abs(z.x - P.x) > hw || Math.abs(z.y - P.y) > hh2) continue; ctx.fillStyle = z.col; ctx.beginPath(); ctx.arc(z.x, z.y, 7 * r, 0, TAU); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5 * r; ctx.stroke(); ctx.font = 'bold ' + 11 * r + 'px ' + FONT; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3 * r; ctx.strokeText(z.name, z.x, z.y - 11 * r); ctx.fillText(z.name, z.x, z.y - 11 * r); }
    for (const c of cars) if (c.kind === 'cop' && !c.dead) { ctx.fillStyle = Math.floor(time * 4) % 2 ? '#ff4a4a' : '#4a7aff'; ctx.beginPath(); ctx.arc(c.x, c.y, 5 * r, 0, TAU); ctx.fill(); }
    const o = curObjective(); if (o && !o.none && !o.enemy) { ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2 * r; ctx.beginPath(); ctx.arc(o.x, o.y, 9 * r, 0, TAU); ctx.fill(); ctx.stroke(); }
    ctx.translate(P.x, P.y); ctx.rotate(P.a); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2 * r; ctx.beginPath(); ctx.moveTo(11 * r, 0); ctx.lineTo(-7 * r, -7 * r); ctx.lineTo(-3 * r, 0); ctx.lineTo(-7 * r, 7 * r); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  // ------------------------------------------------------------------ the region map (press M): the whole Greater Neon Bay on one screen
  function drawWorldMap() {
    ctx.fillStyle = '#0a0816'; ctx.fillRect(0, 0, W, H); label('GREATER NEON BAY', W / 2, 36, 26, '#ffd23f');
    const s = 6.9, ox = Math.round((W - NX * s) / 2), oy = 54, mx = i => ox + i * s, my = j => oy + j * s;
    for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) { ctx.fillStyle = TCOL[cells[i][j].type] || '#777'; ctx.fillRect(mx(i), my(j), s + 0.6, s + 0.6); }
    // freeways and bridges
    ctx.lineCap = 'round'; for (let i = 1; i < NX; i++) for (let j = 1; j < NY; j++) { const b = DIST.road[i * (NY + 1) + j]; if (b & 4) { ctx.strokeStyle = '#2a2d36'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(mx(i), my(j)); ctx.lineTo(mx(i + 1), my(j)); ctx.stroke(); ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 1.6; ctx.stroke(); } if (b & 8) { ctx.strokeStyle = '#2a2d36'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(mx(i), my(j)); ctx.lineTo(mx(i), my(j + 1)); ctx.stroke(); ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 1.6; ctx.stroke(); } }
    ctx.strokeStyle = '#b07aff'; ctx.lineWidth = 2; ctx.setLineDash([3, 3]); ctx.beginPath(); STOPS.forEach((z, k) => k ? ctx.lineTo(ox + z.x / B * s, oy + z.y / B * s) : ctx.moveTo(ox + z.x / B * s, oy + z.y / B * s)); ctx.stroke(); ctx.setLineDash([]); ctx.lineCap = 'butt';
    for (const z of STOPS) { ctx.fillStyle = '#fff'; ctx.strokeStyle = '#b07aff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(ox + z.x / B * s, oy + z.y / B * s, 2.6, 0, TAU); ctx.fill(); ctx.stroke(); }
    const tz = zoneBy('tower'); ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.save(); ctx.translate(ox + tz.x / B * s, oy + tz.y / B * s); starPath(0, 0, 5); ctx.fill(); ctx.stroke(); ctx.restore();
    for (const l of DIST.bay.labels) { ctx.font = 'bold 9px ' + FONT; ctx.textAlign = 'center'; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.lineWidth = 3; ctx.strokeText(l.name, mx(l.i + 0.5), my(l.j + 0.5) + 3); ctx.fillStyle = '#fff'; ctx.fillText(l.name, mx(l.i + 0.5), my(l.j + 0.5) + 3); }
    for (const [t, i, j, c] of [['PUGET SOUND', 10.5, 20, '#bfe3ff'], ['LAKE WASH.', 32.5, 22, '#bfe3ff'], ['CASCADES', 55, 14, '#fff'], ['REDWOOD NP', 3, 50, '#d8ffd0']]) { ctx.font = 'italic bold 9px ' + FONT; ctx.textAlign = 'center'; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 3; ctx.strokeText(t, mx(i), my(j)); ctx.fillStyle = c; ctx.fillText(t, mx(i), my(j)); }
    ctx.strokeStyle = '#ffffff55'; ctx.lineWidth = 1.5; ctx.strokeRect(ox - 1, oy - 1, NX * s + 2, NY * s + 2);
    const yp = { x: ox + P.x / B * s, y: oy + P.y / B * s }, o = curObjective();
    if (o && !o.none && !o.enemy && o.x !== undefined) { const q = { x: ox + o.x / B * s, y: oy + o.y / B * s }; ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(q.x, q.y, 5 + Math.sin(time * 6) * 1.2, 0, TAU); ctx.fill(); ctx.stroke(); }
    ctx.save(); ctx.translate(yp.x, yp.y); ctx.rotate(P.a); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-5, -5); ctx.lineTo(-2, 0); ctx.lineTo(-5, 5); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 6); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(yp.x, yp.y, 9, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
    rrect(16, 70, 190, 176, 12, 'rgba(255,255,255,.07)'); label('LEGEND', 111, 94, 13, '#ffd23f'); const lg = [['#fff', 'You'], ['#ffd23f', 'Objective / Boss tower'], ['#b07aff', 'Link light rail'], ['#ffd23f', 'Freeway / bridge'], ['#2b7dc2', 'Water'], ['#2f6a36', 'Forest, farm, park']]; lg.forEach((q, k) => { ctx.fillStyle = q[0]; ctx.fillRect(28, 106 + k * 22, 14, 7); label(q[1], 50, 114 + k * 22, 11, '#dde', 'left'); });
    rrect(W - 206, 70, 190, 176, 12, 'rgba(255,255,255,.07)'); label('YOU ARE IN', W - 111, 94, 12, '#aab'); label(areaAt(P.x, P.y).name, W - 111, 116, 14, '#fff'); label('OBJECTIVE', W - 111, 150, 12, '#aab'); ctx.font = '12px ' + FONT; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd23f'; wrapC(o ? o.text : 'None', W - 111, 170, 172, 15);
    label('Z: zoom into your neighbourhood   ·   M or Esc: close', W / 2, H - 20, 14, '#aab');
  }
  function wrapC(t, x, y, mw, lh) { const words = t.split(' '); let line = ''; for (const w of words) { const test = line + w + ' '; if (ctx.measureText(test).width > mw && line) { ctx.fillText(line, x, y); line = w + ' '; y += lh; } else line = test; } ctx.fillText(line, x, y); }
  function drawHold() { if (!hold) return; rrect(W / 2 - 120, H - 138, 240, 38, 10, 'rgba(12,8,24,.88)', '#ff9a3a', 2); ctx.fillStyle = '#ff9a3a'; ctx.fillRect(W / 2 - 112, H - 112, 224 * clamp(hold.t / hold.need, 0, 1), 8); label(hold.label, W / 2, H - 121, 13, '#fff'); }

  // ------------------------------------------------------------------ buildings you can walk into (the world pauses while you are inside)
  const OUTFITS = ['#ff7a2a', '#3ac9c9', '#b07be8', '#6fcf7c', '#ff5a8a', '#f2c14e', '#ffffff', '#2f2f3a'];
  const ENTER = { police: 1, hospital: 1, gun: 1, safe: 1, bank: 1, mall: 1, fence: 1, manor: 1, station: 1, tower: 1, jacob: 1, ranger: 1 };
  const INTERIORS = {
    gun: { name: 'BANG & CO', w: 640, h: 440, floor: ['#8a6a4a', '#7e5f42'], wall: '#3a2a20', door: { x: 320, y: 420 },
      solids: [{ x: 190, y: 100, w: 260, h: 36, kind: 'counter' }, { x: 30, y: 12, w: 580, h: 24, kind: 'rack' }, { x: 80, y: 250, w: 100, h: 46, kind: 'case' }, { x: 460, y: 250, w: 100, h: 46, kind: 'case' }, { x: 270, y: 310, w: 100, h: 46, kind: 'case' }, { x: 12, y: 110, w: 24, h: 200, kind: 'shelf' }, { x: 604, y: 110, w: 24, h: 200, kind: 'shelf' }],
      npcs: [{ x: 320, y: 70, shirt: '#d9863a', hat: '#222', name: 'Bang Bob' }], spots: [{ x: 320, y: 170, r: 46, id: 'shop', label: 'Talk to Bang Bob' }] },
    hospital: { name: 'NEON GENERAL HOSPITAL', w: 640, h: 460, floor: ['#e6eef2', '#d8e4ea'], wall: '#7a9aa8', door: { x: 320, y: 440 },
      solids: [{ x: 190, y: 110, w: 260, h: 34, kind: 'desk' }, { x: 40, y: 250, w: 74, h: 46, kind: 'bed' }, { x: 150, y: 250, w: 74, h: 46, kind: 'bed' }, { x: 416, y: 250, w: 74, h: 46, kind: 'bed' }, { x: 526, y: 250, w: 74, h: 46, kind: 'bed' }, { x: 24, y: 24, w: 34, h: 34, kind: 'plant' }, { x: 582, y: 24, w: 34, h: 34, kind: 'plant' }, { x: 300, y: 330, w: 40, h: 40, kind: 'plant' }],
      npcs: [{ x: 320, y: 80, shirt: '#ffffff', hair: '#5a3a1e', name: 'Dr. Lee' }], spots: [{ x: 320, y: 178, r: 46, id: 'heal', label: 'Talk to Dr. Lee' }] },
    police: { name: 'NEON BAY POLICE HQ', w: 720, h: 480, floor: ['#9ea6b6', '#929aac'], wall: '#2a3350', door: { x: 360, y: 460 },
      solids: [{ x: 240, y: 130, w: 230, h: 34, kind: 'desk' }, { x: 540, y: 40, w: 160, h: 170, kind: 'cell' }, { x: 40, y: 20, w: 60, h: 14, kind: 'poster' }, { x: 130, y: 20, w: 60, h: 14, kind: 'poster' }, { x: 24, y: 130, w: 40, h: 40, kind: 'plant' }, { x: 330, y: 330, w: 70, h: 30, kind: 'bench' }, { x: 480, y: 330, w: 70, h: 30, kind: 'bench' }],
      lane: { x: 30, y: 300, w: 290, h: 150 }, npcs: [{ x: 355, y: 95, shirt: '#2f5fb0', hat: '#1f3f8a', badge: true, name: 'Officer Kim' }, { x: 620, y: 150, shirt: '#d9702e', band: '#222', name: 'Prisoner', talk: 'prisoner', proxy: 1 }],
      spots: [{ x: 355, y: 200, r: 44, id: 'tips', label: 'Talk to Officer Kim' }, { x: 160, y: 250, r: 46, id: 'range', label: 'Shooting range ($10)' }] },
    safe: { name: 'YOUR SAFEHOUSE', w: 560, h: 400, floor: ['#8a7098', '#7e6590'], wall: '#3a2a50', door: { x: 280, y: 380 },
      solids: [{ x: 30, y: 40, w: 96, h: 58, kind: 'bed', col: '#b98aff' }, { x: 250, y: 56, w: 130, h: 46, kind: 'sofa' }, { x: 275, y: 14, w: 80, h: 16, kind: 'tv' }, { x: 430, y: 30, w: 110, h: 42, kind: 'counter' }, { x: 230, y: 230, w: 80, h: 56, kind: 'table' }, { x: 480, y: 200, w: 54, h: 110, kind: 'wardrobe' }],
      npcs: [], spots: [{ x: 90, y: 138, r: 44, id: 'sleep', label: 'Sleep & save game' }, { x: 436, y: 255, r: 44, id: 'outfit', label: 'Change outfit (free)' }] },
    bank: { name: 'NEON BANK', w: 760, h: 520, floor: ['#d9d2c0', '#cdc5b0'], wall: '#5a4a28', door: { x: 380, y: 500 },
      solids: [{ x: 250, y: 120, w: 260, h: 40, kind: 'counter' }, { x: 320, y: 14, w: 120, h: 28, kind: 'vault' }, { x: 110, y: 310, w: 110, h: 32, kind: 'bench' }, { x: 540, y: 310, w: 110, h: 32, kind: 'bench' }, { x: 24, y: 24, w: 36, h: 36, kind: 'plant' }, { x: 700, y: 24, w: 36, h: 36, kind: 'plant' }, { x: 340, y: 340, w: 80, h: 80, kind: 'fountain' }],
      npcs: [{ x: 320, y: 92, shirt: '#2a4a7a', hair: '#222', name: 'Teller' }, { x: 440, y: 92, shirt: '#7a2a4a', hair: '#c9a14a', name: 'Teller' }, { x: 120, y: 160, shirt: '#333', hat: '#222', name: 'Guard' }], spots: [{ x: 380, y: 200, r: 50, id: 'bank', label: 'Bank: deposit / withdraw' }, { x: 520, y: 200, r: 44, id: 'rob', hold: 5, label: 'Hold up the teller' }] },
    fence: { name: "RUSTY'S PAWN", w: 560, h: 380, floor: ['#9a8a6a', '#8e7e5e'], wall: '#3a2e20', door: { x: 280, y: 360 },
      solids: [{ x: 150, y: 80, w: 260, h: 36, kind: 'counter' }, { x: 24, y: 30, w: 24, h: 150, kind: 'shelf' }, { x: 512, y: 30, w: 24, h: 150, kind: 'shelf' }, { x: 70, y: 240, w: 90, h: 40, kind: 'case' }, { x: 400, y: 240, w: 90, h: 40, kind: 'case' }],
      npcs: [{ x: 280, y: 54, shirt: '#7a5a2a', hat: '#222', name: 'Rusty' }], spots: [{ x: 280, y: 160, r: 46, id: 'sell', label: 'Talk to Rusty' }] },
    ranger: { name: 'RANGER STATION', w: 520, h: 360, floor: ['#a98a5a', '#9c7e50'], wall: '#3a2a18', door: { x: 260, y: 340 },
      solids: [{ x: 150, y: 70, w: 220, h: 34, kind: 'counter' }, { x: 24, y: 30, w: 24, h: 150, kind: 'shelf' }, { x: 472, y: 30, w: 24, h: 150, kind: 'shelf' }, { x: 90, y: 230, w: 90, h: 30, kind: 'bench' }, { x: 340, y: 230, w: 90, h: 30, kind: 'bench' }],
      npcs: [{ x: 260, y: 46, shirt: '#3a7a3a', hat: '#6a4a22', name: 'Ranger Pat' }], spots: [{ x: 260, y: 150, r: 46, id: 'rtips', label: 'Talk to Ranger Pat' }] },
    tower: { name: 'SKYLINE TOWER: THE BOSS', w: 720, h: 480, floor: ['#3a3f58', '#343950'], wall: '#14182a', door: { x: 360, y: 460 },
      solids: [{ x: 250, y: 110, w: 220, h: 46, kind: 'desk' }, { x: 24, y: 24, w: 36, h: 36, kind: 'plant' }, { x: 660, y: 24, w: 36, h: 36, kind: 'plant' }, { x: 60, y: 250, w: 150, h: 50, kind: 'sofa' }, { x: 510, y: 250, w: 150, h: 50, kind: 'sofa' }, { x: 310, y: 290, w: 100, h: 70, kind: 'table' }],
      npcs: [{ x: 360, y: 82, shirt: '#1a1a1a', hair: '#bbbbbb', hat: '#111', name: 'The Boss' }], spots: [{ x: 360, y: 200, r: 50, id: 'boss', label: 'Talk to the Boss' }] },
    jacob: { name: "JACOB'S MANSION", w: 800, h: 560, floor: ['#e2d3b8', '#d6c7aa'], wall: '#5a4a30', door: { x: 400, y: 540 },
      solids: [{ x: 330, y: 14, w: 140, h: 44, kind: 'vault' }, { x: 60, y: 14, w: 90, h: 14, kind: 'poster' }, { x: 620, y: 40, w: 120, h: 60, kind: 'bed', col: '#8a2a2a' }, { x: 140, y: 250, w: 150, h: 50, kind: 'sofa' }, { x: 510, y: 250, w: 150, h: 50, kind: 'sofa' }, { x: 350, y: 260, w: 100, h: 70, kind: 'table' }, { x: 24, y: 24, w: 36, h: 36, kind: 'plant' }, { x: 24, y: 490, w: 36, h: 36, kind: 'plant' }, { x: 740, y: 490, w: 36, h: 36, kind: 'plant' }],
      npcs: [{ x: 680, y: 130, shirt: '#7a4a2a', hair: '#5a3a1e', name: 'Jacob', talk: 'jacob', proxy: 1 }], spots: [{ x: 400, y: 110, r: 46, id: 'jvault', hold: 6, label: "Crack Jacob's vault" }, { x: 105, y: 70, r: 40, id: 'jpainting', hold: 3, label: 'Steal the painting' }] },
    metro: { name: 'LINK LIGHT RAIL STATION', w: 640, h: 380, floor: ['#b8bcc8', '#aeb2c0'], wall: '#2a3350', door: { x: 320, y: 360 },
      solids: [{ x: 0, y: 0, w: 640, h: 110, kind: 'track' }, { x: 80, y: 240, w: 110, h: 30, kind: 'bench' }, { x: 450, y: 240, w: 110, h: 30, kind: 'bench' }, { x: 140, y: 150, w: 30, h: 30, kind: 'plant' }, { x: 470, y: 150, w: 30, h: 30, kind: 'plant' }],
      npcs: [{ x: 200, y: 200, shirt: '#3ac9c9', hair: '#222', wander: 1 }, { x: 430, y: 190, shirt: '#ffd23f', hair: '#5a3a1e', wander: 1 }], spots: [{ x: 320, y: 142, r: 62, id: 'board', label: 'Board the train' }] },
    train: { name: 'LINK LIGHT RAIL', w: 700, h: 260, floor: ['#7a8a98', '#72828f'], wall: '#2a3340', door: { x: -999, y: -999 },
      solids: [0, 1, 2, 3, 4, 5].map(i => ({ x: 40 + i * 105, y: 16, w: 80, h: 30, kind: 'bench' })).concat([0, 1, 2, 3, 4, 5].map(i => ({ x: 40 + i * 105, y: 214, w: 80, h: 30, kind: 'bench' }))),
      npcs: [{ x: 200, y: 130, shirt: '#e8546a', hair: '#222' }, { x: 520, y: 120, shirt: '#4fa3e8', hair: '#c9a14a' }], spots: [{ x: 350, y: 130, r: 90, id: 'doors', label: 'Doors' }] },
    manor: { name: 'HILLCREST MANOR', w: 800, h: 560, floor: ['#e9dcc4', '#dccfb4'], wall: '#6a5a3a', door: { x: 400, y: 540 },
      solids: [{ x: 330, y: 14, w: 140, h: 44, kind: 'vault' }, { x: 60, y: 14, w: 90, h: 14, kind: 'poster' }, { x: 140, y: 250, w: 150, h: 50, kind: 'sofa' }, { x: 510, y: 250, w: 150, h: 50, kind: 'sofa' }, { x: 350, y: 260, w: 100, h: 70, kind: 'table' }, { x: 24, y: 24, w: 36, h: 36, kind: 'plant' }, { x: 740, y: 24, w: 36, h: 36, kind: 'plant' }, { x: 24, y: 490, w: 36, h: 36, kind: 'plant' }, { x: 740, y: 490, w: 36, h: 36, kind: 'plant' }],
      npcs: [{ x: 620, y: 130, shirt: '#222', hair: '#aaa', name: 'Butler' }], spots: [{ x: 400, y: 110, r: 46, id: 'vault', hold: 5, label: 'Crack the vault' }, { x: 105, y: 70, r: 40, id: 'painting', hold: 3, label: 'Steal the painting' }] },
    mall: { name: 'NEON MALL', w: 860, h: 540, floor: ['#e8d9f0', '#dccbe8'], wall: '#6a3a6a', door: { x: 430, y: 520 },
      solids: [{ x: 50, y: 20, w: 190, h: 74, kind: 'booth', col: '#ff7ab8', t: 'FASHION' }, { x: 335, y: 20, w: 190, h: 74, kind: 'booth', col: '#7a9aff', t: 'ARCADE' }, { x: 620, y: 20, w: 190, h: 74, kind: 'booth', col: '#ffb040', t: 'BURGERS' }, { x: 380, y: 240, w: 100, h: 100, kind: 'fountain' }, { x: 120, y: 330, w: 110, h: 30, kind: 'bench' }, { x: 630, y: 330, w: 110, h: 30, kind: 'bench' }, { x: 30, y: 200, w: 36, h: 36, kind: 'plant' }, { x: 794, y: 200, w: 36, h: 36, kind: 'plant' }, { x: 200, y: 430, w: 130, h: 36, kind: 'jcase' }],
      npcs: [{ x: 140, y: 70, shirt: '#ffffff', hair: '#8a2b2b', name: 'Stylist' }, { x: 430, y: 70, shirt: '#2a2a3a', hair: '#222', name: 'Arcade' }, { x: 715, y: 70, shirt: '#ffd23f', hat: '#e84a2a', name: 'Cook' }, { x: 220, y: 280, shirt: '#3ac9c9', hair: '#222', wander: 1 }, { x: 640, y: 400, shirt: '#b07be8', hair: '#5a3a1e', wander: 1 }, { x: 520, y: 450, shirt: '#6fcf7c', hair: '#c9a14a', wander: 1 }],
      spots: [{ x: 145, y: 140, r: 46, id: 'fashion', label: 'Fashion: new outfit ($30)' }, { x: 430, y: 140, r: 46, id: 'claw', label: 'Claw machine ($5)' }, { x: 715, y: 140, r: 46, id: 'burger', label: 'Burger ($12, heals 30)' }, { x: 265, y: 396, r: 40, id: 'jewel', hold: 4, label: 'Smash the jewelry case' }] }
  };
  function enterBuilding(z) {
    if (P.veh) { say('Get out of the car first.', '#ffb'); return; }
    if (stars() > 0 && z.id !== 'safe') { say('Too hot! Lose the police first.', '#ffb'); return; }
    const key = z.id === 'station' ? 'metro' : z.id, def = INTERIORS[key]; INT = { id: key, zk: z.key, stop: z.stop === undefined ? 0 : z.stop, scroll: 0, def, solids: def.solids.map(s => Object.assign({}, s)), npcs: def.npcs.map(n => Object.assign({ a: 1.5, anim: rnd(0, 6), home: { x: n.x, y: n.y }, tx: n.x, ty: n.y, wt: 0 }, n)), back: { x: P.x, y: P.y }, rangeT: 0, targets: [], score: 0, tSpawn: 0, t: 0 };
    P.x = def.door.x; P.y = def.door.y - 50; P.a = -Math.PI / 2; P.vx = P.vy = 0; bullets = []; parts = []; floats = []; cam.x = def.w / 2; cam.y = def.h / 2; cam.z = 1.4; banner = { t: def.name, sub: '', life: 1.8 }; blip(420, 0.12, 'triangle', 0.05, 1.4);
  }
  function exitInterior() { if (!INT) return; P.x = INT.back.x; P.y = INT.back.y; P.vx = P.vy = 0; INT = null; bullets = []; parts = []; floats = []; cam.x = P.x; cam.y = P.y; blip(360, 0.12, 'triangle', 0.05, 0.8); }
  const intSpot = () => { if (!INT) return null; for (const s of INT.def.spots) if (Math.hypot(s.x - P.x, s.y - P.y) < s.r) return s; const d = INT.def.door; if (Math.hypot(d.x - P.x, d.y - 8 - P.y) < 44) return { id: 'leave', label: 'Leave', x: d.x, y: d.y - 8, r: 44 }; return null; };
  function interiorAct() {
    if (trans) return;
    const s = intSpot(), tn = talkNpc(); if (tn && !(s && s.hold)) { openTalk(tn.talk); return; } if (!s) return;
    if (TALKSPOT[s.id]) { openTalk(TALKSPOT[s.id]); return; }
    if (s.id === 'leave') exitInterior();
    else if (s.id === 'shop') { state = S.SHOP; shopMsg = ''; }
    else if (s.id === 'board') boardTrain(); else if (s.id === 'doors') leaveTrain(); else if (s.id === 'boss') bossTalk();
    else if (s.id === 'bank') { state = S.BANK; shopMsg = ''; }
    else if (s.id === 'heal') { if (P.hp >= P.max) say('You are already healthy.'); else if (P.cash >= 50 || P.hp < 30) { const free = P.hp < 30; P.cash = Math.max(0, P.cash - (free ? 0 : 50)); P.hp = P.max; say('Patched up!' + (free ? ' (on the house)' : ' -$50'), '#7affd2'); blip(660, 0.25, 'triangle', 0.05, 1.5); } else say('Need $50.', '#ffb'); }
    else if (s.id === 'sell') { let n = 0; for (let i = 0; i < P.bag.length; i++) { const b = P.bag[i]; if (b && b.t === 'loot') { n += b.n; P.bag[i] = null; } } if (!n) say('Rusty: Bring me something worth stealing.', '#ffd'); else { P.cash += n * 110; say('Rusty: ' + n + ' item' + (n > 1 ? 's' : '') + ' for $' + n * 110 + '. I never saw you.', '#7aff9a'); blip(800, 0.2, 'triangle', 0.05, 1.4); onJob('fence', n); } }
    else if (s.id === 'rtips') say(pick(['Ranger Pat: Stay on the trails and the bears will leave you alone.', 'Ranger Pat: Fine park, huh? Quiet. Almost no cops out here.', 'Ranger Pat: The lake is lovely. Please do not drive into it.']), '#9be09b');
    else if (s.id === 'tips') say(pick(['Officer Kim: Keep it clean out there. Cops only chase what they can see.', 'Officer Kim: Garage paint jobs wash away your wanted level.', 'Officer Kim: The safehouse is a great place to hide when it gets hot.', 'Officer Kim: Try the shooting range. It is free ammo and easy cash.']), '#9ad0ff');
    else if (s.id === 'range') { if (INT.rangeT > 0) return; if (P.w === 0 || P.wp[P.w].ammo <= 0) say('Equip a gun with ammo first (the range gives free ammo while you shoot).', '#ffb'); else if (P.cash < 10) say('Need $10.', '#ffb'); else { P.cash -= 10; INT.rangeT = 30; INT.score = 0; INT.targets = []; INT.tSpawn = 0; say('Range open! Hit the targets for 30 seconds ($4 each).', '#ffd23f'); } }
    else if (s.id === 'sleep') { P.hp = P.max; save(); dayT += 0.12; say('Game saved. You rest up.', '#d9b8ff'); blip(500, 0.3, 'sine', 0.05, 1.5); }
    else if (s.id === 'outfit' || s.id === 'fashion') { if (s.id === 'fashion') { if (P.cash < 30) { say('Need $30.', '#ffb'); return; } P.cash -= 30; } P.outfit = (P.outfit + 1) % OUTFITS.length; say('New look!', '#ffd23f'); blip(800, 0.12, 'triangle', 0.05, 1.4); }
    else if (s.id === 'burger') { if (P.hp >= P.max) say('You are not hungry.'); else if (P.cash < 12) say('Need $12.', '#ffb'); else { P.cash -= 12; P.hp = Math.min(P.max, P.hp + 30); floater(P.x, P.y - 16, '+30 HP', '#ff8aa0'); say('Yum!', '#ffd23f'); blip(600, 0.15, 'sine', 0.05, 1.4); } }
    else if (s.id === 'claw') { if (P.cash < 5) { say('Need $5.', '#ffb'); return; } P.cash -= 5; const r = Math.random(); if (r < 0.55) say('So close! Nothing this time.', '#ccd'); else if (r < 0.8) { P.cash += 20; say('You won $20!', '#7aff9a'); } else if (r < 0.92) { if (addStack('med')) say('You won a medkit!', '#ff8aa0'); else say('You won a medkit, but your backpack is full.', '#ffb'); } else { if (addStack('armor')) say('You won an armor vest!', '#9ad0ff'); else say('You won a vest, but your backpack is full.', '#ffb'); } blip(900, 0.2, 'triangle', 0.05, 1.5); }
  }
  function rangeHit(b) { for (let k = INT.targets.length - 1; k >= 0; k--) { const t = INT.targets[k]; if (Math.hypot(t.x - b.x, t.y - b.y) < 17) { INT.targets.splice(k, 1); INT.score++; P.cash += 4; floater(t.x, t.y - 12, '+$4', '#7aff9a'); blip(900, 0.06, 'triangle', 0.05, 1.3); puff(t.x, t.y, '#fff', 5, 100, 0.3); return true; } } return false; }
  function interiorUpdate(dt) {
    INT.t += dt; if (INT.id === 'train') INT.scroll += (trainAt().at < 0 ? 300 : 0) * dt;
    if (M.run) { const st = MISSIONS[M.idx].steps[M.step]; if (st && st.say) { M.t += dt; M.sayT = M.t; if (M.t > 3.6) nextStep(); } }
    if (INT.id === 'safe') heat = Math.max(0, heat - dt * 25);
    for (const n of INT.npcs) { n.anim += dt * 6; if (n.wander) { n.wt -= dt; if (n.wt <= 0) { n.tx = rnd(80, INT.def.w - 80); n.ty = rnd(190, INT.def.h - 90); n.wt = rnd(3, 7); } const dx = n.tx - n.x, dy = n.ty - n.y, d = Math.hypot(dx, dy); if (d > 6) { n.x += dx / d * 38 * dt; n.y += dy / d * 38 * dt; n.a = Math.atan2(dy, dx); const r = pushOut(n.x, n.y, 10); n.x = r.x; n.y = r.y; n.walk = true; } else n.walk = false; } else n.a = Math.atan2(P.y - n.y, P.x - n.x); }
    if (INT.rangeT > 0) { INT.rangeT -= dt; INT.tSpawn -= dt; const ln = INT.def.lane; if (INT.tSpawn <= 0 && INT.targets.length < 4) { INT.targets.push({ x: ln.x + 30 + Math.random() * (ln.w - 60), y: ln.y + 100 + Math.random() * (ln.h - 130), life: 2.2 }); INT.tSpawn = 0.6; } for (const t of INT.targets) t.life -= dt; INT.targets = INT.targets.filter(t => t.life > 0); if (INT.rangeT <= 0) { INT.targets = []; banner = { t: 'RANGE OVER', sub: INT.score + ' hits   +$' + INT.score * 4, life: 3, good: true }; } }
  }
  const IHT = { counter: 26, desk: 26, rack: 58, shelf: 60, case: 22, jcase: 22, bed: 14, sofa: 22, tv: 34, table: 20, wardrobe: 74, vault: 44, bench: 12, booth: 30, plant: 0, cell: 0, poster: 0, fountain: 0, track: 0, water: 0 };
  const IFACE = { counter: '#6e4a24', desk: '#4a5878', rack: '#1a120c', shelf: '#2e2218', case: '#7aa0b0', jcase: '#7aa0b0', bed: '#aab4bc', sofa: '#7a3434', tv: '#0a0a0a', table: '#6e4a24', wardrobe: '#4a3018', vault: '#5e626c', bench: '#5a3a1a', booth: '#9a90a8' };
  function intSolidH(s) { return IHT[s.kind] === undefined ? 20 : IHT[s.kind]; }
  function drawIntSolid(s) {
    if (!world3d) return intSolidTop(s);
    const h = intSolidH(s), dy = h / TILT;
    if (s.kind === 'plant') { ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(s.x + s.w / 2 + 3, s.y + s.h / 2 + 3, s.w / 2, s.w / 2, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#5a3418'; ctx.fillRect(s.x + s.w / 2 - 4, s.y + s.h / 2 - 16 / TILT, 8, 16 / TILT); ctx.translate(0, -18 / TILT); intSolidTop(s); ctx.restore(); return; }
    const fade = h >= 40 && P.x > s.x - 12 && P.x < s.x + s.w + 12 && P.y > s.y - dy - 20 && P.y < s.y + s.h;
    if (fade) ctx.globalAlpha = 0.5;
    if (h > 0) { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(s.x + 4, s.y + 5, s.w, s.h); const fc = IFACE[s.kind] || shade(s.col || '#777', 0.6), g = ctx.createLinearGradient(0, s.y + s.h - dy, 0, s.y + s.h); g.addColorStop(0, shade(fc, 1.15)); g.addColorStop(1, shade(fc, 0.75)); ctx.fillStyle = g; ctx.fillRect(s.x, s.y + s.h - dy, s.w, dy); ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(s.x, s.y + s.h - 2, s.w, 2); }
    ctx.save(); ctx.translate(0, -dy); intSolidTop(s); ctx.restore(); ctx.globalAlpha = 1;
  }
  function intSolidTop(s) {
    const cx = s.x + s.w / 2, cy = s.y + s.h / 2; const k = s.kind; if (k !== 'fountain' && k !== 'plant') { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(s.x + 4, s.y + 5, s.w, s.h); }
    if (k === 'counter' || k === 'desk') { ctx.fillStyle = k === 'desk' ? '#6a7a98' : '#9a6a3a'; ctx.fillRect(s.x, s.y, s.w, s.h); ctx.fillStyle = k === 'desk' ? '#8a9ab8' : '#b88a56'; ctx.fillRect(s.x + 4, s.y + 4, s.w - 8, s.h - 8); ctx.fillStyle = '#333'; ctx.fillRect(s.x + 20, s.y + 8, 24, 14); ctx.fillStyle = '#9fd8ff'; ctx.fillRect(s.x + 22, s.y + 10, 20, 8); ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 2; ctx.strokeRect(s.x, s.y, s.w, s.h); }
    else if (k === 'rack') { ctx.fillStyle = '#2a2018'; ctx.fillRect(s.x, s.y, s.w, s.h); for (let a = 10; a < s.w - 30; a += 46) { ctx.fillStyle = WEAPONS[1 + Math.floor(a / 46) % 4].col; ctx.fillRect(s.x + a, s.y + 7, 30, 6); ctx.fillStyle = '#111'; ctx.fillRect(s.x + a, s.y + 13, 8, 6); } }
    else if (k === 'shelf') { ctx.fillStyle = '#4a3828'; ctx.fillRect(s.x, s.y, s.w, s.h); for (let b = 8; b < s.h - 16; b += 26) { ctx.fillStyle = ['#d9534f', '#f0ad4e', '#5bc0de', '#5cb85c'][(b / 26 | 0) % 4]; ctx.fillRect(s.x + 4, s.y + b, s.w - 8, 16); } }
    else if (k === 'case') { ctx.fillStyle = '#c9e8f4'; ctx.fillRect(s.x, s.y, s.w, s.h); ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(s.x + 4, s.y + 4, s.w - 8, s.h - 8); for (let a = 0; a < 3; a++) { ctx.fillStyle = WEAPONS[1 + (a + (s.x | 0) % 3) % 4].col; ctx.fillRect(s.x + 10 + a * (s.w / 3.3), s.y + 14, 20, 8); } ctx.strokeStyle = '#4a7a8a'; ctx.lineWidth = 2; ctx.strokeRect(s.x, s.y, s.w, s.h); }
    else if (k === 'bed') { ctx.fillStyle = '#f2f6f8'; ctx.fillRect(s.x, s.y, s.w, s.h); ctx.fillStyle = s.col || '#6ab0e8'; ctx.fillRect(s.x + s.w * 0.3, s.y, s.w * 0.7, s.h); ctx.fillStyle = '#fff'; ctx.fillRect(s.x + 5, s.y + 6, s.w * 0.2, s.h - 12); ctx.strokeStyle = '#556'; ctx.lineWidth = 2; ctx.strokeRect(s.x, s.y, s.w, s.h); }
    else if (k === 'sofa') { ctx.fillStyle = '#a04a4a'; ctx.beginPath(); ctx.roundRect(s.x, s.y, s.w, s.h, 10); ctx.fill(); ctx.fillStyle = '#c06a6a'; ctx.beginPath(); ctx.roundRect(s.x + 6, s.y + 12, s.w - 12, s.h - 18, 8); ctx.fill(); }
    else if (k === 'tv') { ctx.fillStyle = '#111'; ctx.fillRect(s.x, s.y, s.w, s.h); ctx.fillStyle = '#4ab0ff'; ctx.fillRect(s.x + 3, s.y + 3, s.w - 6, s.h - 6); }
    else if (k === 'table') { ctx.fillStyle = '#9a6a3a'; ctx.beginPath(); ctx.roundRect(s.x, s.y, s.w, s.h, 12); ctx.fill(); ctx.fillStyle = '#b88a56'; ctx.beginPath(); ctx.roundRect(s.x + 6, s.y + 6, s.w - 12, s.h - 12, 8); ctx.fill(); }
    else if (k === 'wardrobe') { ctx.fillStyle = '#6a4a2a'; ctx.fillRect(s.x, s.y, s.w, s.h); ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 2; ctx.strokeRect(s.x + 3, s.y + 3, s.w - 6, s.h - 6); ctx.beginPath(); ctx.moveTo(cx, s.y + 3); ctx.lineTo(cx, s.y + s.h - 3); ctx.stroke(); for (let b = 0; b < 4; b++) { ctx.fillStyle = OUTFITS[b + 1]; ctx.fillRect(s.x + 8, s.y + 10 + b * 24, 14, 10); } }
    else if (k === 'plant') { ctx.fillStyle = '#7a4a2a'; ctx.beginPath(); ctx.arc(cx, cy, s.w / 2, 0, TAU); ctx.fill(); ctx.fillStyle = '#3aa04a'; for (let q = 0; q < 6; q++) { ctx.beginPath(); ctx.arc(cx + Math.cos(q * 1.05) * s.w * 0.28, cy + Math.sin(q * 1.05) * s.w * 0.28, s.w * 0.28, 0, TAU); ctx.fill(); } }
    else if (k === 'cell') { ctx.fillStyle = 'rgba(40,44,60,.5)'; ctx.fillRect(s.x, s.y, s.w, s.h); ctx.strokeStyle = '#1a1d28'; ctx.lineWidth = 5; ctx.strokeRect(s.x + 2, s.y + 2, s.w - 4, s.h - 4); for (let a = 12; a < s.w; a += 16) { ctx.beginPath(); ctx.moveTo(s.x + a, s.y); ctx.lineTo(s.x + a, s.y + s.h); ctx.lineWidth = 3; ctx.stroke(); } ctx.fillStyle = '#7a7e8a'; ctx.fillRect(s.x + 10, s.y + s.h - 30, 50, 20); }
    else if (k === 'poster') { ctx.fillStyle = '#e8d8a0'; ctx.fillRect(s.x, s.y, s.w, s.h); label('WANTED', cx, cy + 4, 11, '#6a2a1a'); }
    else if (k === 'vault') { ctx.fillStyle = '#8a8e98'; ctx.fillRect(s.x, s.y, s.w, s.h); ctx.fillStyle = '#c8ccd6'; ctx.beginPath(); ctx.arc(cx, cy, 12, 0, TAU); ctx.fill(); ctx.strokeStyle = '#444'; ctx.lineWidth = 3; ctx.stroke(); }
    else if (k === 'bench') { ctx.fillStyle = '#8a5a2a'; ctx.fillRect(s.x, s.y, s.w, s.h); ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 2; ctx.strokeRect(s.x, s.y, s.w, s.h); }
    else if (k === 'fountain') { ctx.fillStyle = '#9aa0aa'; ctx.beginPath(); ctx.arc(cx, cy, s.w / 2, 0, TAU); ctx.fill(); ctx.fillStyle = '#58b8f0'; ctx.beginPath(); ctx.arc(cx, cy, s.w / 2 - 8, 0, TAU); ctx.fill(); ctx.fillStyle = '#e8f8ff'; ctx.beginPath(); ctx.arc(cx, cy, 7 + Math.sin(time * 5) * 2, 0, TAU); ctx.fill(); }
    else if (k === 'booth') { ctx.fillStyle = '#e8e0f0'; ctx.fillRect(s.x, s.y, s.w, s.h); for (let a = 0; a < s.w; a += 20) { ctx.fillStyle = (a / 20) % 2 ? '#fff' : s.col; ctx.fillRect(s.x + a, s.y, 20, 30); } ctx.strokeStyle = '#2a1a30'; ctx.lineWidth = 2; ctx.strokeRect(s.x, s.y, s.w, s.h); label(s.t, cx, s.y + 56, 17, '#3a2a40'); }
    else if (k === 'track') { ctx.fillStyle = '#3a3d47'; ctx.fillRect(s.x, s.y, s.w, s.h); ctx.fillStyle = '#6a5a4a'; for (let a = 0; a < s.w; a += 24) ctx.fillRect(a, s.y + 8, 10, s.h - 16); ctx.fillStyle = '#b8bcc8'; ctx.fillRect(s.x, s.y + 24, s.w, 4); ctx.fillRect(s.x, s.y + 84, s.w, 4); ctx.fillStyle = '#ffd23f'; ctx.fillRect(s.x, s.y + s.h - 4, s.w, 4); }
    else if (k === 'jcase') { const empty = clock < (crimeCd.jewel || 0); ctx.fillStyle = '#c9e8f4'; ctx.fillRect(s.x, s.y, s.w, s.h); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(s.x + 4, s.y + 4, s.w - 8, s.h - 8); if (!empty) for (let a = 0; a < 5; a++) { ctx.fillStyle = ['#ff5a8a', '#5ad0ff', '#ffe05a', '#8aff7a', '#c07aff'][a]; ctx.beginPath(); ctx.arc(s.x + 18 + a * 24, s.y + s.h / 2, 6 + Math.sin(time * 4 + a) * 1, 0, TAU); ctx.fill(); } else { ctx.strokeStyle = '#4a7a8a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(s.x + 20, s.y + 4); ctx.lineTo(s.x + 60, s.y + s.h - 4); ctx.lineTo(s.x + 100, s.y + 6); ctx.stroke(); } ctx.strokeStyle = '#4a7a8a'; ctx.lineWidth = 2; ctx.strokeRect(s.x, s.y, s.w, s.h); }
    else { ctx.fillStyle = s.col || '#777'; ctx.fillRect(s.x, s.y, s.w, s.h); }
  }
  function vignette() { const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.98); g.addColorStop(0, 'rgba(8,6,20,0)'); g.addColorStop(1, 'rgba(8,6,20,.32)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); if (darkness() < 0.3) { const sg = ctx.createLinearGradient(0, 0, W, H); sg.addColorStop(0, 'rgba(255,236,190,.09)'); sg.addColorStop(1, 'rgba(255,236,190,0)'); ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H); } }
  function drawInterior() {
    const d = INT.def, sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
    ctx.fillStyle = '#100b16'; ctx.fillRect(0, 0, W, H); ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(cam.z, cam.z * TILT); ctx.translate(-cam.x + sx, -cam.y + sy); world3d = true;
    ctx.fillStyle = d.wall; ctx.fillRect(-34, -34, d.w + 68, d.h + 68); ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(-34, -34, d.w + 68, 12);
    ctx.fillStyle = d.floor[0]; ctx.fillRect(0, 0, d.w, d.h); ctx.globalAlpha = 0.45; ctx.fillStyle = d.floor[1]; for (let a = 0; a < d.w; a += 40) for (let b = 0; b < d.h; b += 40) if (((a + b) / 40) % 2) ctx.fillRect(a, b, Math.min(40, d.w - a), Math.min(40, d.h - b)); ctx.globalAlpha = 1;
    if (d.lane) { const l = d.lane; ctx.fillStyle = 'rgba(60,90,140,.22)'; ctx.fillRect(l.x, l.y, l.w, l.h); ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.setLineDash([10, 8]); ctx.lineWidth = 2; ctx.strokeRect(l.x, l.y, l.w, l.h); ctx.setLineDash([]); label('SHOOTING RANGE', l.x + l.w / 2, l.y + 22, 14, 'rgba(255,255,255,.7)'); }
    ctx.fillStyle = '#7a3a2a'; ctx.fillRect(d.door.x - 40, d.door.y - 4, 80, 22); label('EXIT', d.door.x, d.door.y + 12, 12, '#ffd');
    for (const s of INT.def.spots) { const p = 0.5 + 0.5 * Math.sin(time * 3 + s.x), scol = s.hold ? (clock < (crimeCd[ck(s.id)] || 0) ? '#888' : '#ff7a5a') : '#ffd23f'; ctx.globalAlpha = 0.18 + p * 0.15; ctx.fillStyle = scol; ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 0.8, 0, TAU); ctx.fill(); ctx.globalAlpha = 0.85; ctx.strokeStyle = scol; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(s.x, s.y, s.r * (0.7 + p * 0.08), 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
    const wh = 130 / TILT, wg = ctx.createLinearGradient(0, -wh, 0, 0); wg.addColorStop(0, shade(d.wall, 1.25)); wg.addColorStop(1, shade(d.wall, 0.8)); ctx.fillStyle = wg; ctx.fillRect(-34, -wh, d.w + 68, wh); ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(-34, -8, d.w + 68, 8); ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(-34, -wh * 0.55, d.w + 68, 4);
    ctx.fillStyle = shade(d.wall, 0.7); ctx.fillRect(-34, -wh, 34, wh + d.h + 34); ctx.fillRect(d.w, -wh, 34, wh + d.h + 34);
    if (INT.id === 'metro') drawMetroTrain(); if (INT.id === 'train') drawTrainWindows();
    for (const t of INT.targets) { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.arc(t.x + 3, t.y + 4, 16, 0, TAU); ctx.fill(); for (let r = 0; r < 3; r++) { ctx.fillStyle = r % 2 ? '#fff' : '#e84a4a'; ctx.beginPath(); ctx.arc(t.x, t.y, 16 - r * 5, 0, TAU); ctx.fill(); } }
    const dl = []; for (const q of INT.solids) dl.push([q.y + q.h, () => drawIntSolid(q)]);
    for (const n of INT.npcs) dl.push([n.y, () => drawPerson(n.x, n.y, n.a, { shirt: n.shirt, skin: '#e8c39a', hair: n.hair, hat: n.hat, badge: n.badge, band: n.band, r: 10, walk: n.walk ? n.anim : 0 })]);
    dl.push([P.y, drawPlayerChar]); dl.sort((u, v) => u[0] - v[0]); for (const e of dl) e[1]();
    for (const n of INT.npcs) if (n.name && !n.wander) shadowText(n.name, n.x, n.y - 44 / TILT, 11, '#fff');
    for (const b of bullets) { ctx.strokeStyle = b.col; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(b.x - b.vx * 0.022, b.y - b.vy * 0.022); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    for (const p of parts) { if (p.star) continue; ctx.globalAlpha = clamp(p.life / p.max, 0, 1); ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
    for (const f of floats) shadowText(f.t, f.x, f.y - 24 / TILT - (1.2 - f.life) * 30 / TILT, 15, f.c);
    ctx.restore(); world3d = false; vignette();
    if (INT.id === 'metro' || INT.id === 'train') drawMetroHud();
    if (INT.rangeT > 0) { rrect(W / 2 - 110, 70, 220, 44, 10, 'rgba(12,8,24,.8)', '#ffd23f', 2); label('RANGE  ' + Math.ceil(INT.rangeT) + 's   hits: ' + INT.score, W / 2, 98, 18, '#fff'); }
  }
  function drawBank() {
    ctx.fillStyle = 'rgba(8,6,20,.94)'; ctx.fillRect(0, 0, W, H); label('NEON BANK', W / 2, 80, 44, '#e6d9a0'); label('Money in the bank is safe if you get busted.', W / 2, 112, 16, '#cdd');
    label('Wallet: $' + P.cash, W / 2 - 160, 190, 28, '#7aff9a'); label('Bank: $' + P.bank, W / 2 + 160, 190, 28, '#ffd23f');
    button('DEPOSIT $100', W / 2 - 330, 230, 300, 56, () => { const a = Math.min(100, P.cash); if (a <= 0) shopMsg = 'No cash to deposit.'; else { P.cash -= a; P.bank += a; shopMsg = 'Deposited $' + a; blip(700, 0.1, 'triangle', 0.05, 1.3); } }, '#7aff9a');
    button('DEPOSIT ALL', W / 2 - 330, 300, 300, 56, () => { if (P.cash <= 0) shopMsg = 'No cash to deposit.'; else { shopMsg = 'Deposited $' + P.cash; P.bank += P.cash; P.cash = 0; blip(700, 0.1, 'triangle', 0.05, 1.3); } }, '#7aff9a');
    button('WITHDRAW $100', W / 2 + 30, 230, 300, 56, () => { const a = Math.min(100, P.bank); if (a <= 0) shopMsg = 'Nothing in the bank.'; else { P.bank -= a; P.cash += a; shopMsg = 'Withdrew $' + a; blip(600, 0.1, 'triangle', 0.05, 1.3); } }, '#ffd23f');
    button('WITHDRAW ALL', W / 2 + 30, 300, 300, 56, () => { if (P.bank <= 0) shopMsg = 'Nothing in the bank.'; else { shopMsg = 'Withdrew $' + P.bank; P.cash += P.bank; P.bank = 0; blip(600, 0.1, 'triangle', 0.05, 1.3); } }, '#ffd23f');
    label(shopMsg, W / 2, 410, 20, '#ffd23f'); button('DONE', W / 2 - 90, 450, 180, 48, () => { state = S.PLAY; }, '#ff8a5a');
  }

  // ------------------------------------------------------------------ drawing helpers
  function label(t, x, y, size, col, align, bold) { if (world3d) { ctx.save(); ctx.translate(x, y); ctx.scale(1, 1 / TILT); x = 0; y = 0; } ctx.font = (bold === false ? '' : 'bold ') + size + 'px ' + FONT; ctx.textAlign = align || 'center'; ctx.fillStyle = col || '#fff'; ctx.fillText(t, x, y); if (world3d) ctx.restore(); }
  function shadowText(t, x, y, size, col, align) { if (world3d) { ctx.save(); ctx.translate(x, y); ctx.scale(1, 1 / TILT); x = 0; y = 0; } ctx.font = 'bold ' + size + 'px ' + FONT; ctx.textAlign = align || 'center'; ctx.lineWidth = Math.max(3, size / 6); ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.lineJoin = 'round'; ctx.strokeText(t, x, y); ctx.fillStyle = col || '#fff'; ctx.fillText(t, x, y);  if (world3d) ctx.restore(); }
  function rrect(x, y, w, h, r, fill, stroke, lw) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); } }
  function button(t, x, y, w, h, fn, col, sub) { buttons.push({ x, y, w, h, fn }); const hot = mouse.x > x && mouse.x < x + w && mouse.y > y && mouse.y < y + h && !touch.on; rrect(x, y, w, h, 12, hot ? shade(col || '#ffcc33', 1.12) : (col || '#ffcc33'), '#1a1020', 3); label(t, x + w / 2, y + h / 2 + (sub ? -2 : 7), h > 44 ? 24 : 17, '#1a1020'); if (sub) label(sub, x + w / 2, y + h / 2 + 16, 12, '#2a1a30'); }
  const starPath = (x, y, r) => { ctx.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); };

  function drawHighway(x0, y0, x1, y1) {
    const ry = B - R / 2, xa = Math.max(0, x0), xb = Math.min(WORLD, x1); ctx.fillStyle = '#3a3d47'; ctx.fillRect(xa, ry, xb - xa, R); ctx.fillStyle = '#e8e8e8'; ctx.fillRect(xa, ry + 4, xb - xa, 3); ctx.fillRect(xa, ry + R - 7, xb - xa, 3);
    ctx.fillStyle = '#e9c43a'; ctx.fillRect(xa, B - 4, xb - xa, 3); ctx.fillRect(xa, B + 1, xb - xa, 3);
    ctx.fillStyle = 'rgba(255,255,255,.35)'; for (let x = Math.floor(xa / 60) * 60; x < xb; x += 60) { ctx.fillRect(x, B - LANE - 1, 26, 3); ctx.fillRect(x + 30, B + LANE - 1, 26, 3); }
    for (const ex of DISTS[DIST.id].exits || []) { if (ex.x < x0 - 200 || ex.x > x1 + 200) continue; ctx.fillStyle = '#3a3d47'; ctx.fillRect(ex.x - 44, ry + R - 2, 88, WORLDY - ry - R + 2); ctx.fillStyle = '#e8e8e8'; ctx.fillRect(ex.x - 40, ry + R, 3, WORLDY - ry - R); ctx.fillRect(ex.x + 37, ry + R, 3, WORLDY - ry - R); ctx.fillStyle = '#e9c43a'; for (let y = ry + R + 10; y < WORLDY; y += 30) ctx.fillRect(ex.x - 2, y, 4, 16);
      const gx = ex.x - 230; ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(gx - 128, ry - 64, 260, 46); ctx.fillStyle = '#2a7a4a'; ctx.fillRect(gx - 130, ry - 68, 260, 46); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.strokeRect(gx - 126, ry - 64, 252, 38); label('EXIT  v  Pinecrest Estates', gx, ry - 48, 13, '#fff'); label('and Redwood National Park', gx, ry - 31, 12, '#cfe', 'center'); ctx.fillStyle = '#777'; ctx.fillRect(gx - 70, ry - 22, 6, 20); ctx.fillRect(gx + 64, ry - 22, 6, 20); }
    const h = HW[DIST.id]; for (let sx = 700; sx < WORLD; sx += 2400) { if (sx < x0 - 200 || sx > x1 + 200) continue; for (const [dx, txt] of [[0, DISTS[h.b].name + '  >'], [1100, '<  ' + DISTS[h.a].name]]) { const x = sx + dx; ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x - 108, ry - 58, 220, 40); ctx.fillStyle = '#2a7a4a'; ctx.fillRect(x - 110, ry - 62, 220, 40); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.strokeRect(x - 106, ry - 58, 212, 32); label(txt, x, ry - 36, 14, '#fff'); ctx.fillStyle = '#777'; ctx.fillRect(x - 60, ry - 22, 6, 18); ctx.fillRect(x + 54, ry - 22, 6, 18); } }
  }
  const hh = (a, b, c) => { const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return n - Math.floor(n); };
  function soft(cx, cy, rx, ry, c0) { ctx.save(); ctx.translate(cx, cy); ctx.scale(rx, ry); const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, c0); g.addColorStop(0.7, c0); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(-1, -1, 2, 2); ctx.restore(); }
  function drawNatural(x0, y0, x1, y1) {
    ctx.fillStyle = '#5b8e4c'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (let gx = Math.floor(x0 / 150) * 150; gx < x1; gx += 150) for (let gy = Math.floor(y0 / 150) * 150; gy < y1; gy += 150) {
      const px = gx + hh(gx, gy, 1) * 150, py = gy + hh(gx, gy, 2) * 150, r = 70 + hh(gx, gy, 3) * 80, dk = hh(gx, gy, 4) < 0.5;
      const g = ctx.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, dk ? 'rgba(36,76,40,.34)' : 'rgba(160,200,100,.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(px - r, py - r, r * 2, r * 2); }
    const i0 = clamp(Math.floor(x0 / B), 0, NX - 1), i1 = clamp(Math.floor(x1 / B), 0, NX - 1), j0 = clamp(Math.floor(y0 / B), 0, NY - 1), j1 = clamp(Math.floor(y1 / B), 0, NY - 1);
    const isW = (i, j) => i >= 0 && j >= 0 && i < NX && j < NY && cells[i][j].type === 'water';
    for (let pass = 0; pass < 2; pass++) for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const c = cells[i][j]; if (c.type !== 'water') continue;
      const e = pass === 0 ? 12 : 0, fill = pass === 0 ? '#dccf9e' : null;
      if (pass === 1) { const wg = ctx.createLinearGradient(c.x, c.y, c.x, c.y + c.h); wg.addColorStop(0, '#3f9fd8'); wg.addColorStop(1, '#2a74b8'); ctx.fillStyle = wg; } else ctx.fillStyle = fill;
      ctx.beginPath(); ctx.roundRect(c.x + 8 - e, c.y + 8 - e, c.w - 16 + 2 * e, c.h - 16 + 2 * e, 46 + e); ctx.fill();
      for (const [di, dj] of [[1, 0], [0, 1]]) if (isW(i + di, j + dj)) { const n = cells[i + di][j + dj]; if (di) ctx.fillRect(c.x + c.w - 30, c.y + 30 - e, n.x - (c.x + c.w) + 60, c.h - 60 + 2 * e); else ctx.fillRect(c.x + 30 - e, c.y + c.h - 30, c.w - 60 + 2 * e, n.y - (c.y + c.h) + 60); } }
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const c = cells[i][j], t = c.type;
      if (t === 'water') { ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; for (let k = 0; k < 7; k++) { const rx = c.x + 40 + hh(i, j, 20 + k) * (c.w - 80), ry = c.y + 40 + hh(i, j, 30 + k) * (c.h - 80), rr = 8 + hh(i, j, 40 + k) * 10 + Math.sin(time * 1.4 + k) * 1.5; ctx.beginPath(); ctx.arc(rx, ry, rr, 0.3, 2.6); ctx.stroke(); }
        for (let k = 0; k < 5; k++) { const rx = c.x + 30 + hh(i, j, 50 + k) * (c.w - 60), ry = c.y + 30 + hh(i, j, 60 + k) * (c.h - 60); ctx.fillStyle = '#3f9a4a'; ctx.beginPath(); ctx.arc(rx, ry, 6, 0.3, TAU - 0.3); ctx.lineTo(rx, ry); ctx.fill(); } continue; }
      if (t === 'wild') continue;
      if (t === 'park') { soft(c.x + c.w / 2, c.y + c.h / 2, c.w * 0.62, c.h * 0.62, 'rgba(150,200,100,.3)');
        const wob = (hh(i, j, 5) - 0.5) * 80; ctx.lineCap = 'round'; for (const [w, col] of [[22, '#b6a47a'], [16, '#d2c08f']]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(c.x, c.y + c.h / 2 + wob * 0.3); ctx.bezierCurveTo(c.x + c.w * 0.3, c.y + c.h / 2 + wob, c.x + c.w * 0.65, c.y + c.h / 2 - wob, c.x + c.w, c.y + c.h / 2 + wob * 0.2); if (hh(i, j, 6) > 0.4) { ctx.moveTo(c.x + c.w / 2 + wob * 0.4, c.y); ctx.quadraticCurveTo(c.x + c.w / 2 - wob, c.y + c.h * 0.5, c.x + c.w / 2 + wob * 0.3, c.y + c.h); } ctx.stroke(); } ctx.lineCap = 'butt';
        const fc = ['#ffe27a', '#ff9ac8', '#ffffff', '#c9a0ff']; for (let k = 0; k < 34; k++) { ctx.fillStyle = fc[k % 4]; ctx.beginPath(); ctx.arc(c.x + 14 + hh(i, j, 70 + k) * (c.w - 28), c.y + 14 + hh(i, j, 110 + k) * (c.h - 28), 2.2, 0, TAU); ctx.fill(); } }
      else if (t === 'forest') { soft(c.x + c.w / 2, c.y + c.h / 2, c.w * 0.64, c.h * 0.64, 'rgba(28,66,34,.22)');
        for (let k = 0; k < 16; k++) { const bx = c.x + 16 + hh(i, j, 10 + k) * (c.w - 32), by = c.y + 16 + hh(i, j, 80 + k) * (c.h - 32), r = 6 + hh(i, j, 140 + k) * 9; ctx.fillStyle = '#2c6a34'; ctx.beginPath(); ctx.arc(bx, by, r, 0, TAU); ctx.fill(); ctx.fillStyle = '#4e9446'; ctx.beginPath(); ctx.arc(bx - r * 0.25, by - r * 0.3, r * 0.6, 0, TAU); ctx.fill(); }
        for (let k = 0; k < 3; k++) { const rx = c.x + 30 + hh(i, j, 200 + k) * (c.w - 60), ry = c.y + 30 + hh(i, j, 210 + k) * (c.h - 60); ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(rx + 3, ry + 4, 13, 8, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#8c9094'; ctx.beginPath(); ctx.ellipse(rx, ry, 12, 8, 0.3, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.beginPath(); ctx.ellipse(rx - 3, ry - 3, 5, 3, 0.3, 0, TAU); ctx.fill(); }
        ctx.save(); ctx.translate(c.x + c.w * (0.3 + hh(i, j, 220) * 0.4), c.y + c.h * (0.3 + hh(i, j, 230) * 0.4)); ctx.rotate(hh(i, j, 240) * 3); ctx.fillStyle = '#6b4a2c'; ctx.beginPath(); ctx.roundRect(-30, -5, 60, 10, 5); ctx.fill(); ctx.fillStyle = '#8a6a44'; ctx.beginPath(); ctx.ellipse(30, 0, 4, 5, 0, 0, TAU); ctx.fill(); ctx.restore(); }
      else if (t === 'farm') { ctx.fillStyle = '#cdb663'; ctx.beginPath(); ctx.roundRect(c.x + 12, c.y + 12, c.w - 24, c.h - 24, 14); ctx.fill(); ctx.strokeStyle = 'rgba(120,90,30,.4)'; ctx.lineWidth = 4; for (let a = 26; a < c.h - 20; a += 14) { ctx.beginPath(); ctx.moveTo(c.x + 18, c.y + a); ctx.lineTo(c.x + c.w - 18, c.y + a); ctx.stroke(); } ctx.strokeStyle = '#3f6e38'; ctx.lineWidth = 8; ctx.beginPath(); ctx.roundRect(c.x + 8, c.y + 8, c.w - 16, c.h - 16, 18); ctx.stroke(); }
      else soft(c.x + c.w / 2, c.y + c.h / 2, c.w * 0.62, c.h * 0.62, 'rgba(120,170,90,.45)'); }
    // roads: gravel shoulder, asphalt, edge lines, bridges over water
    const vs = [], hs = []; for (let k = 1; k < NX; k++) vs.push(k * B); for (let k = 1; k < NY; k++) hs.push(k * B);
    const ya = Math.max(0, y0), yb = Math.min(WORLDY, y1), xa = Math.max(0, x0), xb = Math.min(WORLD, x1);
    ctx.fillStyle = 'rgba(150,132,92,.45)'; for (const L of vs) ctx.fillRect(L - R / 2 - 4, ya, R + 8, yb - ya); for (const L of hs) ctx.fillRect(xa, L - R / 2 - 4, xb - xa, R + 8);
    ctx.fillStyle = '#4a4c52'; for (const L of vs) ctx.fillRect(L - R / 2, ya, R, yb - ya); for (const L of hs) ctx.fillRect(xa, L - R / 2, xb - xa, R);
    ctx.fillStyle = 'rgba(255,255,255,.4)'; for (const L of vs) { ctx.fillRect(L - R / 2 + 4, ya, 2, yb - ya); ctx.fillRect(L + R / 2 - 6, ya, 2, yb - ya); } for (const L of hs) { ctx.fillRect(xa, L - R / 2 + 4, xb - xa, 2); ctx.fillRect(xa, L + R / 2 - 6, xb - xa, 2); }
    ctx.fillStyle = '#4a4c52'; for (const a of vs) for (const b of hs) ctx.fillRect(a - R / 2, b - R / 2, R, R);
    ctx.fillStyle = '#d9b834'; for (const L of vs) for (let y = Math.max(0, Math.floor(y0 / 40) * 40); y < Math.min(WORLDY, y1); y += 40) { if (Math.abs(((y + B / 2) % B) - B / 2) < 58) continue; ctx.fillRect(L - 2, y, 4, 22); }
    for (const L of hs) for (let x = Math.max(0, Math.floor(x0 / 40) * 40); x < Math.min(WORLD, x1); x += 40) { if (Math.abs(((x + B / 2) % B) - B / 2) < 58) continue; ctx.fillRect(x, L - 2, 22, 4); }
    // roadside tufts and bushes break up the straight road edges
    const tuft = (x, y, k) => { if (hh(x, y, k) < 0.35) return; const ci = clamp(Math.floor(x / B), 0, NX - 1), cj = clamp(Math.floor(y / B), 0, NY - 1); if (cells[ci][cj].type === 'water') return; const r = 4 + hh(x, y, k + 1) * 7; ctx.fillStyle = hh(x, y, k + 2) < 0.5 ? '#3c7a3a' : '#4f8e44'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * 0.3, r * 0.5, 0, TAU); ctx.fill(); };
    for (const L of vs) for (let y = Math.floor(ya / 34) * 34; y < yb; y += 34) { if (Math.abs(((y + B / 2) % B) - B / 2) < 62) continue; tuft(L - R / 2 - 6 - hh(L, y, 3) * 8, y + hh(L, y, 4) * 20, 7); tuft(L + R / 2 + 6 + hh(L, y, 5) * 8, y + hh(L, y, 6) * 20, 9); }
    for (const L of hs) for (let x = Math.floor(xa / 34) * 34; x < xb; x += 34) { if (Math.abs(((x + B / 2) % B) - B / 2) < 62) continue; tuft(x + hh(x, L, 3) * 20, L - R / 2 - 6 - hh(x, L, 4) * 8, 7); tuft(x + hh(x, L, 5) * 20, L + R / 2 + 6 + hh(x, L, 6) * 8, 9); }
    ctx.fillStyle = '#6b4a2c'; for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { if (!isW(i, j)) continue; if (isW(i + 1, j)) { const L = (i + 1) * B; ctx.fillRect(L - R / 2 - 4, cells[i][j].y + 30, 5, cells[i][j].h - 60); ctx.fillRect(L + R / 2 - 1, cells[i][j].y + 30, 5, cells[i][j].h - 60); } if (isW(i, j + 1)) { const L = (j + 1) * B; ctx.fillRect(cells[i][j].x + 30, L - R / 2 - 4, cells[i][j].w - 60, 5); ctx.fillRect(cells[i][j].x + 30, L + R / 2 - 1, cells[i][j].w - 60, 5); } }
  }
  function paintUrbanCell(c, i, j) {
      ctx.fillStyle = '#c6c1b6'; ctx.fillRect(c.x, c.y, c.w, c.h); ctx.strokeStyle = '#ddd8cc'; ctx.lineWidth = 3; ctx.strokeRect(c.x + 1.5, c.y + 1.5, c.w - 3, c.h - 3);
      const ix = c.x + 10, iy = c.y + 10, iw = c.w - 20, ih = c.h - 20;
      if (c.type === 'bld') { ctx.fillStyle = '#8f8b84'; ctx.fillRect(ix, iy, iw, ih); }
      else if (c.type === 'park') { ctx.fillStyle = '#5aa55a'; ctx.fillRect(ix, iy, iw, ih); ctx.fillStyle = '#d8c9a0'; ctx.fillRect(c.x + c.w / 2 - 8, iy, 16, ih); ctx.fillRect(ix, c.y + c.h / 2 - 8, iw, 16); ctx.fillStyle = 'rgba(0,0,0,.06)'; for (let k = 0; k < 14; k++) ctx.fillRect(ix + ((k * 53) % Math.floor(iw)), iy + ((k * 91) % Math.floor(ih)), 14, 8); }
      else if (c.type === 'plaza') { for (let a = 0; a < iw; a += 24) for (let b = 0; b < ih; b += 24) { ctx.fillStyle = ((a + b) / 24) % 2 ? '#d8ccac' : '#d3c6a4'; ctx.fillRect(ix + a, iy + b, Math.min(24, iw - a), Math.min(24, ih - b)); } }
      else if (c.type === 'lot') { ctx.fillStyle = '#4b4f59'; ctx.fillRect(ix, iy, iw, ih); ctx.fillStyle = 'rgba(255,255,255,.55)'; for (let a = 0; a < 6; a++) { ctx.fillRect(ix + 6 + a * 36, iy + 6, 3, 52); ctx.fillRect(ix + 6 + a * 36, iy + ih - 58, 3, 52); } }
      else if (c.type === 'house') { ctx.fillStyle = '#74b866'; ctx.fillRect(ix, iy, iw, ih); ctx.fillStyle = 'rgba(0,0,0,.05)'; for (let a = 0; a < iw; a += 32) ctx.fillRect(ix + a, iy, 16, ih); ctx.fillStyle = '#cfc7b4'; ctx.fillRect(c.x + c.w / 2 - 6, iy, 12, ih); ctx.fillRect(ix, c.y + c.h / 2 - 6, iw, 12); }
      else if (c.type === 'estate') { ctx.fillStyle = '#5fae6a'; ctx.fillRect(ix, iy, iw, ih); ctx.fillStyle = 'rgba(0,0,0,.05)'; for (let a = 0; a < iw; a += 28) ctx.fillRect(ix + a, iy, 14, ih); ctx.fillStyle = '#e6dcc0'; ctx.fillRect(c.x + c.w / 2 - 9, iy + ih * 0.3, 18, ih * 0.7); }
      else if (c.type === 'farm') { ctx.fillStyle = '#c9b060'; ctx.fillRect(ix, iy, iw, ih); ctx.fillStyle = 'rgba(120,90,30,.35)'; for (let a = 0; a < ih; a += 12) ctx.fillRect(ix, iy + a, iw, 4); }
      else if (c.type === 'forest') { ctx.fillStyle = '#3f7a3f'; ctx.fillRect(ix, iy, iw, ih); ctx.fillStyle = 'rgba(0,0,0,.1)'; for (let a = 0; a < 12; a++) ctx.fillRect(ix + (a * 47) % Math.floor(iw), iy + (a * 71) % Math.floor(ih), 18, 9); }
      else if (c.type === 'ware') { ctx.fillStyle = '#85827c'; ctx.fillRect(ix, iy, iw, ih); ctx.fillStyle = 'rgba(255,214,60,.55)'; ctx.fillRect(ix + 4, iy + ih - 8, iw - 8, 3); }
      else if (c.type === 'dock') { ctx.fillStyle = '#9b7b4e'; ctx.fillRect(ix, iy, iw, ih); ctx.strokeStyle = 'rgba(60,40,20,.5)'; ctx.lineWidth = 2; for (let a = 0; a < ih; a += 14) { ctx.beginPath(); ctx.moveTo(ix, iy + a); ctx.lineTo(ix + iw, iy + a); ctx.stroke(); } }
      else if (c.type === 'arena') { ctx.fillStyle = '#8a8c95'; ctx.fillRect(ix, iy, iw, ih); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 3; ctx.strokeRect(ix + 14, iy + 84, iw - 28, ih - 98); }
      else if (c.type === 'water') { ctx.fillStyle = '#e3d3a0'; ctx.fillRect(c.x, c.y, c.w, c.h); ctx.fillStyle = '#2b7dc2'; ctx.fillRect(c.x + 8, c.y + 8, c.w - 16, c.h - 16); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; for (let a = 0; a < c.w - 30; a += 44) for (let b = 0; b < c.h - 30; b += 36) { ctx.beginPath(); ctx.arc(c.x + 30 + a + Math.sin(time + b) * 4, c.y + 30 + b, 8, 0.2, 2.9); ctx.stroke(); } }
  }

  // ------------------------------------------------------------------ the metro region: terrain, water, towns and roads drawn block by block
  const NATURAL_T = { forest: 1, farm: 1, meadow: 1, peak: 1 };
  function drawBayGround(x0, y0, x1, y1) {
    ctx.fillStyle = '#5b8e4c'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (let gx = Math.floor(x0 / 150) * 150; gx < x1; gx += 150) for (let gy = Math.floor(y0 / 150) * 150; gy < y1; gy += 150) {
      const px = gx + hh(gx, gy, 1) * 150, py = gy + hh(gx, gy, 2) * 150, r = 70 + hh(gx, gy, 3) * 80, dk = hh(gx, gy, 4) < 0.5;
      const g = ctx.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, dk ? 'rgba(36,76,40,.34)' : 'rgba(160,200,100,.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(px - r, py - r, r * 2, r * 2); }
    const i0 = clamp(Math.floor(x0 / B), 0, NX - 1), i1 = clamp(Math.floor(x1 / B), 0, NX - 1), j0 = clamp(Math.floor(y0 / B), 0, NY - 1), j1 = clamp(Math.floor(y1 / B), 0, NY - 1);
    const isW = (i, j) => i >= 0 && j >= 0 && i < NX && j < NY && cells[i][j].type === 'water';
    // water: sandy shore, then the deep colour; neighbouring water cells merge across the road gaps
    for (let pass = 0; pass < 2; pass++) { const e = pass === 0 ? 12 : 0;
      if (pass === 1) { ctx.fillStyle = '#2f86c6'; } else ctx.fillStyle = '#dccf9e';
      for (let i = Math.max(0, i0 - 1); i <= Math.min(NX - 1, i1 + 1); i++) for (let j = Math.max(0, j0 - 1); j <= Math.min(NY - 1, j1 + 1); j++) { const c = cells[i][j]; if (c.type !== 'water') continue;
        if (pass === 1) { const wg = ctx.createLinearGradient(c.x, c.y, c.x, c.y + c.h); wg.addColorStop(0, '#3f9fd8'); wg.addColorStop(1, '#2a74b8'); ctx.fillStyle = wg; }
        ctx.beginPath(); ctx.roundRect(c.x + 8 - e, c.y + 8 - e, c.w - 16 + 2 * e, c.h - 16 + 2 * e, 46 + e); ctx.fill();
        for (const [di, dj] of [[1, 0], [0, 1]]) if (isW(i + di, j + dj)) { const n = cells[i + di][j + dj]; if (di) ctx.fillRect(c.x + c.w - 30, c.y + 30 - e, n.x - (c.x + c.w) + 60, c.h - 60 + 2 * e); else ctx.fillRect(c.x + 30 - e, c.y + c.h - 30, c.w - 60 + 2 * e, n.y - (c.y + c.h) + 60); }
        if (isW(i + 1, j) && isW(i, j + 1) && isW(i + 1, j + 1)) ctx.fillRect(c.x + c.w - 30, c.y + c.h - 30, R + 60, R + 60); } }
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const c = cells[i][j]; if (c.type !== 'water') continue;
      ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 2; for (let k = 0; k < 5; k++) { const rx = c.x + 40 + hh(i, j, 20 + k) * (c.w - 80), ry = c.y + 40 + hh(i, j, 30 + k) * (c.h - 80), rr = 8 + hh(i, j, 40 + k) * 10 + Math.sin(time * 1.4 + k) * 1.5; ctx.beginPath(); ctx.arc(rx, ry, rr, 0.3, 2.6); ctx.stroke(); } }
    // natural land and built-up blocks
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const c = cells[i][j], t = c.type; if (t === 'water') continue;
      if (t === 'forest') { soft(c.x + c.w / 2, c.y + c.h / 2, c.w * 0.7, c.h * 0.7, 'rgba(28,66,34,.26)');
        for (let k = 0; k < 14; k++) { const bx = c.x + 12 + hh(i, j, 10 + k) * (c.w - 24), by = c.y + 12 + hh(i, j, 80 + k) * (c.h - 24), r = 6 + hh(i, j, 140 + k) * 9; ctx.fillStyle = '#2c6a34'; ctx.beginPath(); ctx.arc(bx, by, r, 0, TAU); ctx.fill(); ctx.fillStyle = '#4e9446'; ctx.beginPath(); ctx.arc(bx - r * 0.25, by - r * 0.3, r * 0.6, 0, TAU); ctx.fill(); }
        if (hh(i, j, 200) < 0.5) { const rx = c.x + 30 + hh(i, j, 201) * (c.w - 60), ry = c.y + 30 + hh(i, j, 211) * (c.h - 60); ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(rx + 3, ry + 4, 13, 8, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#8c9094'; ctx.beginPath(); ctx.ellipse(rx, ry, 12, 8, 0.3, 0, TAU); ctx.fill(); } }
      else if (t === 'meadow') { soft(c.x + c.w / 2, c.y + c.h / 2, c.w * 0.68, c.h * 0.68, 'rgba(150,200,100,.4)'); const fc = ['#ffe27a', '#ff9ac8', '#ffffff', '#c9a0ff']; for (let k = 0; k < 16; k++) { ctx.fillStyle = fc[k % 4]; ctx.beginPath(); ctx.arc(c.x + 14 + hh(i, j, 70 + k) * (c.w - 28), c.y + 14 + hh(i, j, 110 + k) * (c.h - 28), 2.2, 0, TAU); ctx.fill(); } }
      else if (t === 'farm') { ctx.fillStyle = '#cdb663'; ctx.beginPath(); ctx.roundRect(c.x + 12, c.y + 12, c.w - 24, c.h - 24, 14); ctx.fill(); ctx.strokeStyle = 'rgba(120,90,30,.4)'; ctx.lineWidth = 4; for (let a = 26; a < c.h - 20; a += 14) { ctx.beginPath(); ctx.moveTo(c.x + 18, c.y + a); ctx.lineTo(c.x + c.w - 18, c.y + a); ctx.stroke(); } ctx.strokeStyle = '#3f6e38'; ctx.lineWidth = 8; ctx.beginPath(); ctx.roundRect(c.x + 8, c.y + 8, c.w - 16, c.h - 16, 18); ctx.stroke(); }
      else if (t === 'peak') { const hi = hh(i, j, 9) > 0.45; soft(c.x + c.w / 2, c.y + c.h / 2, c.w * 0.72, c.h * 0.72, hi ? 'rgba(150,152,160,.62)' : 'rgba(110,116,104,.5)');
        for (let k = 0; k < 6; k++) { const bx = c.x + 30 + hh(i, j, 300 + k) * (c.w - 60), by = c.y + 30 + hh(i, j, 310 + k) * (c.h - 60), r = 14 + hh(i, j, 320 + k) * 18; ctx.fillStyle = '#7d8088'; ctx.beginPath(); ctx.moveTo(bx - r, by + r * 0.6); ctx.lineTo(bx - r * 0.1, by - r); ctx.lineTo(bx + r, by + r * 0.6); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#b6b9c0'; ctx.beginPath(); ctx.moveTo(bx - r * 0.1, by - r); ctx.lineTo(bx + r, by + r * 0.6); ctx.lineTo(bx + r * 0.2, by + r * 0.6); ctx.closePath(); ctx.fill(); if (hi || i >= 54) { ctx.fillStyle = '#f4f7fb'; ctx.beginPath(); ctx.moveTo(bx - r * 0.1, by - r); ctx.lineTo(bx + r * 0.35, by - r * 0.25); ctx.lineTo(bx - r * 0.5, by - r * 0.3); ctx.closePath(); ctx.fill(); } } }
      else paintUrbanCell(c, i, j); }
    drawBayRoads(x0, y0, x1, y1, i0, i1, j0, j1);
  }
  function drawBayRoads(x0, y0, x1, y1, i0, i1, j0, j1) {
    const ia = Math.max(1, i0), ib = Math.min(NX - 1, i1 + 1), ja = Math.max(1, j0), jb = Math.min(NY - 1, j1 + 1), ASPH = '#4a4c52', FASP = '#3d3f46';
    const edges = [];   // [x, y, d, bits]
    for (let i = ia; i <= ib; i++) for (let j = ja; j <= jb; j++) { const b = DIST.road[i * (NY + 1) + j]; if (b & 1) edges.push([i, j, 0, b]); if (b & 2) edges.push([i, j, 1, b]); }
    const nodes = []; for (let i = ia; i <= ib; i++) for (let j = ja; j <= jb; j++) if (edgeOpen(i, j, 0) || edgeOpen(i, j, 1) || edgeOpen(i, j, 2) || edgeOpen(i, j, 3)) nodes.push([i, j]);
    // gravel shoulders
    ctx.fillStyle = 'rgba(150,132,92,.5)'; for (const [i, j, d] of edges) { if (d === 0) ctx.fillRect(i * B, j * B - R / 2 - 4, B, R + 8); else ctx.fillRect(i * B - R / 2 - 4, j * B, R + 8, B); } for (const [i, j] of nodes) ctx.fillRect(i * B - R / 2 - 4, j * B - R / 2 - 4, R + 8, R + 8);
    // bridge decks over water
    for (const [i, j, d, b] of edges) { const br = d === 0 ? b & 16 : b & 32; if (!br) continue; const fw = d === 0 ? b & 4 : b & 8; ctx.fillStyle = 'rgba(0,20,50,.28)'; if (d === 0) ctx.fillRect(i * B, j * B - R / 2 + 8, B, R + 6); else ctx.fillRect(i * B - R / 2 + 8, j * B, R + 6, B); ctx.fillStyle = fw ? '#a8adb6' : '#7a5a38'; if (d === 0) ctx.fillRect(i * B, j * B - R / 2 - 7, B, R + 14); else ctx.fillRect(i * B - R / 2 - 7, j * B, R + 14, B); }
    // asphalt
    for (const [i, j, d, b] of edges) { const fw = d === 0 ? b & 4 : b & 8; ctx.fillStyle = fw ? FASP : ASPH; if (d === 0) ctx.fillRect(i * B, j * B - R / 2, B, R); else ctx.fillRect(i * B - R / 2, j * B, R, B); }
    ctx.fillStyle = ASPH; for (const [i, j] of nodes) ctx.fillRect(i * B - R / 2, j * B - R / 2, R, R);
    for (const [i, j, d, b] of edges) { const fw = d === 0 ? b & 4 : b & 8; if (!fw) continue; ctx.fillStyle = FASP; if (d === 0) { ctx.fillRect(i * B - R / 2, j * B - R / 2, R, R); ctx.fillRect((i + 1) * B - R / 2, j * B - R / 2, R, R); } else { ctx.fillRect(i * B - R / 2, j * B - R / 2, R, R); ctx.fillRect(i * B - R / 2, (j + 1) * B - R / 2, R, R); } }
    // markings: edge lines, centre dashes, freeway barriers, crosswalks
    const nodeNear2 = v => Math.abs(((v + B / 2) % B + B) % B - B / 2) < 58;
    for (const [i, j, d, b] of edges) { const fw = d === 0 ? b & 4 : b & 8, br = d === 0 ? b & 16 : b & 32;
      if (d === 0) { const xa = Math.max(i * B, x0 - 40), xb = Math.min((i + 1) * B, x1 + 40), yy = j * B; if (xb <= xa) continue;
        ctx.fillStyle = 'rgba(255,255,255,.42)'; ctx.fillRect(xa, yy - R / 2 + 4, xb - xa, 2); ctx.fillRect(xa, yy + R / 2 - 6, xb - xa, 2);
        if (fw) { ctx.fillStyle = '#9aa0a8'; ctx.fillRect(xa, yy - 5, xb - xa, 10); ctx.fillStyle = '#d9b834'; ctx.fillRect(xa, yy - 7, xb - xa, 2); ctx.fillRect(xa, yy + 5, xb - xa, 2); ctx.fillStyle = 'rgba(255,255,255,.5)'; for (let x = Math.floor(xa / 60) * 60; x < xb; x += 60) { ctx.fillRect(x, yy - 24, 26, 2); ctx.fillRect(x + 30, yy + 22, 26, 2); } }
        else { ctx.fillStyle = '#d9b834'; for (let x = Math.floor(xa / 40) * 40; x < xb; x += 40) { if (nodeNear2(x)) continue; ctx.fillRect(x, yy - 2, 22, 4); } }
        if (br) { ctx.fillStyle = fw ? '#d6dae0' : '#5a3d20'; ctx.fillRect(xa, yy - R / 2 - 7, xb - xa, 5); ctx.fillRect(xa, yy + R / 2 + 2, xb - xa, 5); } }
      else { const ya = Math.max(j * B, y0 - 40), yb = Math.min((j + 1) * B, y1 + 40), xx = i * B; if (yb <= ya) continue;
        ctx.fillStyle = 'rgba(255,255,255,.42)'; ctx.fillRect(xx - R / 2 + 4, ya, 2, yb - ya); ctx.fillRect(xx + R / 2 - 6, ya, 2, yb - ya);
        if (fw) { ctx.fillStyle = '#9aa0a8'; ctx.fillRect(xx - 5, ya, 10, yb - ya); ctx.fillStyle = '#d9b834'; ctx.fillRect(xx - 7, ya, 2, yb - ya); ctx.fillRect(xx + 5, ya, 2, yb - ya); ctx.fillStyle = 'rgba(255,255,255,.5)'; for (let y = Math.floor(ya / 60) * 60; y < yb; y += 60) { ctx.fillRect(xx - 24, y, 2, 26); ctx.fillRect(xx + 22, y + 30, 2, 26); } }
        else { ctx.fillStyle = '#d9b834'; for (let y = Math.floor(ya / 40) * 40; y < yb; y += 40) { if (nodeNear2(y)) continue; ctx.fillRect(xx - 2, y, 4, 22); } }
        if (br) { ctx.fillStyle = fw ? '#d6dae0' : '#5a3d20'; ctx.fillRect(xx - R / 2 - 7, ya, 5, yb - ya); ctx.fillRect(xx + R / 2 + 2, ya, 5, yb - ya); } } }
    ctx.fillStyle = 'rgba(255,255,255,.8)'; for (const [i, j] of nodes) { const nx = i * B, ny = j * B; for (let k = -3; k <= 3; k++) { const o = k * 11;
      if (edgeOpen(i, j, 0) && !edgeFwy(i, j, 0)) ctx.fillRect(nx + R / 2 + 4, ny + o - 3, 16, 6); if (edgeOpen(i, j, 2) && !edgeFwy(i, j, 2)) ctx.fillRect(nx - R / 2 - 20, ny + o - 3, 16, 6);
      if (edgeOpen(i, j, 1) && !edgeFwy(i, j, 1)) ctx.fillRect(nx + o - 3, ny + R / 2 + 4, 6, 16); if (edgeOpen(i, j, 3) && !edgeFwy(i, j, 3)) ctx.fillRect(nx + o - 3, ny - R / 2 - 20, 6, 16); } }
    // freeway signs
    for (const [i, j, d, b] of edges) { const fw = d === 0 ? b & 4 : b & 8; if (!fw || (i + j) % 2) continue; const nm = DIST.bay.fwy[i + ',' + j + ',' + d]; if (!nm) continue; const sx = d === 0 ? (i + 0.5) * B : i * B - R / 2 - 38, sy = d === 0 ? j * B - R / 2 - 42 : (j + 0.5) * B;
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.roundRect(sx - 31, sy - 15, 70, 34, 6); ctx.fill(); ctx.fillStyle = '#1d5fa8'; ctx.beginPath(); ctx.roundRect(sx - 34, sy - 18, 68, 34, 6); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke(); label(nm, sx, sy + 5, 15, '#fff'); }
  }
  function drawGround(x0, y0, x1, y1) {
    if (DIST.bay) return drawBayGround(x0, y0, x1, y1);
    if (!HWY && DISTS[DIST.id].natural) return drawNatural(x0, y0, x1, y1);
    ctx.fillStyle = HWY ? '#4f8a46' : '#3a3d47'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    const i0 = clamp(Math.floor(x0 / B) - 0, 0, NX - 1), i1 = clamp(Math.floor(x1 / B), 0, NX - 1), j0 = clamp(Math.floor(y0 / B), 0, NY - 1), j1 = clamp(Math.floor(y1 / B), 0, NY - 1);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const c = cells[i][j]; if (c.type === 'wild') { ctx.fillStyle = '#4f8a46'; ctx.fillRect(c.x, c.y, c.w, c.h); ctx.fillStyle = 'rgba(0,0,0,.07)'; for (let k = 0; k < 9; k++) ctx.fillRect(c.x + (k * 97 + j * 40) % Math.floor(c.w), c.y + (k * 53 + i * 31) % Math.floor(c.h), 20, 9); continue; }
      paintUrbanCell(c, i, j);
    }
    // lane markings and crosswalks
    ctx.fillStyle = '#e9c43a';
if (!HWY) {
      for (let k = 1; k < NX; k++) { const L = k * B; if (L > x0 - 10 && L < x1 + 10) for (let y = Math.max(0, Math.floor(y0 / 40) * 40); y < Math.min(WORLDY, y1); y += 40) { if (Math.abs(((y + B / 2) % B) - B / 2) < 58) continue; ctx.fillRect(L - 2, y, 4, 22); } }
      for (let k = 1; k < NY; k++) { const L = k * B; if (L > y0 - 10 && L < y1 + 10) for (let x = Math.max(0, Math.floor(x0 / 40) * 40); x < Math.min(WORLD, x1); x += 40) { if (Math.abs(((x + B / 2) % B) - B / 2) < 58) continue; ctx.fillRect(x, L - 2, 22, 4); } }
    } else drawHighway(x0, y0, x1, y1);
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    if (!HWY) for (let i = 1; i < NX; i++) for (let j = 1; j < NY; j++) { const nx = i * B, ny = j * B; if (nx < x0 - 80 || nx > x1 + 80 || ny < y0 - 80 || ny > y1 + 80) continue; for (let k = -3; k <= 3; k++) { const o = k * 11; ctx.fillRect(nx + R / 2 + 4, ny + o - 3, 16, 6); ctx.fillRect(nx - R / 2 - 20, ny + o - 3, 16, 6); ctx.fillRect(nx + o - 3, ny + R / 2 + 4, 6, 16); ctx.fillRect(nx + o - 3, ny - R / 2 - 20, 6, 16); } }
  }
  function drawSolids(x0, y0, x1, y1, pass) {
    const i0 = clamp(Math.floor(x0 / B), 0, NX - 1), i1 = clamp(Math.floor(x1 / B), 0, NX - 1), j0 = clamp(Math.floor(y0 / B), 0, NY - 1), j1 = clamp(Math.floor(y1 / B), 0, NY - 1);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const s of cells[i][j].solids) {
      if (pass === 0) {
        if (s.kind === 'bld') bldShadow(s);
        else if (s.kind === 'pond') { rrect(s.x - 5, s.y - 5, s.w + 10, s.h + 10, 24, '#b9b19a'); rrect(s.x, s.y, s.w, s.h, 20, '#3a9ad8'); ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s.x + 25 + Math.sin(time) * 3, s.y + 22, 9, 0.2, 2.8); ctx.stroke(); ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.arc(s.x + s.w * 0.65 + Math.cos(time * 0.8) * 4, s.y + s.h * 0.6, 12 + Math.sin(time * 1.3) * 2, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
        else if (s.kind === 'fountain') { ctx.fillStyle = '#9aa0aa'; ctx.beginPath(); ctx.arc(s.x + 28, s.y + 28, 30, 0, TAU); ctx.fill(); ctx.fillStyle = '#58b8f0'; ctx.beginPath(); ctx.arc(s.x + 28, s.y + 28, 23, 0, TAU); ctx.fill(); ctx.fillStyle = '#e8f8ff'; ctx.beginPath(); ctx.arc(s.x + 28, s.y + 28, 6 + Math.sin(time * 5) * 1.5, 0, TAU); ctx.fill(); }
        else if (s.kind === 'planter') { rrect(s.x, s.y, s.w, s.h, 6, '#6a4a2a'); ctx.fillStyle = '#4fb04f'; ctx.fillRect(s.x + 3, s.y + 3, s.w - 6, s.h - 6); ctx.fillStyle = '#ff7ab8'; ctx.beginPath(); ctx.arc(s.x + 8, s.y + 9, 3, 0, TAU); ctx.arc(s.x + 16, s.y + 15, 3, 0, TAU); ctx.fill(); }
        else if (s.kind === 'crate') { const cy = 9 / TILT; ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(s.x + 4, s.y + 5, s.w, s.h); ctx.fillStyle = '#7a5a32'; ctx.fillRect(s.x, s.y + s.h - cy, s.w, cy); ctx.save(); ctx.translate(0, -cy); ctx.fillStyle = '#b5864a'; ctx.fillRect(s.x, s.y, s.w, s.h); ctx.strokeStyle = '#6a4a22'; ctx.lineWidth = 3; ctx.strokeRect(s.x + 1.5, s.y + 1.5, s.w - 3, s.h - 3); ctx.beginPath(); ctx.moveTo(s.x + 3, s.y + 3); ctx.lineTo(s.x + s.w - 3, s.y + s.h - 3); ctx.moveTo(s.x + s.w - 3, s.y + 3); ctx.lineTo(s.x + 3, s.y + s.h - 3); ctx.stroke(); ctx.restore(); }
        else if (s.kind === 'pcar') drawCarShape(s.x + s.w / 2, s.y + s.h / 2, Math.PI / 2, 46, 24, s.col, 'sedan', true);
        else if (s.kind === 'tree') { ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(s.x + 12, s.y + 14, s.r * 0.9, s.r * 0.7, 0, 0, TAU); ctx.fill(); }
      } else if (s.kind === 'bld') drawBuilding(s);
      else if (s.kind === 'tree') { const lift = 20 / TILT, cx = s.x + 8, cy = s.y + 8 - lift; ctx.fillStyle = '#5a3a22'; ctx.fillRect(s.x + 5, s.y + 4 - lift * 0.9, 6, lift * 0.9 + 6); const tg = ctx.createRadialGradient(cx - s.r * 0.35, cy - s.r * 0.4, s.r * 0.1, cx, cy, s.r); tg.addColorStop(0, '#74cf6e'); tg.addColorStop(0.55, '#3fa04a'); tg.addColorStop(1, '#25682f'); ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(cx, cy, s.r, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.beginPath(); ctx.arc(cx - s.r * 0.3, cy - s.r * 0.35, s.r * 0.45, 0, TAU); ctx.fill(); }
    }
  }
  function bldShadow(s) { const dy = (s.lv * 12 + 8) / TILT; ctx.fillStyle = 'rgba(0,0,0,.14)'; ctx.fillRect(s.x + 4, s.y + 6, s.w + dy * 0.16, s.h + dy * 0.22); }
  function drawBuilding(s) {
    const dy = (s.lv * 12 + 8) / TILT, col = s.col, fade = !INT && P.x > s.x - 16 && P.x < s.x + s.w + 16 && P.y > s.y - dy - 26 && P.y < s.y + s.h + 4;
    if (fade) ctx.globalAlpha = 0.5;
    const g = ctx.createLinearGradient(0, s.y + s.h - dy, 0, s.y + s.h); g.addColorStop(0, shade(col, 0.78)); g.addColorStop(1, shade(col, 0.5)); ctx.fillStyle = g; ctx.fillRect(s.x, s.y + s.h - dy, s.w, dy);
    ctx.fillStyle = 'rgba(255,240,175,.55)'; const rowH = dy / s.lv; for (let r = 0; r < s.lv; r++) for (let a = 10; a < s.w - 14; a += 16) ctx.fillRect(s.x + a, s.y + s.h - dy + r * rowH + rowH * 0.3, 8, rowH * 0.42);
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(s.x, s.y + s.h - 3, s.w, 3); const hg = ctx.createLinearGradient(s.x, 0, s.x + s.w, 0); hg.addColorStop(0, 'rgba(255,255,255,.1)'); hg.addColorStop(0.5, 'rgba(255,255,255,0)'); hg.addColorStop(1, 'rgba(0,0,0,.16)'); ctx.fillStyle = hg; ctx.fillRect(s.x, s.y + s.h - dy, s.w, dy);
    if (s.house) { ctx.fillStyle = '#5a3a22'; ctx.fillRect(s.x + s.w / 2 - 6, s.y + s.h - Math.min(dy * 0.75, 30), 12, Math.min(dy * 0.75, 30)); }
    ctx.save(); ctx.translate(0, -dy); drawBuilding0(s); if (s.house) { ctx.fillStyle = shade(s.col, 0.7); ctx.fillRect(s.x + 4, s.y + 4, s.w - 8, 8); } ctx.restore();
    ctx.globalAlpha = 1;
  }
  function drawBuilding0(s) {
    const col = s.col;
    const rg = ctx.createLinearGradient(s.x, s.y, s.x + s.w * 0.4, s.y + s.h); rg.addColorStop(0, shade(col, 1.12)); rg.addColorStop(1, shade(col, 0.93)); ctx.fillStyle = rg; ctx.beginPath(); ctx.roundRect(s.x, s.y, s.w, s.h, 5); ctx.fill(); ctx.strokeStyle = shade(col, 0.66); ctx.lineWidth = 2; ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(s.x + 4, s.y + 4, s.w - 8, s.h - 8, 3); ctx.stroke();
    if (s.sign) {
      const cx = s.x + s.w / 2, cy = s.y + s.h / 2; ctx.save(); ctx.translate(cx, cy);
      if (s.sign === 'hospital') { ctx.fillStyle = '#ff4a5a'; ctx.fillRect(-9, -30, 18, 60); ctx.fillRect(-30, -9, 60, 18); label('NEON GENERAL', 0, 52, 15, '#556', 'center'); }
      else if (s.sign === 'police') { starPath(0, -8, 32); ctx.fillStyle = '#ffd23f'; ctx.fill(); ctx.strokeStyle = '#223'; ctx.lineWidth = 3; ctx.stroke(); label('POLICE HQ', 0, 54, 18, '#f0f4ff'); }
      else if (s.sign === 'gun') { label('BANG & CO', 0, -6, 24, '#fff4d9'); label('GUN SHOP', 0, 22, 17, '#ffe0b0'); ctx.fillStyle = '#333'; ctx.fillRect(-26, 36, 40, 9); ctx.fillRect(-26, 36, 12, 22); }
      else if (s.sign === 'safe') { ctx.fillStyle = '#e8d8ff'; ctx.beginPath(); ctx.moveTo(-32, 8); ctx.lineTo(0, -26); ctx.lineTo(32, 8); ctx.closePath(); ctx.fill(); ctx.fillRect(-22, 8, 44, 26); ctx.fillStyle = '#8a5fb5'; ctx.fillRect(-6, 18, 12, 16); label('SAFEHOUSE', 0, 56, 17, '#f4eaff'); }
      else if (s.sign === 'garage') { label('FRESH COAT', 0, -4, 22, '#eafff6'); label('GARAGE  $150', 0, 22, 15, '#c8ffe8'); ctx.fillStyle = '#ffd23f'; ctx.fillRect(-26, 36, 52, 9); }
      else if (s.sign === 'mall') { label('NEON MALL', 0, 6, 24, '#fff'); }
      else if (s.sign === 'station') { label('LINK', 0, -4, 26, '#e8fbff'); ctx.fillStyle = '#e8fbff'; ctx.fillRect(-30, 8, 60, 20); ctx.fillStyle = '#2a6a88'; ctx.fillRect(-26, 11, 12, 8); ctx.fillRect(-8, 11, 12, 8); ctx.fillRect(10, 11, 12, 8); ctx.fillStyle = '#333'; ctx.fillRect(-30, 28, 60, 4); label('TRAINS', 0, 50, 14, '#cfeefa'); }
      else if (s.sign === 'fence') { label("RUSTY'S", 0, -8, 24, '#fff0cf'); label('PAWN  (cash for loot)', 0, 16, 13, '#ffe0a0'); ctx.fillStyle = '#ffd23f'; for (let a = -2; a <= 2; a++) { ctx.beginPath(); ctx.arc(a * 22, 40, 7, 0, TAU); ctx.fill(); } }
      else if (s.sign === 'chop') { label('CHOP SHOP', 0, -6, 24, '#fff0e0'); label('stolen cars = cash', 0, 18, 14, '#ffd0b0'); ctx.fillStyle = '#ffd23f'; ctx.fillRect(-26, 36, 52, 9); }
      else if (s.sign === 'manor') { label('HILLCREST', 0, -8, 24, '#6a5a3a'); label('MANOR', 0, 16, 20, '#6a5a3a'); ctx.fillStyle = '#d8b84a'; ctx.beginPath(); ctx.moveTo(-26, 42); ctx.lineTo(0, 28); ctx.lineTo(26, 42); ctx.closePath(); ctx.fill(); }
      else if (s.sign === 'tower') { label('SKYLINE', 0, -8, 26, '#cfe0ff'); label('TOWER', 0, 20, 22, '#cfe0ff'); ctx.fillStyle = '#ffd23f'; for (let a = -3; a <= 3; a++) ctx.fillRect(a * 24 - 5, 36, 10, 12); }
      else if (s.sign === 'jacob') { label("JACOB'S", 0, -8, 24, '#6a4a20'); label('MANSION', 0, 18, 20, '#6a4a20'); ctx.fillStyle = '#d8b84a'; ctx.beginPath(); ctx.moveTo(-26, 44); ctx.lineTo(0, 30); ctx.lineTo(26, 44); ctx.closePath(); ctx.fill(); }
      else if (s.sign === 'ranger') { label('RANGER', 0, -8, 24, '#e8ffe0'); label('STATION', 0, 18, 18, '#e8ffe0'); ctx.fillStyle = '#3a9a4a'; ctx.beginPath(); ctx.moveTo(0, 28); ctx.lineTo(-14, 52); ctx.lineTo(14, 52); ctx.closePath(); ctx.fill(); }
      else if (s.sign === 'bank') { label('NEON BANK', 0, 2, 24, '#5a4a20'); ctx.fillStyle = '#c8bfa0'; for (let a = -3; a <= 3; a++) ctx.fillRect(a * 36 - 5, 12, 10, 14); }
      ctx.restore();
    } else { ctx.fillStyle = shade(col, 0.8); const r = s.sd; if (s.w > 60 && s.h > 50) { ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.roundRect(s.x + s.w - 42 - r * 10, s.y + s.h - 34, 26, 16, 3); ctx.fill(); ctx.globalAlpha = 1; if (s.lv === 3 && s.sd > 0.6) { ctx.fillStyle = '#dde'; ctx.beginPath(); ctx.arc(s.x + s.w / 2, s.y + s.h / 2, Math.min(s.w, s.h) * 0.2, 0, TAU); ctx.fill(); ctx.strokeStyle = '#aab'; ctx.lineWidth = 2; ctx.stroke(); label('H', s.x + s.w / 2, s.y + s.h / 2 + 6, 16, '#889'); } } }
  }
  let carRaised = false;
  function drawCarShape(x, y, a, len, wid, col, model, still, c) {
    if (!world3d) return carTop(x, y, a, len, wid, col, model, still, c);
    const dead = c && c.dead > 0, body = dead ? '#555a60' : col, H = 11;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.roundRect(-len / 2 + 4, -wid / 2 + 5, len, wid, 7); ctx.fill();
    ctx.fillStyle = '#15161c'; for (const wx of [-0.3, 0.3]) for (const wy of [-1, 1]) ctx.fillRect(len * wx - 5, wy * wid / 2 - 3, 10, 6); ctx.restore();
    for (let k = 1; k <= 4; k++) { ctx.save(); ctx.translate(x, y - (k * H / 4) / TILT); ctx.rotate(a); ctx.fillStyle = shade(body, 0.5 + k * 0.05); ctx.beginPath(); ctx.roundRect(-len / 2, -wid / 2, len, wid, 7); ctx.fill(); ctx.restore(); }
    carRaised = true; carTop(x, y - H / TILT, a, len, wid, col, model, still, c); carRaised = false;
  }
  function carTop(x, y, a, len, wid, col, model, still, c) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    if (!carRaised) { ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.roundRect(-len / 2 + 3, -wid / 2 + 4, len, wid, 7); ctx.fill(); }
    const dead = c && c.dead > 0; const body = dead ? '#555a60' : col;
    rrect(-len / 2, -wid / 2, len, wid, 7, body, shade(body, 0.55), 2);
    ctx.fillStyle = shade(body, 1.16); ctx.beginPath(); ctx.roundRect(-len * 0.3, -wid * 0.42, len * 0.6, wid * 0.84, 5); ctx.fill();
    ctx.fillStyle = '#2a3a52'; ctx.beginPath(); ctx.roundRect(len * 0.1, -wid * 0.36, len * 0.14, wid * 0.72, 3); ctx.fill(); ctx.beginPath(); ctx.roundRect(-len * 0.34, -wid * 0.34, len * 0.1, wid * 0.68, 3); ctx.fill();
    ctx.fillStyle = shade(body, 0.85); ctx.beginPath(); ctx.roundRect(-len * 0.22, -wid * 0.34, len * 0.3, wid * 0.68, 4); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.beginPath(); ctx.roundRect(-len * 0.44, -wid * 0.45, len * 0.88, wid * 0.2, 4); ctx.fill(); ctx.fillStyle = 'rgba(160,210,255,.35)'; ctx.fillRect(len * 0.11, -wid * 0.34, len * 0.04, wid * 0.68);
    ctx.fillStyle = '#fff4b0'; ctx.fillRect(len / 2 - 4, -wid / 2 + 2, 4, 5); ctx.fillRect(len / 2 - 4, wid / 2 - 7, 4, 5); ctx.fillStyle = (c && c.braking) ? '#ff3030' : '#a02020'; ctx.fillRect(-len / 2, -wid / 2 + 2, 3, 5); ctx.fillRect(-len / 2, wid / 2 - 7, 3, 5);
    if (model === 'cop' || model === 'swat') { const f = c ? Math.floor(c.flash) % 2 : 0; ctx.fillStyle = model === 'swat' ? '#fff' : '#101820'; ctx.fillRect(-len * 0.3, -2, len * 0.6, 4); ctx.fillStyle = f ? '#ff3a3a' : '#3a6aff'; ctx.fillRect(-4, -wid * 0.38, 8, wid * 0.3); ctx.fillStyle = f ? '#3a6aff' : '#ff3a3a'; ctx.fillRect(-4, wid * 0.08, 8, wid * 0.3); }
    if (model === 'taxi') { ctx.fillStyle = '#222'; ctx.fillRect(-4, -5, 8, 10); ctx.fillStyle = '#fff'; ctx.fillRect(-2, -3, 4, 6); }
    if (model === 'sports') { ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(-len * 0.45, -2, len * 0.9, 1.5); ctx.fillRect(-len * 0.45, 0.5, len * 0.9, 1.5); }
    ctx.restore();
  }
  function drawWeaponShape(i) { ctx.fillStyle = '#222'; if (i === 0) { ctx.fillRect(2, -2, 14, 4); ctx.fillStyle = WEAPONS[0].col; ctx.fillRect(2, -2, 5, 4); } else if (i === 1) { ctx.fillRect(2, -2.5, 20, 5); ctx.fillStyle = WEAPONS[1].col; ctx.fillRect(2, 2, 5, 8); ctx.fillRect(8, -2.5, 8, 5); } else if (i === 2) { ctx.fillRect(0, -3, 28, 6); ctx.fillStyle = WEAPONS[2].col; ctx.fillRect(6, -3, 12, 6); ctx.fillRect(24, -4, 4, 8); } else { ctx.fillRect(-2, -2, 34, 4); ctx.fillStyle = WEAPONS[3].col; ctx.fillRect(4, -3, 10, 6); ctx.fillStyle = '#9fe8ff'; ctx.fillRect(12, -5, 7, 3); } }
  function drawPerson(x, y, a, o) {
    if (!world3d) return personTop(x, y, a, o);
    ctx.save(); ctx.translate(x, y); const sc = (o.r || 9) / 9 * 0.95; ctx.scale(sc, sc);
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(1, 1, 10, 8, 0, 0, TAU); ctx.fill();
    const skin = o.skin || '#e8c39a', fx = Math.cos(a), fy = Math.sin(a);
    if (o.lying) { ctx.fillStyle = o.shirt; ctx.beginPath(); ctx.ellipse(0, -2, 11, 5.5, 0, 0, TAU); ctx.fill(); ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(fx >= 0 ? 12 : -12, -3, 4.5, 0, TAU); ctx.fill(); ctx.fillStyle = o.hair || '#333'; ctx.beginPath(); ctx.arc(fx >= 0 ? 13 : -13, -4, 3.5, 0, TAU); ctx.fill(); ctx.restore(); return; }
    ctx.scale(1, 1 / TILT);
    const sw = o.walk ? Math.sin(o.walk) * 3 : 0;
    ctx.fillStyle = '#2a2d3a'; ctx.fillRect(-4.5, -9 + (sw > 0 ? -Math.abs(sw) : 0), 4, 9); ctx.fillRect(0.5, -9 + (sw < 0 ? -Math.abs(sw) : 0), 4, 9);
    const tg = ctx.createLinearGradient(-6, 0, 6, 0); tg.addColorStop(0, shade(o.shirt, 1.15)); tg.addColorStop(1, shade(o.shirt, 0.82)); ctx.fillStyle = tg; ctx.beginPath(); ctx.roundRect(-6, -21, 12, 14, 4); ctx.fill(); ctx.strokeStyle = shade(o.shirt, 0.6); ctx.lineWidth = 1; ctx.stroke();
    if (o.band) { ctx.fillStyle = o.band; ctx.fillRect(-6, -16, 12, 3); } if (o.badge) { ctx.fillStyle = '#ffd23f'; ctx.fillRect(1.5, -18, 3, 3.5); }
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(-7.2, -13 + sw * 0.5, 2.4, 0, TAU); ctx.arc(7.2, -13 - sw * 0.5, 2.4, 0, TAU); ctx.fill();
    if (o.gun !== undefined) { ctx.save(); ctx.translate(fx * 5, -13); ctx.rotate(Math.atan2(fy * TILT, fx)); drawWeaponShape(o.gun); ctx.restore(); }
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, -26, 6, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(80,40,20,.35)'; ctx.lineWidth = 1; ctx.stroke();
    if (fy < -0.25) { ctx.fillStyle = o.hat || o.hair || '#333'; ctx.beginPath(); ctx.arc(0, -26, 6.1, 0, TAU); ctx.fill(); }
    else { ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(fx * 2.4 - 2, -26, 0.9, 0, TAU); ctx.arc(fx * 2.4 + 2, -26, 0.9, 0, TAU); ctx.fill(); ctx.fillStyle = o.hat || o.hair || '#333'; ctx.beginPath(); ctx.arc(0, -27, 6.2, Math.PI * 1.05, Math.PI * 1.95); ctx.fill(); if (o.hat) { ctx.fillRect(-7.5, -28.5, 15, 2.5); } }
    ctx.restore();
  }
  function personTop(x, y, a, o) {
    ctx.save(); ctx.translate(x, y); const r = o.r || 9, sc = r / 9; ctx.scale(sc, sc);
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(2, 3, 11, 8, 0, 0, TAU); ctx.fill();
    ctx.rotate(o.lying ? a + 1.4 : a); if (o.lying) ctx.scale(1, 0.7);
    if (!o.lying && o.walk) { const s = Math.sin(o.walk) * 5; ctx.fillStyle = '#2a2d3a'; ctx.beginPath(); ctx.ellipse(s, -4, 5, 3, 0, 0, TAU); ctx.ellipse(-s, 4, 5, 3, 0, 0, TAU); ctx.fill(); }
    ctx.fillStyle = o.shirt; ctx.beginPath(); ctx.ellipse(0, 0, 5.5, 9.5, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = shade(o.shirt, 0.6); ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = o.skin || '#e8c39a'; ctx.beginPath(); ctx.arc(7, -6.5, 2.8, 0, TAU); ctx.arc(7, 6.5, 2.8, 0, TAU); ctx.fill();
    if (o.gun !== undefined && !o.lying) { ctx.save(); ctx.translate(4, 4); drawWeaponShape(o.gun); ctx.restore(); }
    ctx.fillStyle = o.skin || '#e8c39a'; ctx.beginPath(); ctx.arc(0, 0, 5.2, 0, TAU); ctx.fill();
    if (o.hat) { ctx.fillStyle = o.hat; ctx.beginPath(); ctx.arc(-0.5, 0, 5.4, 0, TAU); ctx.fill(); ctx.fillRect(3, -4, 5, 8); if (o.badge) { ctx.fillStyle = '#ffd23f'; ctx.fillRect(-2, -1.5, 3, 3); } }
    else { ctx.fillStyle = o.hair || '#333'; ctx.beginPath(); ctx.arc(-1.5, 0, 5, 1.2, TAU - 1.2); ctx.fill(); }
    if (o.band) { ctx.fillStyle = o.band; ctx.fillRect(-1.5, -5.4, 3, 10.8); }
    ctx.restore();
  }
  function drawPlayerChar() {
    if (P.veh) return; const down = busted > 0; drawPerson(P.x, P.y, P.a, { shirt: OUTFITS[P.outfit], skin: '#e8c39a', hat: '#222', r: P.r, gun: down || P.w === 0 ? undefined : P.w - 1, walk: Math.hypot(P.vx, P.vy) > 20 ? P.anim : 0, lying: down }); if (P.flash > 0 && !down) { const md = P.w === 4 ? 38 : P.w === 3 ? 34 : 24; ctx.fillStyle = 'rgba(255,230,140,.9)'; ctx.beginPath(); ctx.arc(P.x + Math.cos(P.a) * md, P.y + Math.sin(P.a) * md, 6, 0, TAU); ctx.fill(); } if (P.punchT > 0 && !down) { const e = Math.sin((1 - P.punchT / 0.16) * Math.PI) * 14; ctx.fillStyle = '#e8c39a'; ctx.strokeStyle = '#8a5a3a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(P.x + Math.cos(P.a) * (10 + e), P.y + Math.sin(P.a) * (10 + e), 5.5, 0, TAU); ctx.fill(); ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(P.x, P.y, 24 + e, P.a - 0.5, P.a + 0.5); ctx.stroke(); } if (P.invul > 0 && Math.floor(time * 10) % 2) { ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(P.x, P.y, 16, 0, TAU); ctx.stroke(); } 
  }
  function drawEntities(x0, y0, x1, y1) {
    const vis = e => e.x > x0 - 80 && e.x < x1 + 80 && e.y > y0 - 80 && e.y < y1 + 80;
    for (const it of items) if (vis(it)) { const bob = Math.sin(time * 4 + it.x) * 2; ctx.save(); ctx.translate(it.x, it.y + bob);
      if (it.t === 'cash') { ctx.fillStyle = '#2f9a4a'; ctx.fillRect(-9, -5, 18, 10); ctx.fillStyle = '#7aff9a'; ctx.fillRect(-7, -3, 14, 6); label('$', 0, 4, 10, '#145a28'); }
      else if (it.t === 'health') { rrect(-9, -9, 18, 18, 4, '#fff', '#c33', 2); ctx.fillStyle = '#e84a5a'; ctx.fillRect(-2.5, -6, 5, 12); ctx.fillRect(-6, -2.5, 12, 5); }
      else if (it.t === 'armor') { ctx.fillStyle = '#5a9ae0'; ctx.beginPath(); ctx.moveTo(-9, -8); ctx.lineTo(9, -8); ctx.lineTo(9, 2); ctx.lineTo(0, 10); ctx.lineTo(-9, 2); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
      else { rrect(-9, -7, 18, 14, 3, '#ffd23f', '#6a4a10', 2); label('AMMO', 0, 3, 7, '#3a2a00'); }
      ctx.restore(); }
    for (const c of cars) if (vis(c) && c !== P.veh) drawCarShape(c.x, c.y, c.a, c.len, c.wid, c.col, c.m, false, c);
    if (P.veh) drawCarShape(P.veh.x, P.veh.y, P.veh.a, P.veh.len, P.veh.wid, P.veh.col, P.veh.m, false, P.veh);
    for (const p of peds) if (vis(p)) drawPerson(p.x, p.y, p.a, { shirt: p.shirt, skin: p.skin, hair: p.hair, r: 9, walk: p.fear > 0 ? p.anim * 1.4 : p.anim * 0.6, lying: p.ko > 0 });
    for (const f of foes) if (vis(f)) { const d = f.fac === 'cop'; drawPerson(f.x, f.y, f.a, { shirt: d ? (f.kind === 'swat' ? '#2a2f3a' : '#2f5fb0') : (f.kind === 'boss' ? '#7a2bd9' : f.kind === 'brute' ? '#a8372a' : '#d9702e'), skin: '#e0b48a', hat: d ? (f.kind === 'swat' ? '#1a1d24' : '#1f3f8a') : null, badge: d && f.kind === 'cop', band: !d ? (f.kind === 'boss' ? '#ffd23f' : '#222') : null, r: f.r, gun: f.down ? undefined : (f.kind === 'brute' || f.kind === 'swat' ? 2 : f.kind === 'boss' ? 2 : 0), walk: f.anim * 0.5, lying: f.down }); if (f.kind === 'boss' && !f.down) { ctx.fillStyle = '#ffd23f'; starPath(f.x, f.y - 46 / TILT, 7); ctx.fill(); } if (f.hp < f.max && !f.down) { rrect(f.x - 14, f.y - 40 / TILT, 28, 4, 2, 'rgba(0,0,0,.6)'); rrect(f.x - 14, f.y - 40 / TILT, 28 * clamp(f.hp / f.max, 0, 1), 4, 2, f.fac === 'cop' ? '#6ac0ff' : '#ff6a5a'); } }
    drawPlayerChar();
    for (const b of bullets) { ctx.strokeStyle = b.col; ctx.lineWidth = b.pel > 1 ? 2.5 : 3.5; ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.moveTo(b.x - b.vx * 0.022, b.y - b.vy * 0.022); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.globalAlpha = 1; }
    for (const p of parts) { if (p.star) { if (!p.host) continue; const a = p.a + time * 5; ctx.fillStyle = '#ffe14a'; starPath(p.host.x + Math.cos(a) * 12, p.host.y - 12 + Math.sin(a) * 4, 4.5); ctx.fill(); continue; } ctx.globalAlpha = clamp(p.life / p.max, 0, 1); ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
  }
  function drawMarkers() {
    for (const z of zones) { const p = 0.5 + 0.5 * Math.sin(time * 3 + z.x); ctx.globalAlpha = 0.25 + p * 0.2; ctx.fillStyle = z.col; ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, TAU); ctx.fill(); ctx.globalAlpha = 0.9; ctx.strokeStyle = z.col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(z.x, z.y, z.r * (0.7 + p * 0.1), 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; shadowText(z.name, z.x, z.y - z.r - 8, 14, '#fff'); }
    const o = curObjective(); if (o && !o.none) { const p = 0.5 + 0.5 * Math.sin(time * 5), r = o.r || 40; ctx.globalAlpha = 0.28 + p * 0.2; ctx.fillStyle = o.enemy ? '#ff5a5a' : '#ffd23f'; ctx.beginPath(); ctx.arc(o.x, o.y, o.enemy ? 26 : r, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = o.enemy ? '#ff5a5a' : '#ffd23f'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(o.x, o.y, (o.enemy ? 26 : r) * (0.85 + p * 0.1), 0, TAU); ctx.stroke(); ctx.fillStyle = o.enemy ? '#ff5a5a' : '#ffd23f'; ctx.beginPath(); ctx.moveTo(o.x - 10, o.y - 44 - p * 6); ctx.lineTo(o.x + 10, o.y - 44 - p * 6); ctx.lineTo(o.x, o.y - 28 - p * 6); ctx.fill(); if (o.mission) shadowText('MISSION', o.x, o.y - 52, 14, '#ffd23f'); }
    if (M.run && M.car && !M.car.dead && P.veh !== M.car) { ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(M.car.x - 9, M.car.y - 52 - Math.sin(time * 6) * 4); ctx.lineTo(M.car.x + 9, M.car.y - 52 - Math.sin(time * 6) * 4); ctx.lineTo(M.car.x, M.car.y - 36 - Math.sin(time * 6) * 4); ctx.fill(); }
  }
  const nightC = document.createElement('canvas'); nightC.width = W; nightC.height = H; const nctx = nightC.getContext('2d');
  function darkness() { const l = 0.5 + 0.5 * Math.cos((dayT - 0.5) * TAU); return clamp((0.5 - l) * 1.5 + 0.1, 0, 0.6); }
  function drawNight() {
    const d = darkness(); if (d < 0.05) return; nctx.globalCompositeOperation = 'source-over'; nctx.fillStyle = 'rgba(6,10,40,' + d + ')'; nctx.clearRect(0, 0, W, H); nctx.fillRect(0, 0, W, H); nctx.globalCompositeOperation = 'destination-out';
    const light = (x, y, r, a) => { const sx = (x - cam.x) * cam.z + W / 2, sy = (y - cam.y) * cam.z * TILT + H / 2; if (sx < -r || sx > W + r || sy < -r || sy > H + r) return; const g = nctx.createRadialGradient(sx, sy, 0, sx, sy, r * cam.z); g.addColorStop(0, 'rgba(0,0,0,' + a + ')'); g.addColorStop(1, 'rgba(0,0,0,0)'); nctx.fillStyle = g; nctx.beginPath(); nctx.arc(sx, sy, r * cam.z, 0, TAU); nctx.fill(); };
    light(P.x, P.y, 150, 0.7); for (const c of cars) { light(c.x + Math.cos(c.a) * 55, c.y + Math.sin(c.a) * 55, 85, 0.75); } for (const z of zones) light(z.x, z.y, 120, 0.8); { const li0 = Math.max(1, Math.floor((cam.x - W / 2 / cam.z) / B)), li1 = Math.min(NX - 1, Math.ceil((cam.x + W / 2 / cam.z) / B)), lj0 = Math.max(1, Math.floor((cam.y - H / 2 / (cam.z * TILT)) / B)), lj1 = Math.min(NY - 1, Math.ceil((cam.y + H / 2 / (cam.z * TILT)) / B)); for (let i = li0; i <= li1; i++) for (let j = lj0; j <= lj1; j++) light(i * B, j * B, 110, 0.55); }
    ctx.drawImage(nightC, 0, 0);
  }
  function drawScene() {
    const sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
    world3d = true; ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(cam.z, cam.z * TILT); ctx.translate(-cam.x + sx, -cam.y + sy);
    const x0 = cam.x - W / 2 / cam.z - 40, x1 = cam.x + W / 2 / cam.z + 40, y0 = cam.y - H / 2 / (cam.z * TILT) - 40, y1 = cam.y + H / 2 / (cam.z * TILT) + 40;
    drawGround(x0, y0, x1, y1); drawSolids(x0, y0, x1, y1, 0); drawMarkers(); drawJobs(); drawEntities(x0, y0, x1, y1); drawSolids(x0, y0, x1, y1, 1);
    for (const f of floats) shadowText(f.t, f.x, f.y - 24 / TILT - (1.2 - f.life) * 30 / TILT, 15, f.c);
    ctx.restore(); world3d = false; drawNight(); vignette();
  }

  // ------------------------------------------------------------------ HUD
  const keys = new Set(), mouse = { x: W / 2, y: H / 2, down: false };
  const touch = { on: false, mv: null, aim: null, mx: 0, my: 0, ax: 1, ay: 0, btn: {}, brake: false };
  const TB = { use: { x: 880, y: 250, r: 38, t: 'USE' }, gun: { x: 880, y: 340, r: 38, t: 'GUN' }, brake: { x: 880, y: 430, r: 38, t: 'BRAKE' } };
  let curAreaId = '', areaPop = null;
  function trackArea(dt) { const ar = areaAt(P.x, P.y); if (ar.id !== curAreaId) { curAreaId = ar.id; areaPop = { t: ar.name, life: 3, id: ar.id }; } }
  const fmtDist = d => { const m = d / 10; return m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m) + ' m'; };
  function drawMini() {
    const mw = 168, mh = 168, mx = W - mw - 10, my = 10, s = 0.105; ctx.save(); ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 14); ctx.clip(); ctx.fillStyle = '#2b2e38'; ctx.fillRect(mx, my, mw, mh); ctx.translate(mx + mw / 2, my + mh / 2); ctx.scale(s, s); ctx.translate(-P.x, -P.y);
    const ci = clamp(Math.floor(P.x / B), 0, NX - 1), cj = clamp(Math.floor(P.y / B), 0, NY - 1);
    for (let i = ci - 3; i <= ci + 3; i++) for (let j = cj - 3; j <= cj + 3; j++) { if (i < 0 || j < 0 || i >= NX || j >= NY) continue; const c = cells[i][j]; ctx.fillStyle = TCOL[c.type]; ctx.fillRect(c.x, c.y, c.w, c.h); }
    for (const z of zones) { ctx.fillStyle = z.col; ctx.beginPath(); ctx.arc(z.x, z.y, 46, 0, TAU); ctx.fill(); }
    for (const c of cars) if (c.kind === 'cop' && !c.dead) { ctx.fillStyle = Math.floor(time * 4) % 2 ? '#ff4a4a' : '#4a7aff'; ctx.beginPath(); ctx.arc(c.x, c.y, 34, 0, TAU); ctx.fill(); }
    for (const f of foes) if (!f.down) { ctx.fillStyle = f.fac === 'cop' ? '#6ab0ff' : '#ff5a5a'; ctx.beginPath(); ctx.arc(f.x, f.y, 26, 0, TAU); ctx.fill(); }
    const o = curObjective(); if (o && !o.none && !o.enemy) { ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#000'; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(o.x, o.y, 54, 0, TAU); ctx.fill(); ctx.stroke(); }
    ctx.save(); ctx.translate(P.x, P.y); ctx.rotate(P.a); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(60, 0); ctx.lineTo(-40, -38); ctx.lineTo(-20, 0); ctx.lineTo(-40, 38); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); ctx.restore();
    rrect(mx, my, mw, mh, 14, null, '#ffffff66', 3); shadowText(areaAt(P.x, P.y).name, mx + mw / 2, my + mh + 18, 13, '#fff');
  }
  function drawHUD() {
    { const ms = M.run ? MISSIONS[M.idx].steps[M.step] : null; if (ms && ms.say) { const k = Math.min(1, M.t * 4) * 46; ctx.fillStyle = 'rgba(0,0,0,.88)'; ctx.fillRect(0, 0, W, k); ctx.fillRect(0, H - k, W, k); } }
    const dsp = Math.round(P.hp); rrect(10, 10, 250, 80, 12, 'rgba(12,8,24,.7)', '#ffffff30', 2);
    ctx.fillStyle = '#ff4a5a'; ctx.beginPath(); ctx.arc(30, 30, 9, 0, TAU); ctx.fill(); label('HP', 30, 34, 9, '#fff');
    rrect(46, 22, 196, 15, 7, '#3a1a24'); rrect(46, 22, 196 * clamp(P.hp / P.max, 0, 1), 15, 7, P.hp < 30 ? '#ff3a3a' : '#ff6a7a'); label('' + dsp, 144, 34, 12, '#fff');
    ctx.fillStyle = '#5a9ae0'; ctx.beginPath(); ctx.arc(30, 54, 9, 0, TAU); ctx.fill(); label('AR', 30, 57, 9, '#fff'); rrect(46, 46, 196, 11, 5, '#1a2a44'); rrect(46, 46, 196 * clamp(P.armor / 100, 0, 1), 11, 5, '#6ab0ff');
    label('$ ' + P.cash, 20, 80, 20, '#7aff9a', 'left'); if (P.haul > 0) label('HAUL $' + P.haul, 250, 80, 15, '#ffa040', 'right');
    // wanted stars
    const st = stars(), blink = lostT > 1.5 && Math.floor(time * 4) % 2; for (let k = 0; k < 5; k++) { starPath(30 + k * 28, 108, 12); if (k < st) { ctx.fillStyle = blink ? '#ffffff' : '#ffd23f'; ctx.fill(); ctx.strokeStyle = '#6a4a00'; ctx.lineWidth = 2; ctx.stroke(); } else { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fill(); ctx.strokeStyle = '#ffffff55'; ctx.lineWidth = 2; ctx.stroke(); } }
    if (st > 0 && lostT > 5) { label('Cooling off...', 20, 134, 12, '#cfe', 'left'); }
    // weapon
    const w = WEAPONS[P.w], ws = P.wp[P.w]; rrect(W - 238, H - 76, 228, 66, 12, 'rgba(12,8,24,.7)', '#ffffff30', 2); ctx.save(); ctx.translate(W - 205, H - 43); if (P.w === 0) { ctx.fillStyle = '#e8c39a'; ctx.strokeStyle = '#8a5a3a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 11, 0, TAU); ctx.fill(); ctx.stroke(); } else { ctx.scale(1.6, 1.6); drawWeaponShape(P.w - 1); } ctx.restore(); label(w.n, W - 150, H - 48, 17, '#fff', 'left'); label(P.w === 0 ? 'punch (no ammo)' : ws.ammo + ' rounds', W - 150, H - 26, 14, ws.ammo <= 0 && P.w ? '#ff7a7a' : '#ffd23f', 'left');
    drawBag();
    if (areaPop) { areaPop.life -= 1 / 60; if (areaPop.life <= 0) areaPop = null; else { const a = clamp(areaPop.life * 1.5, 0, 1); ctx.globalAlpha = a; shadowText(areaPop.t, W / 2, H - 150 - (INT ? 0 : 0), 22, '#ffe9a8'); ctx.globalAlpha = 1; } }
    // objective
    const o = curObjective(); if (o && !o.say) { const m = MISSIONS[M.idx]; rrect(W / 2 - 215, 10, 430, o.none ? 56 : 62, 12, 'rgba(12,8,24,.72)', M.run ? '#ffd23f' : '#ffffff40', 2); label(M.run ? (m.name + (MISSIONS[M.idx].steps[M.step] && MISSIONS[M.idx].steps[M.step].time ? '   ' + Math.max(0, Math.ceil(MISSIONS[M.idx].steps[M.step].time - M.t)) + 's' : '')) : 'FREE ROAM', W / 2, 30, 14, '#ffd23f'); label(o.text || '', W / 2, 52, 15, '#fff'); if (!o.none) { const dx = o.x - P.x, dy = o.y - P.y; label(fmtDist(Math.hypot(dx, dy)), W / 2, 70, 11, '#aab'); } }
    if (o && o.say) { ctx.font = '16px ' + FONT; let nl = 1, ln = ''; for (const w of o.text.split(' ')) { const t = ln + w + ' '; if (ctx.measureText(t).width > W - 400 && ln) { nl++; ln = w + ' '; } else ln = t; } const ph = 26 + nl * 20; rrect(60, H - 124 - ph, W - 360, ph, 12, 'rgba(12,8,24,.88)', '#ffd23f', 2); ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; wrap(o.text, 80, H - 124 - ph + 27, W - 400, 20); }
    // objective arrow at the screen edge
    if (o && !o.none && !o.say) { const sx = (o.x - cam.x) * cam.z + W / 2, sy = (o.y - cam.y) * cam.z * TILT + H / 2; if (sx < 20 || sx > W - 20 || sy < 80 || sy > H - 20) { const a = Math.atan2(sy - H / 2, sx - W / 2), ex = clamp(W / 2 + Math.cos(a) * 1000, 40, W - 40), ey = clamp(H / 2 + Math.sin(a) * 1000, 100, H - 40), t = Math.min((ex - W / 2) / (Math.cos(a) || 1e-6), (ey - H / 2) / (Math.sin(a) || 1e-6)); const px = W / 2 + Math.cos(a) * Math.abs(t), py = H / 2 + Math.sin(a) * Math.abs(t); ctx.save(); ctx.translate(clamp(px, 40, W - 40), clamp(py, 100, H - 40)); ctx.rotate(a); ctx.fillStyle = o.enemy ? '#ff5a5a' : '#ffd23f'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, -12); ctx.lineTo(-4, 0); ctx.lineTo(-10, 12); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); } }
    // messages and prompts
    if (msgs.length) { ctx.font = '14px ' + FONT; const MW = 330, rows = []; for (const m of msgs) { const words = m.t.split(' '); let ln = ''; const ls = []; for (const w of words) { const t = ln + w + ' '; if (ctx.measureText(t).width > MW && ln) { ls.push(ln); ln = w + ' '; } else ln = t; } ls.push(ln); rows.push({ m, ls: ls.slice(0, 3) }); }
      const tot = rows.reduce((a, r) => a + r.ls.length * 18 + 8, 0) + 8, bot = H - 130 - (o && o.say ? 110 : 0); ctx.globalAlpha = clamp(msgs[0].life * 1.5, 0, 1); rrect(20, bot - tot, MW + 28, tot, 12, 'rgba(12,8,24,.62)'); let yy = bot - tot + 8; ctx.textAlign = 'left';
      for (const r of rows) { ctx.globalAlpha = clamp(r.m.life * 1.5, 0, 1); ctx.fillStyle = r.m.c; for (const l of r.ls) { ctx.fillText(l, 34, yy + 13); yy += 18; } yy += 8; } ctx.globalAlpha = 1; }
    const hint = promptText(); if (hint && busted <= 0) { rrect(W / 2 - 150, H - 108, 300, 34, 10, 'rgba(12,8,24,.8)', '#ffd23f', 2); label(hint, W / 2, H - 85, 15, '#fff'); }
    if (P.veh) { const c = P.veh; label(Math.round(Math.abs(c.v) * 0.42) + ' km/h', 20, H - 46, 22, '#fff', 'left'); rrect(20, H - 36, 120, 9, 4, '#222'); rrect(20, H - 36, 120 * clamp(c.hp / c.max, 0, 1), 9, 4, c.hp < c.max * 0.35 ? '#ff4a4a' : '#7aff9a'); }
    if (!INT) drawMini();
    if (banner) { const t = banner.life, a = clamp(Math.min(t, banner.start ? 1 : 1), 0, 1); ctx.globalAlpha = Math.min(1, t * 1.5); shadowText(banner.t, W / 2, H * 0.3, banner.good ? 40 : 32, banner.good ? '#ffd23f' : banner.bad ? '#ff5a5a' : '#fff'); if (banner.sub) shadowText(banner.sub, W / 2, H * 0.3 + 30, 17, '#fff'); ctx.globalAlpha = 1; }
    if (busted > 0) { ctx.fillStyle = 'rgba(0,0,0,' + clamp((3.2 - busted) * 0.4, 0, 0.55) + ')'; ctx.fillRect(0, 0, W, H); if (busted < 2.9) shadowText(P.cause, W / 2, H / 2, 72, P.cause === 'BUSTED!' ? '#6ab0ff' : '#ff7a5a'); }
    if (P.flash2 > 0) { ctx.fillStyle = 'rgba(255,0,0,' + P.flash2 * 1.6 + ')'; ctx.fillRect(0, 0, W, H); }
    if (garageT > 0.1) { ctx.fillStyle = 'rgba(0,0,0,' + Math.min(0.6, garageT * 0.6) + ')'; ctx.fillRect(0, 0, W, H); }
  }
  const BX = (W - 446) / 2, BY = H - 56;
  const bagSlotAt = (x, y) => { if (y < BY || y > BY + 46) return -1; const k = Math.floor((x - BX) / 50); return k >= 0 && k < 9 && x - BX - k * 50 <= 46 ? k : -1; };
  function drawBag() {
    for (let k = 0; k < 9; k++) {
      const x = BX + k * 50, y = BY, s = P.bag[k], eq = s && s.t === 'gun' && s.w === P.w; rrect(x, y, 46, 46, 10, eq ? 'rgba(60,48,10,.85)' : s ? 'rgba(12,8,24,.72)' : 'rgba(12,8,24,.28)', eq ? '#ffd23f' : s ? '#ffffff40' : '#ffffff14', eq ? 3 : 2); label('' + (k + 1), x + 7, y + 12, 10, s ? '#ffffffaa' : '#ffffff40', 'left');
      if (!s) continue; ctx.save(); ctx.translate(x + 23, y + 24);
      if (s.t === 'gun') { ctx.scale(1.25, 1.25); ctx.translate(-12, 0); drawWeaponShape(s.w - 1); ctx.restore(); label('' + P.wp[s.w].ammo, x + 23, y + 41, 11, P.wp[s.w].ammo <= 0 ? '#ff7a7a' : '#ffd23f'); continue; }
      if (s.t === 'loot') { ctx.fillStyle = '#8a5a2a'; ctx.beginPath(); ctx.arc(0, 3, 10, 0, TAU); ctx.fill(); ctx.fillStyle = '#c99a5a'; ctx.fillRect(-4, -11, 8, 6); label('$', 0, 8, 14, '#ffe08a'); ctx.restore(); label('x' + s.n, x + 38, y + 41, 12, '#fff', 'right'); continue; }
      if (s.t === 'med') { rrect(-10, -10, 20, 20, 4, '#fff', '#c33', 2); ctx.fillStyle = '#e84a5a'; ctx.fillRect(-3, -7, 6, 14); ctx.fillRect(-7, -3, 14, 6); } else { ctx.fillStyle = '#5a9ae0'; ctx.beginPath(); ctx.moveTo(-10, -9); ctx.lineTo(10, -9); ctx.lineTo(10, 2); ctx.lineTo(0, 11); ctx.lineTo(-10, 2); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.restore(); label('x' + s.n, x + 38, y + 41, 12, '#fff', 'right');
    }
    label('0 = fists', BX + 446, BY - 5, 10, '#ffffff88', 'right');
  }
  function wrap(t, x, y, mw, lh) { const words = t.split(' '); let line = ''; for (const w of words) { const test = line + w + ' '; if (ctx.measureText(test).width > mw && line) { ctx.fillText(line, x, y); line = w + ' '; y += lh; } else line = test; } ctx.fillText(line, x, y); }
  function promptText() {
    const K = touch.on ? 'USE' : 'E'; if (INT) { const sp = intSpot(), tn = talkNpc(); if (tn && !(sp && sp.hold)) return K + ': Talk to ' + tn.name; if (!sp) return ''; if (sp.id === 'board') { const tr = trainAt(); return tr.at === INT.stop ? K + ': Board the train ($' + TFARE + ', leaves in ' + Math.ceil(tr.dwell) + 's)' : 'Waiting... next train in ' + Math.ceil(nextTrainIn(INT.stop)) + 's'; } if (sp.id === 'doors') { const tr = trainAt(); return tr.at >= 0 ? K + ': Get off at ' + STOPN[tr.at] : 'Doors closed. Next stop: ' + STOPN[tr.to] + ' in ' + Math.ceil(tr.eta) + 's'; } if (sp.hold) return clock < (crimeCd[ck(sp.id)] || 0) ? 'Already cleaned out. Come back later.' : 'HOLD ' + K + ': ' + sp.label; return K + ': ' + sp.label; }
    if (P.veh) { const z2 = nearZone(); return z2 && z2.id === 'chop' ? 'Chop shop: slow down inside the ring' : ''; }
    const jt = holdTarget(); if (jt) return 'HOLD ' + K + ': ' + jt.label;
    const z = nearZone(); if (z) { if (ENTER[z.id]) return K + ': Enter ' + z.name; if (z.id === 'station') return K + ': Link light rail station'; if (z.id === 'ramp') return 'Highway: drive a car in here'; if (z.id === 'garage') return 'Drive a car in here!'; if (z.id === 'chop') return 'Drive a stolen car in here for cash'; }
    const c = nearestCar(58); if (c && !c.dead) return (touch.on ? 'USE' : 'E') + ': Get in car'; return '';
  }
  function drawTouch() {
    if (!touch.on || state !== S.PLAY) return;
    const stick = (o, col) => { ctx.globalAlpha = 0.28; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(o.ox, o.oy, 60, 0, TAU); ctx.fill(); ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(o.kx, o.ky, 28, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; };
    if (touch.mv) stick(touch.mv, '#9fd8ff'); else { ctx.globalAlpha = 0.18; ctx.fillStyle = '#9fd8ff'; ctx.beginPath(); ctx.arc(120, 500, 50, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; label(P.veh ? 'DRIVE' : 'MOVE', 120, 506, 14, 'rgba(255,255,255,.55)'); }
    if (touch.aim) stick(touch.aim, '#ff9a8a'); else if (!P.veh) { ctx.globalAlpha = 0.18; ctx.fillStyle = '#ff9a8a'; ctx.beginPath(); ctx.arc(700, 500, 50, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; label('AIM+FIRE', 700, 506, 14, 'rgba(255,255,255,.55)'); }
    for (const k in TB) { if (k === 'brake' && !P.veh) continue; const b = TB[k]; ctx.globalAlpha = 0.5; ctx.fillStyle = k === 'use' ? '#ffd23f' : k === 'gun' ? '#9ad0ff' : '#ff8a6a'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; label(b.t, b.x, b.y + 5, 14, '#101018'); }
  }

  // ------------------------------------------------------------------ menus
  function drawMenu() {
    drawScene(); ctx.fillStyle = 'rgba(8,6,20,.72)'; ctx.fillRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, 90, 0, 200); g.addColorStop(0, '#ffe14a'); g.addColorStop(1, '#ff4a2a'); ctx.font = 'bold 120px ' + FONT; ctx.textAlign = 'center'; ctx.lineWidth = 12; ctx.strokeStyle = '#1a0a24'; ctx.lineJoin = 'round'; ctx.strokeText('WANTED', W / 2, 190); ctx.fillStyle = g; ctx.fillText('WANTED', W / 2, 190);
    for (let k = 0; k < 5; k++) { starPath(W / 2 - 100 + k * 50, 236, 15 + Math.sin(time * 3 + k) * 1.5); ctx.fillStyle = '#ffd23f'; ctx.fill(); ctx.strokeStyle = '#1a0a24'; ctx.lineWidth = 3; ctx.stroke(); }
    label('Make your name in Neon Bay', W / 2, 282, 20, '#e8e0ff');
    const has = (() => { try { return !!localStorage.getItem('wantedSave'); } catch (e) { return false; } })();
    button(has ? 'CONTINUE' : 'PLAY', W / 2 - 130, 310, 260, 58, () => startGame(!has ? true : false), '#ffcc33');
    if (has) button('NEW GAME', W / 2 - 130, 380, 260, 48, () => startGame(true), '#ff8a5a');
    rrect(W / 2 - 250, has ? 448 : 394, 500, 118, 12, 'rgba(12,8,24,.7)', '#ffffff30', 2);
    const ly = has ? 472 : 418; label('WASD move/drive  ·  Mouse aim + click to shoot  ·  E use / enter car', W / 2, ly, 14, '#ddd'); label('1-9 backpack slots  ·  0 fists  ·  Q switch  ·  Shift sprint  ·  Space handbrake  ·  P pause', W / 2, ly + 22, 14, '#ddd'); label('Run missions, earn cash, buy guns, stay out of jail.', W / 2, ly + 48, 14, '#ffd23f'); label('Cartoon action: no blood, knocked-out characters see stars.', W / 2, ly + 70, 13, '#aab');
    rrect(24, H - 60, 118, 40, 8, '#101018', '#fff', 2); label('TEEN 12+', 83, H - 34, 18, '#fff');
  }
  function drawShop() {
    ctx.fillStyle = 'rgba(8,6,20,.94)'; ctx.fillRect(0, 0, W, H); label('BANG & CO', W / 2, 62, 40, '#ffb35a'); label('Cash: $' + P.cash, W / 2, 94, 22, '#7aff9a');
    label('Backpack: ' + P.bag.filter(Boolean).length + ' / 9 slots', W / 2 + 230, 94, 16, '#cfe');
    const row = (i, w, y) => {
      rrect(110, y, 740, 56, 12, 'rgba(255,255,255,.08)', w.col, 2); ctx.save(); ctx.translate(160, y + 28); ctx.scale(2, 2); drawWeaponShape(i - 1); ctx.restore(); label(w.n, 230, y + 25, 21, '#fff', 'left'); const st = P.wp[i];
      label(st.own ? 'In your backpack · ' + st.ammo + ' / ' + w.max + ' rounds' : 'Takes 1 backpack slot', 230, y + 45, 13, '#bbc', 'left');
      if (!st.own) button('BUY $' + pm(w.price), 640, y + 6, 190, 44, () => { if (bagFree() < 0) shopMsg = 'Backpack is full!'; else if (P.cash >= pm(w.price)) { P.cash -= pm(w.price); addGunToBag(i); st.ammo = w.pack * 2; P.w = i; shopMsg = w.n + ' bought!'; blip(700, 0.15, 'triangle', 0.06, 1.5); } else { shopMsg = 'Not enough cash.'; blip(180, 0.15, 'square', 0.05, 0.6); } }, P.cash >= pm(w.price) && bagFree() >= 0 ? '#7aff9a' : '#aaa');
      else button('+' + w.pack + ' AMMO $' + pm(w.packPrice), 600, y + 6, 230, 44, () => { if (st.ammo >= w.max) shopMsg = 'Already full.'; else if (P.cash >= pm(w.packPrice)) { P.cash -= pm(w.packPrice); st.ammo = Math.min(w.max, st.ammo + w.pack); shopMsg = 'Ammo loaded.'; blip(500, 0.1, 'triangle', 0.05, 1.3); } else shopMsg = 'Not enough cash.'; }, P.cash >= pm(w.packPrice) ? '#ffd23f' : '#aaa');
    };
    for (let i = 1; i < 5; i++) row(i, WEAPONS[i], 112 + (i - 1) * 62);
    const stack = (t, name, price, y, col, msg) => { rrect(110, y, 740, 56, 12, 'rgba(255,255,255,.08)', col, 2); label(name, 140, y + 25, 21, '#fff', 'left'); label('Stacks up to 5 per slot · use it with its number key', 140, y + 45, 13, '#bbc', 'left'); button('BUY $' + price, 640, y + 6, 190, 44, () => { if (P.cash < price) shopMsg = 'Not enough cash.'; else if (!addStack(t)) shopMsg = 'Backpack is full!'; else { P.cash -= price; shopMsg = msg; blip(600, 0.12, 'sine', 0.05, 1.5); } }, P.cash >= price ? col : '#aaa'); };
    stack('med', 'Medkit (+45 HP)', pm(60), 112 + 4 * 62, '#ff8aa0', 'Medkit in your backpack.'); stack('armor', 'Armor Vest (+50 armor)', pm(150), 112 + 5 * 62, '#6ab0ff', 'Armor vest in your backpack.');
    label(shopMsg, W / 2, 566, 18, '#ffd23f'); button('DONE', W / 2 - 90, 580, 180, 44, () => { state = S.PLAY; }, '#ff8a5a');
  }
  function drawPause() { ctx.fillStyle = 'rgba(8,6,20,.7)'; ctx.fillRect(0, 0, W, H); label('PAUSED', W / 2, 230, 64, '#ffd23f'); button('RESUME', W / 2 - 120, 270, 240, 52, () => { state = S.PLAY; }, '#ffcc33'); button('SAVE & QUIT', W / 2 - 120, 336, 240, 52, () => { save(); state = S.MENU; }, '#ff8a5a'); }

  // ------------------------------------------------------------------ main update / draw
  function readInput() {
    inp.hold = keys.has('KeyE') || Object.values(touch.btn).includes('use');
    if (touch.on) {
      inp.mx = touch.mx; inp.my = touch.my; inp.fire = touch.aim !== null && state === S.PLAY; inp.aimA = touch.aim ? Math.atan2(touch.ay, touch.ax) : ((touch.mx || touch.my) ? Math.atan2(touch.my, touch.mx) : P.a); inp.brake = touch.brake; inp.sprint = Math.hypot(touch.mx, touch.my) > 0.97;
    } else {
      inp.mx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0); inp.my = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
      inp.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight'); inp.brake = keys.has('Space'); inp.aimA = null; inp.ax = (mouse.x - W / 2) / cam.z + cam.x; inp.ay = (mouse.y - H / 2) / (cam.z * TILT) + cam.y; inp.fire = mouse.down && state === S.PLAY;
    }
  }
  function update(dt, menu) {
    time += dt; dayT = (dayT + dt / 320) % 1; flowT -= dt; rampCd -= dt; clock += dt;
    if (trans && !menu) { trans.t += dt; if (!trans.done && trans.t >= trans.dur / 2) { trans.done = true; trans.fn(); } if (trans.t >= trans.dur) trans = null; inp.act = false; return; }
    if (!menu) { if (busted > 0) { busted -= dt; if (busted <= 0) respawnPlayer(); } readInput(); playerUpdate(dt); holdUpdate(dt); chopCheck(dt);
    }
    if (INT) { interiorUpdate(dt); updateBullets(dt); } else {
    if (flowT <= 0) { computeFlow(); flowT = 0.5; }
    for (const c of cars) { if (c === P.veh) continue; if (c.kind === 'traffic') trafficAI(c, dt); else if (c.kind === 'cop' && !c.dead) copAI(c, dt); else stepCar(c, 0, 0, true, dt); }
    collideCars(); carHits(dt); updatePeds(dt); updateFoes2(dt); updateBullets(dt); updateItems(dt); manage(dt); if (!menu) tickMission(dt); if (!menu) trackArea(dt); }
    inp.act = false;
    for (const p of parts) { p.life -= dt; if (!p.star) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.pow(0.05, dt); p.vy *= Math.pow(0.05, dt); } } parts = parts.filter(p => p.life > 0 && (!p.star || (p.host && (p.host.ko > 0 || p.host.down)))); if (parts.length > 400) parts.splice(0, parts.length - 400);
    for (const f of floats) f.life -= dt; floats = floats.filter(f => f.life > 0); for (const m of msgs) m.life -= dt; msgs = msgs.filter(m => m.life > 0); if (banner) { banner.life -= dt; if (banner.life <= 0) banner = null; }
    shake = Math.max(0, shake - dt * 28);
    if (menu) { P.x = cam.x; P.y = cam.y; }
    else if (INT) { const d = INT.def, hw = W / 2 / cam.z, hh = H / 2 / (cam.z * TILT); cam.z = 1.4; cam.x = d.w < hw * 2 ? d.w / 2 : clamp(P.x, hw, d.w - hw); cam.y = d.h < hh * 2 ? d.h / 2 : clamp(P.y, hh, d.h - hh); }
    else { const lead = P.veh ? Math.abs(P.veh.v) * 0.3 : 0, tx = P.x + Math.cos(P.a) * (P.veh ? lead : 0), ty = P.y + Math.sin(P.a) * (P.veh ? lead : 0), tz = P.veh ? 1.2 - Math.min(0.3, Math.abs(P.veh.v) / 330 * 0.3) : 1.4; cam.x += (tx - cam.x) * Math.min(1, dt * 5); cam.y += (ty - cam.y) * Math.min(1, dt * 5); cam.z += (tz - cam.z) * Math.min(1, dt * 2); }
  }
  function startGame(fresh) {
    freshPlayer(); M = { idx: 0, step: -1, run: false, t: 0, car: null, sayT: 0, spawned: false, jobs: 0 }; dayT = 0.3; if (!fresh) loadSave(); useDistrict('bay'); trans = null; clock = 30; rampCd = 0; hold = null; crimeCd = {}; for (const id in WORLDS) for (const j of WORLDS[id].jobs) j.until = 0;
    cars = []; peds = []; foes = []; bullets = []; items = []; parts = []; floats = []; msgs = []; banner = null; busted = 0; garageT = 0; INT = null;
    { const tz = zoneBy('tower', 0, 0); P.x = tz.x - 110; P.y = tz.y + 8; } P.a = 0; P.vx = P.vy = 0; P.kills = fresh ? 0 : P.kills; cam.x = P.x; cam.y = P.y; cam.z = 1.4; state = S.PLAY;
    for (let k = 0; k < 40; k++) { spawnTraffic(); spawnPed(); spawnItem(); } computeFlow(); if (fresh) say('You only have your fists (left click to punch). Walk to the yellow marker at Skyline Tower and talk to the Boss.', '#ffd23f');
  }
  function draw() {
    buttons = [];
    if (state === S.MENU) drawMenu(); else { if (INT) drawInterior(); else drawScene(); drawHUD(); drawHold(); drawTouch(); if (showMap && !INT) drawFullMap(); if (state === S.SHOP) drawShop(); else if (state === S.BANK) drawBank(); else if (state === S.TRAIN) drawTrain(); else if (state === S.TALK) drawTalk(); else if (state === S.PAUSE) drawPause(); if (trans) drawTrans(); }
  }
  let last = performance.now(), menuT = 0;
  function frame(now) {
    const dt = Math.min(0.033, (now - last) / 1000); last = now;
    if (state === S.PLAY) { if (!showMap) update(dt, false); } else if (state === S.MENU) { menuT += dt; cam.x = 22 * B + ((menuT * 70) % (8 * B)); cam.y = 31 * B; cam.z = 1; update(dt, true); }
    draw(); requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------------ input events
  function mpos(ev) { const r = cv.getBoundingClientRect(); mouse.x = (ev.clientX - r.left) / r.width * W; mouse.y = (ev.clientY - r.top) / r.height * H; }
  cv.addEventListener('mousemove', ev => { touch.on = false; mpos(ev); });
  cv.addEventListener('mousedown', ev => { touch.on = false; mpos(ev); mouse.down = true; ac(); if (state === S.PLAY) { const bs = bagSlotAt(mouse.x, mouse.y); if (bs >= 0) { useSlot(bs); mouse.down = false; return; } } for (const b of buttons) if (mouse.x > b.x && mouse.x < b.x + b.w && mouse.y > b.y && mouse.y < b.y + b.h) { b.fn(); mouse.down = false; blip(520, 0.06, 'triangle', 0.04, 1); break; } });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  cv.addEventListener('contextmenu', ev => ev.preventDefault());
  cv.addEventListener('wheel', ev => { if (state === S.PLAY) { P.swap = ev.deltaY > 0 ? 1 : -1; ev.preventDefault(); } }, { passive: false });
  window.addEventListener('keydown', ev => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(ev.code)) ev.preventDefault(); if (ev.repeat) return; keys.add(ev.code); ac();
    if (ev.code === 'KeyN') muted = !muted; if (ev.code === 'KeyZ' && showMap) mapMode = mapMode === 'world' ? 'local' : 'world'; if (ev.code === 'KeyM' && state === S.PLAY && !INT) { showMap = !showMap; if (showMap) mapMode = 'world'; ev.preventDefault(); } else if (ev.code === 'Escape' && showMap) showMap = false;
    if (state === S.MENU && (ev.code === 'Enter')) startGame(false);
    else if (state === S.PLAY) { if (ev.code === 'KeyE') inp.act = true; else if (ev.code === 'KeyQ') P.swap = 1; else if (ev.code >= 'Digit1' && ev.code <= 'Digit9') inp.pick = +ev.code.slice(5) - 1; else if (ev.code === 'Digit0') inp.pick = 99; else if (ev.code === 'KeyP' || ev.code === 'Escape') { state = S.PAUSE; engine(false, 0); } }
    else if (state === S.TALK) { if (ev.code === 'Escape') { state = S.PLAY; talk = null; } else if (ev.code >= 'Digit1' && ev.code <= 'Digit9') chooseTalk(+ev.code.slice(5) - 1); }
    else if (state === S.PAUSE && (ev.code === 'KeyP' || ev.code === 'Escape')) state = S.PLAY;
    else if ((state === S.SHOP || state === S.BANK || state === S.TRAIN) && (ev.code === 'Escape' || ev.code === 'KeyE')) state = S.PLAY;
  });
  window.addEventListener('keyup', ev => keys.delete(ev.code));
  window.addEventListener('blur', () => { keys.clear(); mouse.down = false; if (state === S.PLAY) { state = S.PAUSE; engine(false, 0); } });
  // touch: left thumb moves / drives, right thumb aims and fires, buttons for USE / GUN / BRAKE, menus are tappable
  const tpos = t => { const r = cv.getBoundingClientRect(); return { x: (t.clientX - r.left) / r.width * W, y: (t.clientY - r.top) / r.height * H }; };
  const stickVec = (o, p) => { let dx = p.x - o.ox, dy = p.y - o.oy; const m = Math.hypot(dx, dy), Rr = 60; if (m > Rr) { dx = dx / m * Rr; dy = dy / m * Rr; } return { x: dx / Rr, y: dy / Rr, kx: o.ox + dx, ky: o.oy + dy }; };
  cv.addEventListener('touchstart', ev => {
    ev.preventDefault(); touch.on = true; ac();
    for (const t of ev.changedTouches) { const p = tpos(t);
      if (state === S.PLAY) {
        const bs = bagSlotAt(p.x, p.y); if (bs >= 0) { useSlot(bs); continue; }
        let hit = false; for (const k in TB) { if (k === 'brake' && !P.veh) continue; if (Math.hypot(p.x - TB[k].x, p.y - TB[k].y) < TB[k].r + 14) { touch.btn[t.identifier] = k; if (k === 'use') inp.act = true; else if (k === 'gun') P.swap = 1; else touch.brake = true; hit = true; } }
        if (hit) continue;
        if (p.x < W / 2) { if (!touch.mv) touch.mv = { id: t.identifier, ox: p.x, oy: p.y, kx: p.x, ky: p.y }; }
        else if (!touch.aim && !P.veh) { touch.aim = { id: t.identifier, ox: p.x, oy: p.y, kx: p.x, ky: p.y }; touch.ax = Math.cos(P.a); touch.ay = Math.sin(P.a); }
      } else for (const b of buttons) if (p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h) { b.fn(); blip(520, 0.06, 'triangle', 0.04, 1); break; }
    }
  }, { passive: false });
  cv.addEventListener('touchmove', ev => {
    ev.preventDefault();
    for (const t of ev.changedTouches) { const p = tpos(t);
      if (touch.mv && touch.mv.id === t.identifier) { const v = stickVec(touch.mv, p); touch.mx = Math.abs(v.x) < 0.12 ? 0 : v.x; touch.my = Math.abs(v.y) < 0.12 ? 0 : v.y; touch.mv.kx = v.kx; touch.mv.ky = v.ky; }
      else if (touch.aim && touch.aim.id === t.identifier) { const v = stickVec(touch.aim, p); if (Math.hypot(v.x, v.y) > 0.2) { const m = Math.hypot(v.x, v.y); touch.ax = v.x / m; touch.ay = v.y / m; } touch.aim.kx = v.kx; touch.aim.ky = v.ky; }
    }
  }, { passive: false });
  const tEnd = ev => { ev.preventDefault(); for (const t of ev.changedTouches) { if (touch.mv && touch.mv.id === t.identifier) { touch.mv = null; touch.mx = 0; touch.my = 0; } if (touch.aim && touch.aim.id === t.identifier) touch.aim = null; if (touch.btn[t.identifier] === 'brake') touch.brake = false; delete touch.btn[t.identifier]; } };
  cv.addEventListener('touchend', tEnd, { passive: false }); cv.addEventListener('touchcancel', tEnd, { passive: false });

  // ------------------------------------------------------------------ boot
  WORLDS.bay = buildWorld('bay'); useDistrict('bay'); initStops(); buildMissions(); freshPlayer(); { const tz = zoneBy('tower', 0, 0); P.x = cam.x = tz.x - 110; P.y = cam.y = tz.y + 8; }
  requestAnimationFrame(frame);
  if (location.hash === '#debug') window.__w = { openTalk, chooseTalk, talkChoices, flags: () => P.flags, talkState: () => talk, trainAt, STOPS, boardTrain, leaveTrain, bossTalk, setClock: v => { clock = v; }, startMission, spawnCop, clock: () => clock, enterCar: enterCar, useDistrict, arrive, WORLDS, DISTS, DIST: () => DIST, trans: () => trans, jobs: () => jobs, dims: () => [NX, NY, WORLD, WORLDY], rideTo, openTrain, INT: () => INT, enterBuilding, exitInterior, interiorAct, INTERIORS, intSpot, stars, P, S, cars: () => cars, peds: () => peds, foes: () => foes, items: () => items, bullets: () => bullets, M: () => M, MISSIONS, st: () => ({ state, heat, stars: stars(), busted, hp: P.hp, cash: P.cash, nCars: cars.length, nPeds: peds.length, nFoes: foes.length }), step: (dt, n) => { for (let k = 0; k < (n || 1); k++) update(dt || 1 / 60, false); }, startGame, inp, addHeat, zones, zoneBy, cells, solidsNear, pushOut, enterCar, exitCar, nearZone, bust, WEAPONS, startMission, passMission, B, NX: () => NX, keys, touch, setHeat: v => { heat = v; }, setState: s => { state = s; }, draw, node, pointSolid };
})();
