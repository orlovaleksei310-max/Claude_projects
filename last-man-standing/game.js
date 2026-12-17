/* LAST MAN STANDING - a 3D battle royale against bots (the 3D view is in render3d.js).
   Ride the battle bus, jump, loot, build walls, and outlast 29 bots while the storm closes in. Last one alive wins. */
(() => {
  'use strict';
  let R3 = null; const cv = document.getElementById('c'), ctx = cv.getContext('2d'), W = 960, H = 640, TAU = Math.PI * 2;
  const SS = Math.min(2, Math.max(1, window.devicePixelRatio || 1)); cv.width = W * SS; cv.height = H * SS; ctx.setTransform(SS, 0, 0, SS, 0, 0);
  const rnd = (a, b) => a + Math.random() * (b - a), rint = (a, b) => Math.floor(rnd(a, b + 1)), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), pick = a => a[Math.floor(Math.random() * a.length)], hyp = Math.hypot;
  function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  // ---------------------------------------------------------------- audio
  let AC = null, muted = false;
  function blip(f, d, type, vol, slide) { if (muted) return; try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const o = AC.createOscillator(), g = AC.createGain(); o.type = type || 'square'; o.frequency.value = f; if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), AC.currentTime + d); g.gain.value = vol || 0.05; g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + d); o.connect(g); g.connect(AC.destination); o.start(); o.stop(AC.currentTime + d); } catch (e) { /* no audio */ } }
  const soundAt = (x, y, f, d, type, vol, slide) => { const k = hyp(x - cam.x, y - cam.y); if (k < 900) blip(f, d, type, (vol || 0.05) * (1 - k / 900), slide); };
  // ---------------------------------------------------------------- data
  const MAP = 10800, CX = 5400, CY = 5400, IR = 5175, GC = 200, GN = MAP / GC;
  const WEAP = {
    pick: { name: 'Pickaxe', melee: true, dmg: 25, rate: 0.5, rng: 56, val: 0 },
    pistol: { name: 'Pistol', dmg: 19, rate: 0.34, mag: 12, spread: 0.03, ammo: 'light', spd: 950, life: 0.7, pel: 1, reload: 1.2, val: 3, rng: 380, col: '#9aa' },
    smg: { name: 'SMG', dmg: 11, rate: 0.075, mag: 30, spread: 0.09, ammo: 'light', spd: 1000, life: 0.55, pel: 1, reload: 1.8, val: 5, rng: 330, col: '#cc9' },
    ar: { name: 'Assault Rifle', dmg: 21, rate: 0.13, mag: 30, spread: 0.045, ammo: 'med', spd: 1150, life: 0.9, pel: 1, reload: 2.1, val: 6, rng: 700, col: '#9c9' },
    shotgun: { name: 'Shotgun', dmg: 10, rate: 0.85, mag: 6, spread: 0.2, ammo: 'shell', spd: 1000, life: 0.38, pel: 8, reload: 2.6, val: 5, rng: 230, col: '#d98' },
    sniper: { name: 'Sniper', dmg: 85, rate: 1.3, mag: 1, spread: 0.004, ammo: 'heavy', spd: 2400, life: 1.2, pel: 1, reload: 2.2, val: 7, rng: 1400, col: '#8cf' },
    rocket: { name: 'Rocket Launcher', dmg: 80, splash: 130, rate: 1.6, mag: 1, spread: 0.01, ammo: 'rocket', spd: 620, life: 1.6, pel: 1, reload: 3, val: 8, rng: 520, col: '#f96' }
  };
  const WLIST = ['pistol', 'smg', 'ar', 'shotgun', 'sniper', 'rocket'], WPROB = [22, 20, 22, 18, 10, 8];
  const RAR = [{ n: 'Common', c: '#b8bec8', m: 1 }, { n: 'Uncommon', c: '#4fd16a', m: 1.1 }, { n: 'Rare', c: '#4aa8ff', m: 1.2 }, { n: 'Epic', c: '#b25cff', m: 1.3 }, { n: 'Legendary', c: '#ffb02e', m: 1.4 }], RPROB = [45, 28, 16, 8, 3];
  const AMMO = { light: 30, med: 30, shell: 8, heavy: 6, rocket: 3 }, AMMOCOL = { light: '#e8c070', med: '#8ac070', shell: '#e07050', heavy: '#70a8e0', rocket: '#ff8a40' };
  const HEALS = { bandage: { t: 2.5, hp: 15, max: 75, name: 'Bandage' }, medkit: { t: 5, hp: 100, max: 100, name: 'Medkit' }, mini: { t: 2, sh: 25, max: 50, name: 'Mini Shield' }, shield: { t: 4, sh: 50, max: 100, name: 'Shield Potion' } };
  const PH = [{ w: 60, s: 50, r: 3700, d: 1 }, { w: 50, s: 45, r: 2400, d: 2 }, { w: 40, s: 35, r: 1400, d: 4 }, { w: 35, s: 30, r: 700, d: 7 }, { w: 25, s: 22, r: 250, d: 10 }];
  const POIS = [['Central Plaza', 5400, 5175, 280, 10], ['Maple Park', 3375, 3825, 220, 7], ['Market Row', 7425, 4050, 240, 8], ['Saltwater Cove', 3825, 6975, 210, 6], ['Pine Lodge', 7425, 7312, 200, 5], ['Dusty Depot', 5400, 2250, 220, 5], ['Misty Shores', 1800, 5850, 190, 5], ['Lake House', 5400, 8662, 180, 4], ['Frost Station', 8662, 5625, 180, 4],
    ['Cactus Flats', 2800, 7700, 220, 6], ['Oasis Springs', 8300, 8100, 200, 5], ['Snowpeak Lodge', 8100, 2500, 210, 6], ['Glacier Camp', 5800, 1100, 170, 4], ['Mossy Marsh', 2300, 4300, 190, 5], ['Foxglove Farm', 6300, 9500, 200, 5], ['Redwood Camp', 1700, 3200, 170, 4], ['Birch Village', 9200, 6700, 190, 5], ['Harbor Town', 4200, 9200, 210, 6]];
  const LAKES = [[2475, 4500, 220], [8100, 3712, 250], [6525, 6412, 250], [4050, 8662, 220], [4725, 3375, 170], [6900, 8000, 260], [4300, 2200, 200], [9200, 4500, 230], [7300, 1500, 200], [2200, 6900, 220]];
  // biomes: 0 plains, 1 forest, 2 desert, 3 snow, 4 swamp (nearest site wins, with a warp so borders are not straight)
  const BSITES = [[5400, 5400, 0], [3000, 3200, 1], [2800, 7800, 2], [8200, 8200, 2], [8200, 2400, 3], [5600, 1300, 3], [2400, 4400, 4], [7300, 5600, 0], [3800, 9200, 4], [8800, 6600, 1], [6500, 3300, 1], [4000, 5800, 0], [1800, 6000, 1], [6200, 8200, 0]];
  const BNAME = ['Plains', 'Forest', 'Desert', 'Snow', 'Swamp'];
  function biomeAt(x, y) { const wx = x + 520 * Math.sin(y * 0.0007 + 1), wy = y + 520 * Math.sin(x * 0.0008); let bd = 1e18, bt = 0; for (const q of BSITES) { const d = (wx - q[0]) * (wx - q[0]) + (wy - q[1]) * (wy - q[1]); if (d < bd) { bd = d; bt = q[2]; } } return bt; }
  const BOTNAMES = ['Rex', 'Nova', 'Blaze', 'Echo', 'Viper', 'Ghost', 'Pixel', 'Tank', 'Raven', 'Joker', 'Mako', 'Zed', 'Luna', 'Bolt', 'Frost', 'Hawk', 'Ace', 'Scout', 'Rogue', 'Sky', 'Fang', 'Storm', 'Ember', 'Dash', 'Onyx', 'Titan', 'Wisp', 'Cobra', 'Axel', 'Jinx', 'Pax', 'Kite'];
  const SKINS = ['#e04a4a', '#e0a02a', '#4ad07a', '#a06ae0', '#e05aa8', '#4ac8d8', '#c0c04a', '#e07a3a', '#7a8ae0', '#8ad04a'];
  // ---------------------------------------------------------------- world (fixed map)
  let grid, obs, trees, rocks, buildings, lakes = LAKES.map(l => ({ x: l[0], y: l[1], r: l[2] }));
  const gi = (cx, cy) => clamp(cy, 0, GN - 1) * GN + clamp(cx, 0, GN - 1);
  function gridAdd(o) { const x0 = o.k === 'r' ? o.x : o.x - o.r, y0 = o.k === 'r' ? o.y : o.y - o.r, x1 = o.k === 'r' ? o.x + o.w : o.x + o.r, y1 = o.k === 'r' ? o.y + o.h : o.y + o.r; for (let cy = Math.floor(y0 / GC); cy <= Math.floor(y1 / GC); cy++) for (let cx = Math.floor(x0 / GC); cx <= Math.floor(x1 / GC); cx++) if (cx >= 0 && cy >= 0 && cx < GN && cy < GN) grid[gi(cx, cy)].push(o); }
  function near(x, y, r, fn) { for (let cy = Math.floor((y - r) / GC); cy <= Math.floor((y + r) / GC); cy++) for (let cx = Math.floor((x - r) / GC); cx <= Math.floor((x + r) / GC); cx++) { if (cx < 0 || cy < 0 || cx >= GN || cy >= GN) continue; const c = grid[gi(cx, cy)]; for (let i = c.length - 1; i >= 0; i--) { const o = c[i]; if (o.dead) { c.splice(i, 1); continue; } fn(o); } } }
  const inLake = (x, y, m) => lakes.some(l => hyp(x - l.x, y - l.y) < l.r + (m || 0));
  const onIsland = (x, y, m) => hyp(x - CX, y - CY) < IR - (m || 0);
  function buildWorld() {
    const R = mulberry(4242), r = (a, b) => a + R() * (b - a);
    grid = Array.from({ length: GN * GN }, () => []); obs = []; trees = []; rocks = []; buildings = [];
    const addR = (x, y, w, h, extra) => { const o = Object.assign({ k: 'r', x, y, w, h, hp: Infinity }, extra); obs.push(o); gridAdd(o); return o; };
    const wallH = (x, y, len, gaps) => { const T = 12; let cur = x; for (const [g0, g1] of gaps.concat([[len, len]])) { if (g0 > cur - x) addR(cur, y, g0 - (cur - x), T, { wall: 1 }); cur = x + g1; } };
    const wallV = (x, y, len, gaps) => { const T = 12; let cur = y; for (const [g0, g1] of gaps.concat([[len, len]])) { if (g0 > cur - y) addR(x, cur, T, g0 - (cur - y), { wall: 1 }); cur = y + g1; } };
    for (const [name, px, py, pr, n] of POIS) {
      let placed = 0;
      for (let t = 0; t < 120 && placed < n; t++) {
        const a = R() * TAU, d = Math.sqrt(R()) * (pr - 40), w = r(130, 200), h = r(120, 170), bx = px + Math.cos(a) * d - w / 2, by = py + Math.sin(a) * d - h / 2;
        if (buildings.some(b => bx < b.x + b.w + 40 && bx + w + 40 > b.x && by < b.y + b.h + 40 && by + h + 40 > b.y)) continue; if (inLake(bx + w / 2, by + h / 2, 120)) continue;
        const gap = 56, g1 = [r(14, w - gap - 14), 0], g2 = [r(14, h - gap - 14), 0], sides = [0, 1, 2, 3].sort(() => R() - 0.5).slice(0, 2);
        const gp = s => sides.includes(s) ? [[(s % 2 === 0 ? g1[0] : g2[0]), (s % 2 === 0 ? g1[0] : g2[0]) + gap]] : [];
        wallH(bx, by, w, gp(0)); wallH(bx, by + h - 12, w, gp(2)); wallV(bx, by, h, gp(3)); wallV(bx + w - 12, by, h, gp(1));
        buildings.push({ x: bx, y: by, w, h, col: pick(['#cdb59a', '#b9c4d2', '#d6c4c4', '#bfd1b8', '#d9d2a8']), poi: name, chest: R() < 0.4 }); placed++;
      }
    }
    // trees by biome: dense forests, sparse plains, cacti in deserts, snowy pines, dark swamp trees
    const forest = (x, y) => Math.sin(x * 0.0021 + 1) + Math.sin(y * 0.0017 - 2) + Math.sin((x + y) * 0.0011) > 0.7, DENS = [0.07, 0.0, 0.05, 0.22, 0.3];
    for (let t = 0; t < 52000 && trees.length < 4200; t++) {
      const x = r(100, MAP - 100), y = r(100, MAP - 100); if (!onIsland(x, y, 120) || inLake(x, y, 30)) continue; if (POIS.some(p => hyp(x - p[1], y - p[2]) < p[3] + 30)) continue;
      const bi = biomeAt(x, y), pr = bi === 1 ? (forest(x, y) ? 0.9 : 0.2) : DENS[bi]; if (R() > pr) continue; const cac = bi === 2, o = { k: 'c', x, y, r: cac ? r(11, 15) : r(15, 22), hp: 60, tree: 1, ty: bi === 3 ? 1 : cac ? 2 : bi === 4 ? 3 : 0, pl: bi === 0 ? 1 : 0 }; trees.push(o); obs.push(o); gridAdd(o);
    }
    for (let t = 0; t < 4000 && rocks.length < 420; t++) { const x = r(100, MAP - 100), y = r(100, MAP - 100); if (!onIsland(x, y, 120) || inLake(x, y, 40)) continue; if (POIS.some(p => hyp(x - p[1], y - p[2]) < p[3] - 40)) continue; const bi = biomeAt(x, y); if (R() > (bi === 2 || bi === 3 ? 0.9 : 0.5)) continue; const o = { k: 'c', x, y, r: r(22, 36), hp: 220, rock: 1 }; rocks.push(o); obs.push(o); gridAdd(o); }
  }
  const BCOL = [['#6fb55a', '#68ac54'], ['#3f8a45', '#3a8040'], ['#dcc47c', '#d4bc72'], ['#eef3f8', '#e2eaf2'], ['#55703f', '#4d6838']];
  const groundCol = (x, y) => {
    const d = hyp(x - CX, y - CY); if (d > IR) return '#1f5f9a'; if (d > IR - 150) return '#e6d79a'; if (POIS.some(p => hyp(x - p[1], y - p[2]) < p[3] * 0.9)) return (Math.floor(x / 80) + Math.floor(y / 80)) % 2 ? '#a9ad9a' : '#a2a692';
    return BCOL[biomeAt(x, y)][(Math.floor(x / 80) * 7 + Math.floor(y / 80) * 3) % 5 ? 0 : 1];
  };
  let mini = null;
  function makeMini() { mini = document.createElement('canvas'); mini.width = mini.height = 150; const m = mini.getContext('2d'); for (let j = 0; j < 150; j++) for (let i = 0; i < 150; i++) { m.fillStyle = groundCol(i * MAP / 150, j * MAP / 150); m.fillRect(i, j, 1, 1); } m.fillStyle = '#2a7ac0'; for (const l of lakes) { m.beginPath(); m.arc(l.x * 150 / MAP, l.y * 150 / MAP, l.r * 150 / MAP, 0, TAU); m.fill(); } m.fillStyle = '#555'; for (const b of buildings) m.fillRect(b.x * 150 / MAP, b.y * 150 / MAP, Math.max(2, b.w * 150 / MAP), Math.max(2, b.h * 150 / MAP)); }
  // ---------------------------------------------------------------- state
  let NTEAMS = 30, focus = null; const NPL = 32; let state = 'menu', actors = [], items = [], bullets = [], parts = [], feed = [], player = null, storm, bus, cam = { x: CX, y: CY }, time = 0, shake = 0, hitFlash = 0, msg = null, spec = null, best = +(localStorage.getItem('lmsBest') || 0) || 0, T0 = 0;
  const FALLT = 6.5, GLIDE = 380, BUSH = 900;
  const keys = new Set(), mouse = { x: W / 2, y: H / 2, down: false }, view = { yaw: 0, pitch: 0.5, fp: false }, sel = { mode: 0 };
  const MODES = [{ n: 'SOLO', size: 1, d: 'Every player for themselves' }, { n: 'DUOS', size: 2, d: 'You and 1 bot teammate' }, { n: 'SQUADS', size: 4, d: 'You and 3 bot teammates' }];
  const locked = () => document.pointerLockElement === cv;
  addEventListener('keydown', e => { keys.add(e.code); if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); onKey(e.code); });
  addEventListener('keyup', e => keys.delete(e.code));
  const mpos = e => { const r = cv.getBoundingClientRect(); mouse.x = (e.clientX - r.left) * W / r.width; mouse.y = (e.clientY - r.top) * H / r.height; };
  cv.addEventListener('mousemove', e => { mpos(e); if (locked()) { view.yaw += e.movementX * 0.0028; view.pitch = clamp(view.pitch + e.movementY * 0.0022, -0.55, 1.1); } });
  cv.addEventListener('mousedown', e => { mpos(e); if (state === 'menu') menuClick(); else { if (!locked() && cv.requestPointerLock) { try { cv.requestPointerLock(); } catch (er) { /* not allowed */ } } mouse.down = true; } e.preventDefault(); }); addEventListener('mouseup', () => { mouse.down = false; });
  cv.addEventListener('wheel', e => { if (player && player.alive && state === 'play') { selectSlot(player, nextSlot(player, e.deltaY > 0 ? 1 : -1)); } e.preventDefault(); }, { passive: false });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  const menuButtons = () => { const bs = []; MODES.forEach((m, i) => bs.push({ x: W / 2 - 345 + i * 235, y: 292, w: 220, h: 96, mode: i })); bs.push({ x: W / 2 - 230, y: 424, w: 220, h: 46, cam: false }, { x: W / 2 + 10, y: 424, w: 220, h: 46, cam: true }, { x: W / 2 - 150, y: 506, w: 300, h: 64, go: true }); return bs; };
  function menuClick() { for (const b of menuButtons()) if (mouse.x > b.x && mouse.x < b.x + b.w && mouse.y > b.y && mouse.y < b.y + b.h) { if (b.go) startMatch(); else if (b.mode !== undefined) sel.mode = b.mode; else view.fp = b.cam; blip(500, 0.06, 'triangle', 0.04); } }
  function onKey(c) {
    if (c === 'KeyN') muted = !muted;
    if (state === 'menu') { if (c === 'Enter' || c === 'Space') startMatch(); else if (c === 'Digit1' || c === 'Digit2' || c === 'Digit3') sel.mode = +c.slice(5) - 1; else if (c === 'KeyV') view.fp = !view.fp; return; }
    if (c === 'KeyV') view.fp = !view.fp;
    if ((state === 'over' || state === 'win') && (c === 'Enter' || c === 'KeyR')) { state = 'menu'; return; }
    if (!player) return;
    if (state === 'bus' && c === 'Space') jump(player);
    if (!player.alive || player.falling || player.onBus) return;
    const d = c.match(/^Digit([1-6])$/); if (d) selectSlot(player, +d[1] - 1);
    if (c === 'KeyR') startReload(player); if (c === 'KeyE') interact(player); if (c === 'KeyQ') build(player); if (c === 'KeyH') useHeal(player, bestHeal(player)); if (c === 'KeyJ') useHeal(player, bestShield(player));
  }
  // ---------------------------------------------------------------- actors
  function mkActor(name, bot, skin) { return { name, bot, skin, team: 0, x: 0, y: 0, a: 0, vx: 0, vy: 0, hp: 100, sh: 0, alive: true, slots: [{ w: 'pick', r: 0 }, null, null, null, null, null], cur: 0, ammo: { light: 0, med: 0, shell: 0, heavy: 0, rocket: 0 }, inv: { bandage: 0, medkit: 0, mini: 0, shield: 0 }, mats: 0, cd: 0, reloading: 0, use: null, kills: 0, onBus: true, falling: false, fall: 0, think: rnd(0, 0.3), goal: null, enemy: null, skill: rnd(0.35, 0.9), react: 0, strafe: 1, strafeT: 0, stuckT: 0, lx: 0, ly: 0, detour: 0, tx: 0, ty: 0, place: 0, anim: 0 }; }
  const weaponVal = s => s ? WEAP[s.w].val * (1 + 0.12 * s.r) : -1;
  const aliveCount = () => actors.reduce((n, a) => n + (a.alive ? 1 : 0), 0), teamsAlive = () => new Set(actors.filter(a => a.alive).map(a => a.team)).size;
  const hasGun = a => a.slots.some((s, i) => i > 0 && s);
  function selectSlot(a, i) { if (i < 0 || i > 5 || !a.slots[i] || a.cur === i) return; a.cur = i; a.reloading = 0; a.cd = Math.max(a.cd, 0.2); }
  const nextSlot = (a, dir) => { let i = a.cur; for (let k = 0; k < 6; k++) { i = (i + dir + 6) % 6; if (a.slots[i]) return i; } return a.cur; };
  function giveWeapon(a, w, r, mag) { const s = { w, r, mag: mag === undefined ? WEAP[w].mag : mag }; let i = a.slots.findIndex((q, k) => k > 0 && !q); if (i < 0) { i = a.cur > 0 ? a.cur : 1; let worst = 1; for (let k = 1; k < 6; k++) if (weaponVal(a.slots[k]) < weaponVal(a.slots[worst])) worst = k; if (a.bot) { if (weaponVal(a.slots[worst]) >= weaponVal(s)) return false; i = worst; } dropItem(a.x, a.y, { k: 'w', w: a.slots[i].w, r: a.slots[i].r, mag: a.slots[i].mag }); } a.slots[i] = s; if (a.cur === 0 || a.bot) selectBest(a); return true; }
  function selectBest(a) { let b = 0; for (let i = 1; i < 6; i++) if (weaponVal(a.slots[i]) > weaponVal(a.slots[b])) b = i; a.cur = b; }
  // ---------------------------------------------------------------- items
  function pickWeighted(p) { let t = p.reduce((a, b) => a + b, 0), r = Math.random() * t; for (let i = 0; i < p.length; i++) { r -= p[i]; if (r <= 0) return i; } return 0; }
  function randItem(x, y) {
    const r = Math.random();
    if (r < 0.4) { const w = WLIST[pickWeighted(WPROB)]; return { k: 'w', w, r: pickWeighted(RPROB), x, y, mag: WEAP[w].mag }; }
    if (r < 0.7) { const t = pick(Object.keys(AMMO)); return { k: 'ammo', t, n: Math.round(AMMO[t] * rnd(0.6, 1.2)), x, y }; }
    if (r < 0.9) return { k: 'heal', t: pick(['bandage', 'bandage', 'bandage', 'medkit']), n: 1, x, y };
    return { k: 'heal', t: pick(['mini', 'mini', 'shield']), n: 1, x, y };
  }
  function dropItem(x, y, it) { const a = rnd(0, TAU), d = rnd(14, 34); it.x = x + Math.cos(a) * d; it.y = y + Math.sin(a) * d; items.push(it); }
  function seedLoot() {
    items = [];
    for (const b of buildings) { const n = rint(1, 3); for (let i = 0; i < n; i++) items.push(randItem(b.x + rnd(24, b.w - 24), b.y + rnd(24, b.h - 24))); if (b.chest) items.push({ k: 'chest', x: b.x + b.w / 2 + rnd(-30, 30), y: b.y + b.h / 2 + rnd(-20, 20) }); }
    for (let t = 0; t < 900; t++) { const x = rnd(200, MAP - 200), y = rnd(200, MAP - 200); if (!onIsland(x, y, 150) || inLake(x, y, 20)) continue; let bad = false; near(x, y, 20, o => { if (hyp(x - (o.k === 'c' ? o.x : o.x + o.w / 2), y - (o.k === 'c' ? o.y : o.y + o.h / 2)) < (o.r || 30)) bad = true; }); if (!bad) items.push(randItem(x, y)); }
  }
  function openChest(c) { c.dead = true; const w = WLIST[pickWeighted(WPROB)]; dropItem(c.x, c.y, { k: 'w', w, r: Math.min(4, pickWeighted(RPROB) + 1), mag: WEAP[w].mag }); dropItem(c.x, c.y, { k: 'ammo', t: WEAP[w].ammo, n: AMMO[WEAP[w].ammo] }); dropItem(c.x, c.y, { k: 'heal', t: pick(['medkit', 'bandage', 'shield']), n: 1 }); if (Math.random() < 0.6) dropItem(c.x, c.y, randItem(0, 0)); soundAt(c.x, c.y, 700, 0.25, 'triangle', 0.06, 1.8); }
  const itemName = it => it.k === 'chest' ? 'chest' : it.k === 'w' ? RAR[it.r].n + ' ' + WEAP[it.w].name : it.k === 'ammo' ? it.t + ' ammo' : HEALS[it.t].name;
  function takeItem(a, it, manual) {
    if (it.k === 'ammo') { a.ammo[it.t] = Math.min(a.ammo[it.t] + it.n, it.t === 'light' || it.t === 'med' ? 240 : 60); it.dead = true; if (!a.bot) blip(520, 0.06, 'triangle', 0.04); }
    else if (it.k === 'heal') { if (a.inv[it.t] < (it.t === 'bandage' ? 15 : 6)) { a.inv[it.t] += it.n; it.dead = true; if (!a.bot) blip(600, 0.07, 'triangle', 0.04); } else if (!a.bot) msg = { t: 'You cannot carry more ' + HEALS[it.t].name, life: 1.5 }; }
    else if (it.k === 'w') { const free = a.slots.findIndex((q, k) => k > 0 && !q); if (free >= 0 || manual || a.bot) { if (giveWeapon(a, it.w, it.r, it.mag)) { it.dead = true; if (!a.bot) blip(420, 0.1, 'triangle', 0.05); } } }
    else if (it.k === 'chest' && manual) openChest(it);
  }
  const nearestItem = (a, rng) => { let bi = null, bd = rng; for (const it of items) { if (it.dead) continue; const d = hyp(it.x - a.x, it.y - a.y); if (d < bd) { bd = d; bi = it; } } return bi; };
  function tryPickup(a, manual) {
    if (!a.bot) { if (!manual) return; const it = nearestItem(a, 52); if (it) takeItem(a, it, true); }
    else for (const it of items) { if (it.dead || hyp(it.x - a.x, it.y - a.y) > 34) continue; takeItem(a, it, manual); }
    if (items.some(i => i.dead)) items = items.filter(i => !i.dead);
  }
  function interact(a) { if (a.use) return; tryPickup(a, true); }
  // ---------------------------------------------------------------- combat
  function swing(a) {
    const W_ = WEAP.pick; let hit = false, ax = a.x + Math.cos(a.a) * 34, ay = a.y + Math.sin(a.a) * 34; a.swingT = 0.18;
    near(ax, ay, 56, o => { if (o.k === 'c') { if (hyp(o.x - ax, o.y - ay) < o.r + 30 && (o.tree || o.rock || o.built)) { o.hp -= W_.dmg; hit = true; a.mats = Math.min(300, a.mats + (o.tree ? 10 : 14)); parts.push({ x: o.x, y: o.y, vx: rnd(-40, 40), vy: rnd(-60, -10), life: 0.4, c: o.tree ? '#7a5a2a' : '#999', r: 3 }); if (o.hp <= 0) o.dead = true; } } else if (o.built && ax > o.x - 30 && ax < o.x + o.w + 30 && ay > o.y - 30 && ay < o.y + o.h + 30) { o.hp -= W_.dmg * 2; hit = true; if (o.hp <= 0) o.dead = true; } });
    for (const t of actors) if (t.team !== a.team && t.alive && !t.falling && !t.onBus && hyp(t.x - ax, t.y - ay) < 40) { damage(t, 9, a); hit = true; }
    if (hit) soundAt(a.x, a.y, 150, 0.08, 'square', 0.05, 0.6);
  }
  function startReload(a) { const s = a.slots[a.cur]; if (!s || a.use) return; const w = WEAP[s.w]; if (w.melee || s.mag >= w.mag || a.ammo[w.ammo] <= 0 || a.reloading > 0) return; a.reloading = w.reload; }
  function fire(a) {
    const s = a.slots[a.cur]; if (!s || a.use || a.cd > 0 || a.reloading > 0) return; const w = WEAP[s.w];
    if (w.melee) { swing(a); a.cd = w.rate; return; } if (s.mag <= 0) { startReload(a); return; }
    s.mag--; a.cd = w.rate; const mv = (hyp(a.vx, a.vy) > 20 ? 1.4 : 1) * (a.crouch ? 0.5 : 1) * (a.bot ? 1.9 - a.skill * 0.6 : 1);
    for (let p = 0; p < w.pel; p++) { const an = a.a + (Math.random() - 0.5) * 2 * w.spread * mv; bullets.push({ x: a.x + Math.cos(a.a) * 22, y: a.y + Math.sin(a.a) * 22, vx: Math.cos(an) * w.spd, vy: Math.sin(an) * w.spd, life: w.life, dmg: w.dmg * RAR[s.r].m * 0.6, o: a, splash: w.splash || 0, tr: s.w === 'sniper' ? 1 : 0 }); }
    soundAt(a.x, a.y, s.w === 'sniper' ? 140 : s.w === 'shotgun' ? 110 : s.w === 'rocket' ? 90 : 220, 0.1, 'sawtooth', s.w === 'sniper' ? 0.1 : 0.06, 0.4);
    if (!a.bot) shake = Math.max(shake, s.w === 'sniper' ? 5 : s.w === 'shotgun' ? 4 : 1.5); if (s.mag <= 0) startReload(a);
  }
  function damage(t, d, src, storm_) {
    if (!t.alive) return; if (src && src === t) return; if (!t.bot && !storm_) { hitFlash = 0.3; shake = Math.max(shake, 3); }
    if (t.sh > 0 && !storm_) { const k = Math.min(t.sh, d); t.sh -= k; d -= k; } t.hp -= d; if (!storm_ && t.use && t.use.t) t.use.left += 0.4;
    if (t.hp <= 0) kill(t, src);
  }
  function kill(t, src) {
    if (window.__l) (window.__kl = window.__kl || []).push({ t: Math.round(time), v: t.name, k: src ? src.name : 'storm', w: src && src.slots[src.cur] ? src.slots[src.cur].w : '-', d: src ? Math.round(hyp(src.x - t.x, src.y - t.y)) : 0 });
    t.alive = false; t.hp = 0; if (src && src !== t && src.team !== t.team) src.kills++;
    feed.unshift({ t: (src && src !== t ? (src.bot ? src.name : 'You') : 'The storm') + ' eliminated ' + (t.bot ? t.name : 'you'), life: 6, you: !t.bot || (src && !src.bot) }); if (feed.length > 5) feed.pop();
    for (let i = 1; i < 6; i++) if (t.slots[i]) dropItem(t.x, t.y, { k: 'w', w: t.slots[i].w, r: t.slots[i].r, mag: t.slots[i].mag });
    for (const k in t.ammo) if (t.ammo[k] > 8) dropItem(t.x, t.y, { k: 'ammo', t: k, n: Math.floor(t.ammo[k] / 2) });
    for (const k in t.inv) if (t.inv[k] > 0) dropItem(t.x, t.y, { k: 'heal', t: k, n: Math.min(2, t.inv[k]) });
    for (let i = 0; i < 14; i++) parts.push({ x: t.x, y: t.y, vx: rnd(-160, 160), vy: rnd(-160, 160), life: rnd(0.4, 0.9), c: t.skin, r: rnd(2, 5) });
    soundAt(t.x, t.y, 200, 0.3, 'sawtooth', 0.07, 0.3);
    spec = null; const mine = actors.some(a => a.alive && a.team === player.team); if (!mine && state !== 'over' && state !== 'win') { state = 'over'; player.place = teamsAlive() + 1; }
    if (mine && teamsAlive() === 1 && state !== 'win' && state !== 'over') { state = 'win'; best = Math.max(best, player.kills); localStorage.setItem('lmsBest', best); }
  }
  function explode(x, y, dmg, rad, o) {
    for (let i = 0; i < 26; i++) parts.push({ x, y, vx: rnd(-260, 260), vy: rnd(-260, 260), life: rnd(0.3, 0.8), c: pick(['#ff9a2a', '#ffd23f', '#ff5a2a', '#555']), r: rnd(3, 8) }); shake = Math.max(shake, hyp(x - cam.x, y - cam.y) < 500 ? 8 : 0); soundAt(x, y, 70, 0.4, 'sawtooth', 0.12, 0.3);
    for (const t of actors) if (t.alive && !t.falling && !t.onBus && (t.team !== o.team || t === o)) { const d = hyp(t.x - x, t.y - y); if (d < rad) damage(t, dmg * (1 - d / rad * 0.7), o); }
    near(x, y, rad, ob => { if (ob.built) { ob.hp -= dmg * 1.5; if (ob.hp <= 0) ob.dead = true; } else if (ob.tree && hyp(ob.x - x, ob.y - y) < rad) { ob.hp -= dmg; if (ob.hp <= 0) ob.dead = true; } });
  }
  function build(a) {
    if (a.mats < 10) { if (!a.bot) say('Need 10 materials. Hit trees and rocks with the pickaxe.'); return; }
    const horiz = Math.abs(Math.sin(a.a)) > Math.abs(Math.cos(a.a)), cx = a.x + Math.cos(a.a) * 62, cy = a.y + Math.sin(a.a) * 62, w = horiz ? 96 : 14, h = horiz ? 14 : 96, x = cx - w / 2, y = cy - h / 2; let bad = false;
    near(cx, cy, 80, o => { if (o.k === 'r' && x < o.x + o.w && x + w > o.x && y < o.y + o.h && y + h > o.y && !o.built) bad = true; }); for (const t of actors) if (t.alive && !t.falling && t.x > x - 12 && t.x < x + w + 12 && t.y > y - 12 && t.y < y + h + 12) bad = true; if (inLake(cx, cy, 20)) bad = true;
    if (bad) { if (!a.bot) say('Cannot build there.'); return; } a.mats -= 10; const o = { k: 'r', x, y, w, h, hp: 220, max: 220, built: 1 }; obs.push(o); gridAdd(o); soundAt(cx, cy, 300, 0.1, 'square', 0.05, 0.7);
  }
  const say = t => { msg = { t, life: 2.4 }; };
  function bestHeal(a) { if (a.hp <= 75 && a.inv.bandage > 0) return 'bandage'; if (a.hp < 100 && a.inv.medkit > 0) return 'medkit'; if (a.hp < 75 && a.inv.bandage > 0) return 'bandage'; return null; }
  function bestShield(a) { if (a.sh < 50 && a.inv.mini > 0) return 'mini'; if (a.sh < 100 && a.inv.shield > 0) return 'shield'; return null; }
  function useHeal(a, t) { if (!t || a.use || a.inv[t] <= 0) return; a.use = { t, left: HEALS[t].t }; a.reloading = 0; }
  // ---------------------------------------------------------------- physics
  function resolve(a, r) {
    for (let it = 0; it < 2; it++) {
      near(a.x, a.y, r + 4, o => {
        if (o.k === 'r') { const nx = clamp(a.x, o.x, o.x + o.w), ny = clamp(a.y, o.y, o.y + o.h); let dx = a.x - nx, dy = a.y - ny, d = hyp(dx, dy); if (d < r) { if (d < 0.001) { dx = 1; dy = 0; d = 1; } a.x = nx + dx / d * r; a.y = ny + dy / d * r; } }
        else { const dx = a.x - o.x, dy = a.y - o.y, d = hyp(dx, dy), m = r * 0.8 + o.r; if (d < m && d > 0.001) { a.x = o.x + dx / d * m; a.y = o.y + dy / d * m; } }
      });
      for (const l of lakes) { const dx = a.x - l.x, dy = a.y - l.y, d = hyp(dx, dy); if (d < l.r + r && d > 0.001) { a.x = l.x + dx / d * (l.r + r); a.y = l.y + dy / d * (l.r + r); } }
      const dx = a.x - CX, dy = a.y - CY, d = hyp(dx, dy); if (d > IR - r) { a.x = CX + dx / d * (IR - r); a.y = CY + dy / d * (IR - r); }
    }
  }
  function los(x0, y0, x1, y1) { const d = hyp(x1 - x0, y1 - y0), n = Math.ceil(d / 10); for (let i = 1; i < n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; let hit = false; near(x, y, 2, o => { if (o.k === 'r' && x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h) hit = true; else if (o.rock && hyp(x - o.x, y - o.y) < o.r) hit = true; }); if (hit) return false; } return true; }
  // ---------------------------------------------------------------- match
  function startMatch() {
    buildWorld(); if (!mini) makeMini(); seedLoot(); actors = []; bullets = []; parts = []; feed = []; msg = null; spec = null; time = 0; hitFlash = 0;
    const size = MODES[sel.mode].size; NTEAMS = Math.ceil(NPL / size); player = mkActor('You', false, '#4aa8ff'); actors.push(player); const names = BOTNAMES.slice().sort(() => Math.random() - 0.5);
    for (let i = 0; i < NPL - 1; i++) { const tm = Math.floor((i + 1) / size), b = mkActor(names[i % names.length], true, tm === 0 ? ['#3a86e0', '#58b0ff', '#2a6ac8'][i % 3] : size === 1 ? SKINS[i % SKINS.length] : SKINS[tm % SKINS.length]); b.team = tm; const p = POIS[pickWeighted([5, 3, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2])]; b.drop = { x: p[1] + rnd(-p[3], p[3]) * 0.7, y: p[2] + rnd(-p[3], p[3]) * 0.7 }; if (Math.random() < 0.4) { const aa = rnd(0, TAU), dd = Math.sqrt(Math.random()) * 4300; b.drop = { x: CX + Math.cos(aa) * dd, y: CY + Math.sin(aa) * dd }; } actors.push(b); }
    const a = rnd(0, TAU), off = rnd(-1500, 1500), L = IR * 2 + 300;
    bus = { x0: CX - Math.cos(a) * (L / 2) - Math.sin(a) * off, y0: CY - Math.sin(a) * (L / 2) + Math.cos(a) * off, dx: Math.cos(a), dy: Math.sin(a), t: 0, len: L, spd: 430 }; bus.x = bus.x0; bus.y = bus.y0;
    storm = { ph: -1, tm: 0, cx: CX, cy: CY, r: IR + 80, sx: CX, sy: CY, sr: IR + 80, nx: CX, ny: CY, nr: IR + 80, shrinking: false, started: false };
    for (const t of actors) { t.x = bus.x; t.y = bus.y; t.a = Math.atan2(bus.dy, bus.dx); }
    for (const t of actors) t.leader = actors.find(q => q.team === t.team); for (const t of actors) if (t.bot && t.leader !== t) t.drop = t.leader.drop || t.drop;
    view.yaw = Math.atan2(bus.dy, bus.dx); view.pitch = 0.3; cam.x = bus.x; cam.y = bus.y; state = 'bus'; T0 = performance.now(); if (R3) R3.reset();
  }
  function jump(a) { if (!a.onBus) return; a.onBus = false; a.falling = true; a.fall = 0; a.x = bus.x; a.y = bus.y; a.vx = bus.dx * 120; a.vy = bus.dy * 120; if (a === player) { state = 'play'; storm.started = true; } }
  function nextPhase() {
    storm.ph++; if (storm.ph >= PH.length) return; const P = PH[storm.ph]; storm.tm = 0; storm.shrinking = false; storm.sx = storm.cx; storm.sy = storm.cy; storm.sr = storm.r;
    const a = rnd(0, TAU), d = Math.max(0, storm.sr - P.r) * Math.sqrt(Math.random()) * 0.9; storm.nx = storm.cx + Math.cos(a) * d; storm.ny = storm.cy + Math.sin(a) * d; storm.nr = P.r;
  }
  function updateStorm(dt) {
    if (!storm.started) { if (bus.t > 3) { storm.started = true; } else return; } if (storm.ph < 0) nextPhase(); if (storm.ph >= PH.length) return; const P = PH[storm.ph]; storm.tm += dt;
    if (!storm.shrinking && storm.tm >= P.w) { storm.shrinking = true; storm.tm = 0; }
    if (storm.shrinking) { const k = Math.min(1, storm.tm / P.s); storm.cx = storm.sx + (storm.nx - storm.sx) * k; storm.cy = storm.sy + (storm.ny - storm.sy) * k; storm.r = storm.sr + (storm.nr - storm.sr) * k; if (k >= 1 && storm.ph < PH.length) { if (storm.ph === PH.length - 1) { storm.ph++; } else nextPhase(); } }
  }
  const stormDmg = () => storm.ph < 0 ? 0 : PH[Math.min(storm.ph, PH.length - 1)].d;
  // ---------------------------------------------------------------- bots
  function botFall(b, dt) { const L_ = b.leader && b.leader !== b && b.leader.alive ? b.leader : null, tgt = L_ ? { x: L_.x, y: L_.y } : b.drop, d = hyp(tgt.x - b.x, tgt.y - b.y); if (d > 20) { b.vx = (tgt.x - b.x) / d * GLIDE; b.vy = (tgt.y - b.y) / d * GLIDE; } else { b.vx = b.vy = 0; } }
  function chooseGoal(b) {
    const out = hyp(b.x - storm.cx, b.y - storm.cy) > storm.r - 120, soon = storm.ph >= 0 && storm.ph < PH.length && (storm.shrinking || PH[storm.ph].w - storm.tm < 18) && hyp(b.x - storm.nx, b.y - storm.ny) > storm.nr - 100;
    if (out || soon) { b.goal = { x: soon && !out ? storm.nx : storm.cx, y: soon && !out ? storm.ny : storm.cy, storm: 1 }; b.goal.x += rnd(-80, 80); b.goal.y += rnd(-80, 80); return; }
    const ld = b.leader; if (ld && ld !== b && ld.alive && Math.random() < 0.5 && hyp(ld.x - b.x, ld.y - b.y) > 220) { const aa = rnd(0, TAU); b.goal = { x: ld.x + Math.cos(aa) * 120, y: ld.y + Math.sin(aa) * 120, follow: 1 }; return; }
    let best = null, bs = 0; for (const it of items) { if (it.dead) continue; const d = hyp(it.x - b.x, it.y - b.y); if (d > 900) continue; let v = 0; if (it.k === 'w') v = hasGun(b) ? (weaponVal(b.slots[b.cur]) < 6 ? 5 : 1.5) : 12; else if (it.k === 'chest') v = hasGun(b) ? 4 : 9; else if (it.k === 'ammo') v = hasGun(b) && b.slots.some(s => s && WEAP[s.w].ammo === it.t) && b.ammo[it.t] < 60 ? 4 : 0.5; else if (it.k === 'heal') v = b.inv[it.t] < 3 ? 3 : 0.5; v = v * 600 / (d + 80); if (v > bs) { bs = v; best = it; } }
    if (best && bs > 1.2) b.goal = { x: best.x, y: best.y, item: best }; else { const cand = POIS.filter(q => hyp(q[1] - b.x, q[2] - b.y) < 3200 && hyp(q[1] - storm.cx, q[2] - storm.cy) < storm.r - 200); if (cand.length && Math.random() < 0.8) { const q = pick(cand); b.goal = { x: q[1] + rnd(-q[3], q[3]) * 0.6, y: q[2] + rnd(-q[3], q[3]) * 0.6, wander: 1 }; } else { const a = rnd(0, TAU), d = rnd(0, Math.min(1500, storm.r * 0.5)); b.goal = { x: b.x + (storm.cx - b.x) * 0.3 + Math.cos(a) * d, y: b.y + (storm.cy - b.y) * 0.3 + Math.sin(a) * d, wander: 1 }; } }
  }
  function botWeapon(b, d) { let bi = b.cur, bs = -1; for (let i = 1; i < 6; i++) { const s = b.slots[i]; if (!s) continue; const w = WEAP[s.w]; if (s.mag <= 0 && b.ammo[w.ammo] <= 0) continue; let sc = weaponVal(s) + (d < 260 && s.w === 'shotgun' ? 6 : 0) + (d < 330 && s.w === 'smg' ? 3 : 0) + (d > 600 && s.w === 'sniper' ? 6 : 0) + (d > 700 && s.w === 'ar' ? 2 : 0) - (d < 200 && s.w === 'sniper' ? 6 : 0) - (d < 220 && s.w === 'rocket' ? 8 : 0) - (d > 260 && s.w === 'shotgun' ? 4 : 0); if (sc > bs) { bs = sc; bi = i; } } if (bi !== b.cur && b.reloading <= 0) selectSlot(b, bi); }
  function botUpdate(b, dt) {
    b.think -= dt;
    if (b.think <= 0) {
      b.think = 0.22 + Math.random() * 0.12; const old = b.enemy; b.enemy = null; let bd = 520; for (const o of actors) { if (o.team === b.team || !o.alive || o.falling || o.onBus) continue; const d = hyp(o.x - b.x, o.y - b.y) * (o.crouch ? 1.4 : 1); if (d < bd && (hasGun(b) || d < 90) && los(b.x, b.y, o.x, o.y)) { bd = o.bot && Math.random() < 0.1 ? bd : d; b.enemy = o; } }
      if (b.enemy && b.enemy !== old) b.react = 0.55 + Math.random() * 0.8 * (1.2 - b.skill); if (!b.enemy && !b.use) { const h = (b.hp < 70 ? bestHeal(b) : null) || (b.sh < 40 ? bestShield(b) : null); if (h) useHeal(b, h); }
      if (!b.enemy && (!b.goal || b.goal.wander || b.goal.storm || b.goal.follow || Math.random() < 0.3)) chooseGoal(b); if (b.enemy) botWeapon(b, hyp(b.enemy.x - b.x, b.enemy.y - b.y));
      if (!hasGun(b) && b.mats >= 0 && !b.goal) chooseGoal(b);
    }
    b.strafeT -= dt; if (b.strafeT <= 0) { b.strafeT = rnd(0.7, 1.6); b.strafe = Math.random() < 0.5 ? -1 : 1; }
    let mx = 0, my = 0, spd = 195;
    if (b.use) { spd = 0; b.use.left -= dt; if (b.use.left <= 0) { const H_ = HEALS[b.use.t]; b.inv[b.use.t]--; if (H_.hp) b.hp = Math.min(H_.max, b.hp + H_.hp); if (H_.sh) b.sh = Math.min(H_.max, b.sh + H_.sh); b.use = null; } }
    if (b.enemy && b.enemy.alive && !b.use) {
      const e = b.enemy, dx = e.x - b.x, dy = e.y - b.y, d = hyp(dx, dy), want = Math.atan2(dy, dx), s = b.slots[b.cur], w = s ? WEAP[s.w] : WEAP.pick, ideal = Math.min(w.rng * 0.6, 420);
      let da = want - b.a; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU; b.a += clamp(da, -dt * (3 + b.skill * 5), dt * (3 + b.skill * 5));
      const fwd = b.hp < 30 ? -1 : d > ideal + 60 ? 1 : d < ideal - 120 ? -0.8 : 0; mx = Math.cos(want) * fwd + Math.cos(want + Math.PI / 2) * b.strafe * 0.7; my = Math.sin(want) * fwd + Math.sin(want + Math.PI / 2) * b.strafe * 0.7; spd = 170;
      b.react -= dt; const err = (1 - b.skill) * 0.2 + 0.02; if (b.react <= 0 && Math.abs(da) < 0.14 + err && d < w.rng * 1.15) { const keep = b.a; b.a += (Math.random() - 0.5) * err; if (w.melee) { if (d < 60) fire(b); } else { if (s && s.mag <= 0 && b.ammo[w.ammo] <= 0) selectBest(b); else fire(b); } b.a = keep; }
    } else if (b.goal && !b.use) {
      const dx = b.goal.x - b.x, dy = b.goal.y - b.y, d = hyp(dx, dy); let ang = Math.atan2(dy, dx); if (b.detour > 0) { b.detour -= dt; ang += b.detourDir; }
      if (d < 30) { if (b.goal.item) tryPickup(b, true); if (b.goal.item && b.goal.item.k === 'chest') { b.goal = null; } else b.goal = null; } else { mx = Math.cos(ang); my = Math.sin(ang); let da = ang - b.a; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU; b.a += clamp(da, -dt * 6, dt * 6); }
      if (b.goal && b.goal.storm) spd = 215; if (b.slots[b.cur] && b.slots[b.cur].mag < WEAP[b.slots[b.cur].w].mag && !WEAP[b.slots[b.cur].w].melee) startReload(b);
    }
    const sl = b.slots[b.cur]; if (sl && !WEAP[sl.w].melee && sl.mag <= 0 && !b.enemy) startReload(b);
    const m = hyp(mx, my) || 1; b.vx = mx / m * spd * (hyp(mx, my) > 0.01 ? 1 : 0); b.vy = my / m * spd * (hyp(mx, my) > 0.01 ? 1 : 0);
    b.stuckT += dt; if (b.stuckT > 0.7) { b.stuckT = 0; if (hyp(b.vx, b.vy) > 50 && hyp(b.x - b.lx, b.y - b.ly) < 22) { b.detour = 0.9; b.detourDir = (Math.random() < 0.5 ? -1 : 1) * rnd(0.9, 1.7); if (Math.random() < 0.3) b.goal = null; } b.lx = b.x; b.ly = b.y; }
  }
  // ---------------------------------------------------------------- update
  function playerInput(p, dt) {
    if (keys.has('ArrowLeft')) view.yaw -= 2.4 * dt; if (keys.has('ArrowRight')) view.yaw += 2.4 * dt; if (keys.has('ArrowUp')) view.pitch = clamp(view.pitch - 1.2 * dt, -0.6, 1.25); if (keys.has('ArrowDown')) view.pitch = clamp(view.pitch + 1.2 * dt, -0.6, 1.25);
    const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight'), fx = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0), rx = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0), m = hyp(fx, rx) || 1, c = Math.cos(view.yaw), sn = Math.sin(view.yaw);
    p.crouch = !p.falling && (keys.has('KeyC') || keys.has('ControlLeft')); const spd = p.falling ? GLIDE : p.use ? 90 : p.crouch ? 95 : sprint ? 290 : 215; p.vx = (c * fx - sn * rx) / m * spd * (fx || rx ? 1 : 0); p.vy = (sn * fx + c * rx) / m * spd * (fx || rx ? 1 : 0);
    p.a = view.yaw + Math.atan(40 / 900); if (mouse.down && !p.falling && !p.use) fire(p);
    if (p.use) { p.use.left -= dt; if (p.use.left <= 0) { const H_ = HEALS[p.use.t]; p.inv[p.use.t]--; if (H_.hp) p.hp = Math.min(H_.max, p.hp + H_.hp); if (H_.sh) p.sh = Math.min(H_.max, p.sh + H_.sh); p.use = null; blip(700, 0.15, 'triangle', 0.05, 1.5); } }
  }
  function update(dt) {
    time += dt; if (state === 'menu') return;
    if (bus) { bus.t += dt; const dd = Math.min(bus.t * bus.spd, bus.len); bus.x = bus.x0 + bus.dx * dd; bus.y = bus.y0 + bus.dy * dd; }
    for (const a of actors) if (a.onBus) { a.x = bus.x; a.y = bus.y; if (a.bot) { const end = bus.t * bus.spd >= bus.len - 100; if (a.leader && a.leader !== a) { if (!a.leader.onBus) { a.jt = (a.jt === undefined ? rnd(0.2, 1.4) : a.jt) - dt; if (a.jt <= 0) jump(a); } else if (end) jump(a); } else { const d = hyp(a.drop.x - bus.x, a.drop.y - bus.y); if (bus.t > 2 && (d < GLIDE * FALLT * 0.8 || end)) jump(a); } } else if (bus.t * bus.spd >= bus.len - 60) jump(a); }
    updateStorm(dt);
    for (const a of actors) {
      if (!a.alive || a.onBus) continue; a.anim += dt; a.cd -= dt; if (a.swingT > 0) a.swingT -= dt;
      if (a.falling) { a.fall += dt; if (a.bot) botFall(a, dt); else playerInput(a, dt); a.x += a.vx * dt; a.y += a.vy * dt; const d = hyp(a.x - CX, a.y - CY); if (d > IR - 20) { a.x = CX + (a.x - CX) / d * (IR - 20); a.y = CY + (a.y - CY) / d * (IR - 20); } if (a.fall >= FALLT) { a.falling = false; a.vx = a.vy = 0; resolve(a, 13); a.invuln = 0; } continue; }
      if (a.bot) botUpdate(a, dt); else playerInput(a, dt);
      a.x += a.vx * dt; a.y += a.vy * dt; resolve(a, 13);
      if (a.reloading > 0) { a.reloading -= dt; if (a.reloading <= 0) { const s = a.slots[a.cur]; if (s) { const w = WEAP[s.w], need = w.mag - s.mag, take = Math.min(need, a.ammo[w.ammo]); s.mag += take; a.ammo[w.ammo] -= take; } } }
      tryPickup(a, false); if (hyp(a.x - storm.cx, a.y - storm.cy) > storm.r && storm.ph >= 0) damage(a, stormDmg() * dt, null, true);
    }
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i]; let dead = false; b.life -= dt; const dist = hyp(b.vx, b.vy) * dt, n = Math.max(1, Math.ceil(dist / 12));
      for (let k = 0; k < n && !dead; k++) {
        b.x += b.vx * dt / n; b.y += b.vy * dt / n;
        near(b.x, b.y, 3, o => { if (dead) return; if (o.k === 'r') { if (b.x > o.x && b.x < o.x + o.w && b.y > o.y && b.y < o.y + o.h) { dead = true; if (o.built) { o.hp -= b.dmg; if (o.hp <= 0) o.dead = true; } } } else if ((o.rock || o.built) && hyp(b.x - o.x, b.y - o.y) < o.r) dead = true; });
        if (dead) break; for (const t of actors) { if (!t.alive || t.falling || t.onBus || t.team === b.o.team) continue; if (hyp(t.x - b.x, t.y - b.y) < 15) { damage(t, b.dmg, b.o); dead = true; if (!b.o.bot) { blip(900, 0.04, 'square', 0.04); } break; } }
        if (!onIsland(b.x, b.y, -200)) dead = true;
      }
      if (b.life <= 0) dead = true; if (dead) { if (b.splash) explode(b.x, b.y, b.dmg, b.splash, b.o); bullets.splice(i, 1); }
    }
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy *= 0.94; if (p.life <= 0) parts.splice(i, 1); }
    for (const f of feed) f.life -= dt; feed = feed.filter(f => f.life > 0); if (msg) { msg.life -= dt; if (msg.life <= 0) msg = null; } hitFlash = Math.max(0, hitFlash - dt); shake = Math.max(0, shake - dt * 14);
    // camera: you, or whoever you spectate
    let foc = player; if (player && !player.alive) { if (!spec || !spec.alive) spec = actors.find(a => a.alive && a.team === player.team) || actors.find(a => a.alive && a.bot) || player; foc = spec; } if (state === 'bus' && player.onBus) foc = { x: bus.x, y: bus.y, a: Math.atan2(bus.dy, bus.dx), isBus: true };
    focus = foc; if (foc) { cam.x = foc.x; cam.y = foc.y; }
  }
  // ---------------------------------------------------------------- drawing
  function bar(x, y, w, h, v, c, bg) { ctx.fillStyle = bg || 'rgba(0,0,0,.55)'; ctx.fillRect(x, y, w, h); ctx.fillStyle = c; ctx.fillRect(x, y, w * clamp(v, 0, 1), h); ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 1; ctx.strokeRect(x, y, w, h); }
  function txt(t, x, y, size, col, align, bold) { ctx.font = (bold === false ? '' : 'bold ') + size + 'px system-ui, sans-serif'; ctx.textAlign = align || 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(t, x, y); ctx.fillStyle = col || '#fff'; ctx.fillText(t, x, y); }
  function drawHUD() {
    const p = player; if (!p) return;
    // minimap
    const mx = W - 164, my = 12; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(mx - 4, my - 4, 158, 158); ctx.drawImage(mini, mx, my); const k = 150 / MAP; for (const a of actors) if (a.alive && a.team === p.team && a !== p && !a.onBus) { ctx.fillStyle = '#58d0ff'; ctx.fillRect(mx + a.x * k - 2, my + a.y * k - 2, 4, 4); }
    ctx.save(); ctx.beginPath(); ctx.rect(mx, my, 150, 150); ctx.clip(); ctx.strokeStyle = '#c08aff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(mx + storm.cx * k, my + storm.cy * k, Math.max(1, storm.r * k), 0, TAU); ctx.stroke(); if (storm.ph >= 0 && storm.ph < PH.length && !storm.shrinking) { ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(mx + storm.nx * k, my + storm.ny * k, storm.nr * k, 0, TAU); ctx.stroke(); }
    if (bus && bus.t * bus.spd < bus.len) { ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(mx + bus.x0 * k, my + bus.y0 * k); ctx.lineTo(mx + (bus.x0 + bus.dx * bus.len) * k, my + (bus.y0 + bus.dy * bus.len) * k); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = '#3f7fe0'; ctx.fillRect(mx + bus.x * k - 3, my + bus.y * k - 3, 6, 6); }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(mx + (p.alive ? p.x : cam.x) * k, my + (p.alive ? p.y : cam.y) * k, 3.5, 0, TAU); ctx.fill(); { const an = p.alive ? view.yaw : 0; ctx.beginPath(); ctx.moveTo(mx + p.x * k, my + p.y * k); ctx.lineTo(mx + p.x * k + Math.cos(an) * 12, my + p.y * k + Math.sin(an) * 12); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); } ctx.beginPath(); ctx.arc(mx + (p.alive ? p.x : cam.x) * k, my + (p.alive ? p.y : cam.y) * k, 3.5, 0, TAU); ctx.strokeStyle = '#4aa8ff'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
    // counters
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.beginPath(); ctx.roundRect(W - 164, 172, 76, 26, 8); ctx.fill(); ctx.beginPath(); ctx.roundRect(W - 82, 172, 70, 26, 8); ctx.fill(); txt((sel.mode ? 'TEAMS ' + teamsAlive() : 'ALIVE ' + aliveCount()), W - 126, 191, 14, '#fff'); txt('KILLS ' + p.kills, W - 47, 191, 14, '#ffd23f');
    const stTxt = storm.ph < 0 ? 'Storm forms after the drop' : storm.ph >= PH.length ? 'Final circle' : storm.shrinking ? 'STORM CLOSING ' + Math.ceil(PH[storm.ph].s - storm.tm) + 's' : 'Storm shrinks in ' + Math.ceil(PH[storm.ph].w - storm.tm) + 's'; txt(stTxt, W - 88, 216, 13, storm.shrinking ? '#d9a8ff' : '#fff');
    // feed
    feed.forEach((f, i) => txt(f.t, 14, 26 + i * 20, 14, f.you ? '#ffd23f' : '#eee', 'left'));
    if (msg) txt(msg.t, W / 2, 110, 16, '#ffd23f');
    if (p.alive) {
      bar(W / 2 - 150, H - 36, 300, 12, p.hp / 100, '#4ad06a'); bar(W / 2 - 150, H - 52, 300, 12, p.sh / 100, '#4aa8ff'); txt(Math.ceil(p.hp) + '', W / 2, H - 26, 11, '#fff'); if (p.sh > 0) txt(Math.ceil(p.sh) + '', W / 2, H - 42, 11, '#fff');
      for (let i = 0; i < 6; i++) { const x = W / 2 - 180 + i * 60, y = H - 118, s = p.slots[i]; ctx.fillStyle = i === p.cur ? 'rgba(255,255,255,.28)' : 'rgba(0,0,0,.55)'; ctx.fillRect(x, y, 54, 54); ctx.strokeStyle = s ? RAR[s.r].c : '#556'; ctx.lineWidth = i === p.cur ? 3 : 1.5; ctx.strokeRect(x, y, 54, 54); txt('' + (i + 1), x + 8, y + 12, 11, '#aab', 'left'); if (s) { const w = WEAP[s.w]; txt(w.melee ? 'Pickaxe' : w.name.replace('Assault ', 'A.').replace(' Launcher', ''), x + 27, y + 30, 10, '#fff'); if (!w.melee) txt(s.mag + '/' + p.ammo[w.ammo], x + 27, y + 46, 11, s.mag ? '#ffe9a0' : '#ff7a7a'); } }
      txt(MODES[sel.mode].n + (view.fp ? ' · 1st person' : '') + ' (V camera)', 14, H - 90, 11, '#aab', 'left'); txt('Wood ' + p.mats, 14, H - 70, 14, '#d8b070', 'left'); txt('Bandage ' + p.inv.bandage + '  Medkit ' + p.inv.medkit + '  (H)', 14, H - 50, 13, '#fff', 'left'); txt('Mini ' + p.inv.mini + '  Potion ' + p.inv.shield + '  (J)', 14, H - 30, 13, '#9ad0ff', 'left');
      if (p.reloading > 0) txt('Reloading...', W / 2, H - 130, 14, '#fff'); if (p.use) txt('Using ' + HEALS[p.use.t].name + '...', W / 2, H - 130, 14, '#fff');
      let hint = ''; { const it = nearestItem(p, 52); if (it) hint = it.k === 'chest' ? 'E: open chest' : 'E: pick up ' + itemName(it); } if (hint && !p.falling) txt(hint, W / 2, H - 140, 15, '#ffd23f');
      if (state === 'bus' && p.onBus) { txt('Press SPACE to jump from the battle bus!', W / 2, 90, 22, '#fff'); txt('The bus leaves the island in ' + Math.max(0, Math.ceil((bus.len - bus.t * bus.spd) / bus.spd)) + 's', W / 2, 116, 14, '#ddd'); }
      if (p.falling) txt('Glide with WASD toward where you want to land', W / 2, 90, 17, '#fff');
    }
    if (hitFlash > 0) { ctx.fillStyle = 'rgba(255,0,0,' + hitFlash * 0.7 + ')'; ctx.fillRect(0, 0, W, H); }
    if (p.alive && hyp(p.x - storm.cx, p.y - storm.cy) > storm.r && storm.ph >= 0) { ctx.fillStyle = 'rgba(150,50,230,.2)'; ctx.fillRect(0, 0, W, H); txt('IN THE STORM', W / 2, 150, 18, '#d9a8ff'); }
    if (state === 'over') { ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, H / 2 - 100, W, 210); txt('ELIMINATED', W / 2, H / 2 - 40, 54, '#ff5a5a'); txt(MODES[sel.mode].n + ' · your ' + (sel.mode ? 'team' : 'place') + ': #' + p.place + ' of ' + NTEAMS + '  ·  ' + p.kills + ' elimination' + (p.kills === 1 ? '' : 's'), W / 2, H / 2 + 10, 22, '#fff'); txt('Spectating · press R or Enter to return to the menu', W / 2, H / 2 + 50, 16, '#ccd'); }
    if (state === 'win') { ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(0, H / 2 - 110, W, 230); txt('VICTORY ROYALE', W / 2, H / 2 - 30, 62, '#ffd23f'); txt((sel.mode ? 'Last team standing with ' : 'Last man standing with ') + p.kills + ' elimination' + (p.kills === 1 ? '' : 's') + '!', W / 2, H / 2 + 20, 24, '#fff'); txt('Press R or Enter to play again', W / 2, H / 2 + 62, 16, '#ccd'); }
  }
  function drawMenu() {
    ctx.fillStyle = 'rgba(8,14,36,.58)'; ctx.fillRect(0, 0, W, H);
    ctx.font = 'bold 72px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 8; ctx.strokeStyle = '#0a1230'; ctx.strokeText('LAST MAN STANDING', W / 2, 100); const gr = ctx.createLinearGradient(0, 50, 0, 105); gr.addColorStop(0, '#fff6c0'); gr.addColorStop(1, '#ffb02e'); ctx.fillStyle = gr; ctx.fillText('LAST MAN STANDING', W / 2, 100);
    txt('3D battle royale  ·  ' + NPL + ' players  ·  1 winner  ·  everyone else is a bot', W / 2, 140, 18, '#e8f0ff'); txt('CHOOSE YOUR GAME TYPE', W / 2, 262, 20, '#ffd23f');
    for (const b of menuButtons()) { const on = b.mode !== undefined ? sel.mode === b.mode : b.go ? false : view.fp === b.cam, hov = mouse.x > b.x && mouse.x < b.x + b.w && mouse.y > b.y && mouse.y < b.y + b.h;
      ctx.fillStyle = b.go ? (hov ? '#ffc84a' : '#ffa81e') : on ? 'rgba(255,210,63,.28)' : hov ? 'rgba(255,255,255,.2)' : 'rgba(0,0,0,.5)'; ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 12); ctx.fill(); ctx.strokeStyle = on ? '#ffd23f' : b.go ? '#fff' : 'rgba(255,255,255,.4)'; ctx.lineWidth = on ? 3 : 1.5; ctx.stroke();
      if (b.mode !== undefined) { const m = MODES[b.mode]; txt(m.n, b.x + b.w / 2, b.y + 40, 30, on ? '#ffd23f' : '#fff'); txt(m.d, b.x + b.w / 2, b.y + 66, 13, '#cfe0ff', 'center', false); txt('[' + (b.mode + 1) + ']', b.x + b.w / 2, b.y + 87, 12, '#8ea4d8', 'center', false); }
      else if (b.go) txt('DROP IN  (Enter)', b.x + b.w / 2, b.y + 41, 24, '#2a1a00'); else txt(b.cam ? 'FIRST PERSON' : 'THIRD PERSON', b.x + b.w / 2, b.y + 30, 17, on ? '#ffd23f' : '#fff'); }
    txt('Camera (V to switch any time):', W / 2, 414, 13, '#aebfe8', 'center', false);
    txt('Jump from the bus  ·  Loot weapons, shields and chests (E to pick up)  ·  C to crouch  ·  Chop trees and build walls (Q)  ·  Stay inside the storm', W / 2, 600, 13, '#cfe0ff', 'center', false); if (best) txt('Best: ' + best + ' elimination' + (best === 1 ? '' : 's') + ' in a win', W / 2, 622, 13, '#ffd23f');
  }
  function drawOverlay() {
    const p = player; if (!R3 || !p) return;
    for (const a of actors) { if (!a.alive || a.onBus || a === p || a.falling && a.fall < 0.2) continue; const mate = a.team === p.team; if (!mate && hyp(a.x - cam.x, a.y - cam.y) > 520) continue; const q = R3.project(a.x, a.y, 64 + (a.falling ? (1 - a.fall / FALLT) * BUSH : 0)); if (!q) continue; const bw = 34; ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(q.x - bw / 2, q.y, bw, 5); ctx.fillStyle = mate ? '#58d0ff' : '#ff6a6a'; ctx.fillRect(q.x - bw / 2, q.y, bw * clamp(a.hp / 100, 0, 1), 3); if (a.sh > 0) { ctx.fillStyle = '#4aa8ff'; ctx.fillRect(q.x - bw / 2, q.y + 3, bw * clamp(a.sh / 100, 0, 1), 2); } if (mate) txt(a.name, q.x, q.y - 4, 12, '#9ae0ff'); }
    if (p.alive && state !== 'bus' || p.alive && p.falling) { const cx = W / 2, cy = H / 2, g = 7; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - g - 6, cy); ctx.lineTo(cx - g, cy); ctx.moveTo(cx + g, cy); ctx.lineTo(cx + g + 6, cy); ctx.moveTo(cx, cy - g - 6); ctx.lineTo(cx, cy - g); ctx.moveTo(cx, cy + g); ctx.lineTo(cx, cy + g + 6); ctx.stroke(); }
  }
  // ---------------------------------------------------------------- loop
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!keys.has('KeyP')) { if (state === 'menu') time += dt; else update(dt); }
    R3 = window.R3; if (state === 'menu' && locked()) document.exitPointerLock(); ctx.clearRect(0, 0, W, H); if (R3) R3.render(dt); if (state === 'menu') drawMenu(); else { drawOverlay(); drawHUD(); }
    requestAnimationFrame(frame);
  }
  if (location.hash === '#debug') window.__l = { start: startMatch, step: (dt, n) => { for (let i = 0; i < n; i++) update(dt); }, get: () => ({ state, actors, items, storm, bus, player, bullets, buildings, trees }), jump, keys, mouse, fire, hasGun, aliveCount, interact, build, giveWeapon, setMode: i => { sel.mode = i; }, view };
  buildWorld(); makeMini(); items = [];
  window.LMS = { MAP, FALLT, BUSH, CX, CY, WEAP, RAR, PHN: PH.length, groundCol, view, biomeAt, POIS,
    get obs() { return obs; }, get buildings() { return buildings; }, get trees() { return trees; }, get rocks() { return rocks; }, get lakes() { return lakes; }, get items() { return items; }, get actors() { return actors; }, get bullets() { return bullets; }, get parts() { return parts; },
    get storm() { return storm; }, get bus() { return bus; }, get state() { return state; }, get player() { return player; }, get focus() { return focus; }, get time() { return time; }, get shake() { return shake; } };
  requestAnimationFrame(frame);
})();
