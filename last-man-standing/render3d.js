/* render3d.js - the Three.js view for LAST MAN STANDING. It only reads the simulation state exposed as window.LMS. */
(() => {
  'use strict';
  const L = window.LMS, W = 960, H = 640, TAU = Math.PI * 2, gl = document.getElementById('gl');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: true }); } catch (e) { window.R3 = null; return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.NoToneMapping;
  const HORIZON = 0xd2e8f8, scene = new THREE.Scene(); scene.background = new THREE.Color(HORIZON); scene.fog = new THREE.Fog(HORIZON, 1500, 7200);
  const camera = new THREE.PerspectiveCamera(70, W / H, 2, 14000);
  scene.add(new THREE.HemisphereLight(0xdcecff, 0x80906a, 1.05));
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.0), SUNDIR = new THREE.Vector3(0.55, 0.78, 0.3).normalize(); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = -520; sc.right = 520; sc.top = 520; sc.bottom = -520; sc.near = 10; sc.far = 3200; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 1.2; scene.add(sun, sun.target);
  const MAP = L.MAP, M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), hash = (x, y) => { const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); };
  const setM = (mesh, i, x, y, z, sx, sy, sz, ry) => { Q.setFromAxisAngle(UP, ry || 0); M4.compose(V.set(x, y, z), Q, S.set(sx, sy, sz)); mesh.setMatrixAt(i, M4); };
  const inst = (geo, mat, cap, col, cast, recv) => { const m = new THREE.InstancedMesh(geo, mat, cap); m.frustumCulled = false; m.count = 0; if (col) m.setColorAt(0, C.set('#fff')); m.castShadow = !!cast; m.receiveShadow = !!recv; scene.add(m); return m; };
  const flush = m => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; };
  // ---------------------------------------------------------------- sky, sun, clouds
  { const g = new THREE.SphereGeometry(10500, 32, 18), pos = g.attributes.position, col = new Float32Array(pos.count * 3), top = new THREE.Color('#2f78cf'), mid = new THREE.Color('#79b6ee'), hor = new THREE.Color(HORIZON), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) { const h = pos.getY(i) / 10500; if (h > 0) c.copy(hor).lerp(mid, Math.min(1, h * 3.2)).lerp(top, Math.max(0, Math.min(1, (h - 0.25) * 1.6))); else c.copy(hor); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); var skyM = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); skyM.renderOrder = -10; scene.add(skyM);
    const sunD = new THREE.Mesh(new THREE.CircleGeometry(520, 24), new THREE.MeshBasicMaterial({ color: 0xfff6d0, fog: false, depthWrite: false })), halo = new THREE.Mesh(new THREE.CircleGeometry(1500, 24), new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.22, fog: false, depthWrite: false })); sunD.renderOrder = halo.renderOrder = -9; skyM.add(sunD, halo); sunD.position.copy(SUNDIR).multiplyScalar(9800); halo.position.copy(SUNDIR).multiplyScalar(9790); sunD.lookAt(0, 0, 0); halo.lookAt(0, 0, 0); }
  const cloudM = inst(new THREE.SphereGeometry(1, 10, 7), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, fog: false }), 700, 0, 0, 0);
  { let n = 0; for (let c = 0; c < 110; c++) { const cx = (hash(c, 1) - 0.5) * 22000, cz = (hash(c, 2) - 0.5) * 22000, cy = 2300 + hash(c, 3) * 1300, k = 3 + Math.floor(hash(c, 4) * 4), sz = 260 + hash(c, 5) * 360; for (let i = 0; i < k; i++) { setM(cloudM, n++, cx + (i - k / 2) * sz * 0.8, cy + (hash(c, i) - 0.5) * 60, cz + (hash(i, c) - 0.5) * sz * 0.6, sz * (0.8 + hash(i, 9) * 0.5), sz * 0.3, sz * 0.7, 0); } } cloudM.count = n; flush(cloudM); }
  // ---------------------------------------------------------------- water + ground
  const wtc = document.createElement('canvas'); wtc.width = wtc.height = 256; { const w = wtc.getContext('2d'); w.fillStyle = '#fff'; w.fillRect(0, 0, 256, 256); w.strokeStyle = 'rgba(120,170,210,.35)'; w.lineWidth = 3; for (let i = 0; i < 26; i++) { const x = hash(i, 7) * 256, y = hash(i, 8) * 256; w.beginPath(); w.moveTo(x, y); w.quadraticCurveTo(x + 20, y - 6, x + 44, y); w.stroke(); w.beginPath(); w.moveTo(x - 256, y); w.quadraticCurveTo(x - 236, y - 6, x - 212, y); w.stroke(); } }
  const wtex = new THREE.CanvasTexture(wtc); wtex.wrapS = wtex.wrapT = THREE.RepeatWrapping; wtex.repeat.set(160, 160); const wmat = new THREE.MeshPhongMaterial({ color: 0x1d6aaa, specular: 0xbcd8f0, shininess: 70, map: wtex });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000).rotateX(-Math.PI / 2), wmat); water.position.set(MAP / 2, -3, MAP / 2); water.receiveShadow = true; scene.add(water);
  const TEXN = 4096, tc = document.createElement('canvas'); tc.width = tc.height = TEXN; const tx = tc.getContext('2d'), TS = 40, TP = TEXN / MAP * TS;
  for (let j = 0; j < MAP / TS; j++) for (let i = 0; i < MAP / TS; i++) { tx.fillStyle = L.groundCol(i * TS + 20, j * TS + 20); tx.fillRect(i * TP, j * TP, TP + 1, TP + 1); }
  for (let k = 0; k < 9000; k++) { const x = hash(k, 3) * MAP, y = hash(k, 4) * MAP, d = Math.hypot(x - L.CX, y - L.CY); if (d > 5000) continue; const bi = L.biomeAt(x, y), r = (60 + hash(k, 5) * 160) * TEXN / MAP, dark = hash(k, 6) < 0.5; const g = tx.createRadialGradient(x * TEXN / MAP, y * TEXN / MAP, 0, x * TEXN / MAP, y * TEXN / MAP, r); g.addColorStop(0, dark ? 'rgba(20,40,10,.10)' : 'rgba(255,255,220,.09)'); g.addColorStop(1, 'rgba(0,0,0,0)'); if (bi === 3) { g.addColorStop(0, dark ? 'rgba(120,150,190,.12)' : 'rgba(255,255,255,.2)'); } tx.fillStyle = g; tx.fillRect(x * TEXN / MAP - r, y * TEXN / MAP - r, r * 2, r * 2); }
  const tex = new THREE.CanvasTexture(tc); tex.anisotropy = renderer.capabilities.getMaxAnisotropy(); const ground = new THREE.Mesh(new THREE.PlaneGeometry(MAP, MAP).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: tex })); ground.position.set(MAP / 2, 0, MAP / 2); ground.receiveShadow = true; scene.add(ground);
  // ---------------------------------------------------------------- static scenery
  const wallMesh = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), 3200, 1, 1, 1), trimMesh = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0x4a3f3a }), 6400, 0, 1, 1), roofMesh = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), 800, 1, 1, 0), builtMesh = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), 500, 1, 1, 1), floorMesh = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), 400, 1, 0, 1);
  const trunkMesh = inst(new THREE.CylinderGeometry(0.22, 0.34, 1, 7), new THREE.MeshLambertMaterial(), 6000, 1, 1, 0), leafA = inst(new THREE.ConeGeometry(1, 1, 8), new THREE.MeshLambertMaterial(), 6000, 1, 1, 0), leafB = inst(new THREE.ConeGeometry(1, 1, 8), new THREE.MeshLambertMaterial(), 6000, 1, 1, 0), leafC = inst(new THREE.ConeGeometry(1, 1, 8), new THREE.MeshLambertMaterial(), 6000, 1, 1, 0), roundM = inst(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ flatShading: true }), 6000, 1, 1, 0);
  const rockMesh = inst(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ flatShading: true }), 900, 1, 1, 1), grassM = inst(new THREE.ConeGeometry(1, 1, 4), new THREE.MeshLambertMaterial(), 36000, 1, 0, 0);
  const lakeGeo = new THREE.CylinderGeometry(1, 1, 1, 48), lakeMat = new THREE.MeshPhongMaterial({ color: 0x2a86cc, specular: 0xcfe6ff, shininess: 90, map: wtex }); let lakeMeshes = [];
  const itemMesh = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), 700, 1, 0, 0), beamMesh = inst(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }), 700, 1);
  const bulletMesh = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 600, 1), partMesh = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 600, 1);
  const stormMat = new THREE.MeshBasicMaterial({ color: 0x8a3aff, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false, fog: false }), storm = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 3200, 96, 1, true), stormMat); scene.add(storm);
  const next = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 400, 96, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, fog: false })); scene.add(next);
  // battle bus
  const bus = new THREE.Group(); { const mt = c => new THREE.MeshLambertMaterial({ color: c }); const b = new THREE.Mesh(new THREE.BoxGeometry(170, 50, 76), mt(0x3f7fe0)); bus.add(b); const w = new THREE.Mesh(new THREE.BoxGeometry(100, 20, 78), mt(0xe8f2ff)); w.position.set(-10, 10, 0); bus.add(w); const nose = new THREE.Mesh(new THREE.BoxGeometry(30, 34, 70), mt(0x2f64b8)); nose.position.set(92, -6, 0); bus.add(nose); const ball = new THREE.Mesh(new THREE.SphereGeometry(34, 14, 10), mt(0xff6a3a)); ball.position.set(-4, 80, 0); ball.scale.set(2.2, 1, 1.2); bus.add(ball); for (const z of [-24, 24]) { const rope = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 50, 4), mt(0x333333)); rope.position.set(-4, 50, z); bus.add(rope); } const t = new THREE.Mesh(new THREE.BoxGeometry(14, 40, 80), mt(0xffd23f)); t.position.set(-90, 8, 0); bus.add(t); for (const z of [-40, 40]) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 8, 12), mt(0x222222)); wh.rotation.x = Math.PI / 2; wh.position.set(40, -26, z); bus.add(wh); const wh2 = wh.clone(); wh2.position.x = -50; bus.add(wh2); } } bus.scale.setScalar(1.7); bus.traverse(o => { o.castShadow = false; }); scene.add(bus);
  // ---------------------------------------------------------------- actors (blocky soldiers holding real-looking guns)
  const shadowGeo = new THREE.CircleGeometry(13, 14).rotateX(-Math.PI / 2), shadowMat = new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.3, depthWrite: false });
  const GUNS = { pick: { b: [3, 3, 3], p: [0, 0, 0] }, pistol: { b: [10, 5, 3], bar: [8, 2.4], mag: [0, -5], col: 0x4a4f58 }, smg: { b: [16, 6, 4], bar: [10, 2.6], mag: [2, -9], col: 0x555a4a }, ar: { b: [22, 6, 4], bar: [16, 2.6], mag: [1, -8], stock: 8, col: 0x4a5a48 }, shotgun: { b: [22, 6, 4.4], bar: [18, 3.4], mag: null, stock: 8, col: 0x7a4a30 }, sniper: { b: [26, 5, 4], bar: [26, 2.2], mag: [0, -6], stock: 10, col: 0x38485e, scope: 1 }, rocket: { b: [20, 7, 7], bar: [14, 8], mag: null, stock: 4, col: 0x6a5a3a } };
  const mat = (c, o) => new THREE.MeshLambertMaterial(Object.assign({ color: c }, o)), flashMat = new THREE.MeshBasicMaterial({ color: 0xffd060 }), skinMat = mat(0xf0c8a0), legMat = mat(0x2b3140), bootMat = mat(0x1d1f26), darkMat = mat(0x333842), boxG = new THREE.BoxGeometry(1, 1, 1);
  const box = (w, h, d, m, x, y, z, par) => { const o = new THREE.Mesh(boxG, m); o.scale.set(w, h, d); o.position.set(x, y, z); o.castShadow = true; if (par) par.add(o); return o; };
  function mkMesh(a) {
    const g = new THREE.Group(), tm = mat(a.skin), tm2 = mat(new THREE.Color(a.skin).multiplyScalar(0.7));
    const legs = [-1, 1].map(s => { const pv = new THREE.Group(); pv.position.set(0, 23, s * 4.2); box(5.5, 20, 6, legMat, 0, -10, 0, pv); box(8, 4, 6.4, bootMat, 1.2, -21, 0, pv); g.add(pv); return pv; });
    box(9, 19, 15, tm, 0, 33, 0, g); box(10, 5, 15.4, tm2, 0, 25, 0, g); box(5, 14, 11, tm2, -7, 34, 0, g);
    const head = new THREE.Mesh(new THREE.SphereGeometry(6.4, 12, 10), skinMat); head.position.set(0.5, 49, 0); head.castShadow = true; g.add(head); const hat = new THREE.Mesh(new THREE.SphereGeometry(7.3, 12, 8, 0, TAU, 0, Math.PI * 0.58), tm2); hat.position.set(0, 50.5, 0); hat.castShadow = true; g.add(hat); box(2, 3, 11, darkMat, 5.6, 49.5, 0, g);
    const gunG = new THREE.Group(); gunG.position.set(9, 35, 4.5); g.add(gunG);
    const arms = [-1, 1].map(s => { const pv = new THREE.Group(); pv.position.set(0, 41, s * 9.4); box(4.2, 15, 4.2, tm, 0, -6.5, 0, pv); box(4.4, 4.4, 4.4, skinMat, 0, -14.5, 0, pv); g.add(pv); return pv; });
    const chute = new THREE.Mesh(new THREE.SphereGeometry(38, 16, 8, 0, TAU, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xf6f8fc, side: THREE.DoubleSide })); chute.position.y = 92; g.add(chute); for (const [x, z] of [[-18, -18], [18, -18], [-18, 18], [18, 18]]) { const ln = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 62, 3), darkMat); ln.position.set(x * 0.5, 62, z * 0.5); ln.rotation.set(z * 0.012, 0, -x * 0.012); chute.add(ln); ln.position.y -= 92; }
    const sh = new THREE.Mesh(shadowGeo, shadowMat); scene.add(sh); scene.add(g); allM.push(g, sh); a.m3 = { g, legs, arms, gunG, head, chute, sh, gunKey: null, flash: null }; return a.m3;
  }
  function setGun(m, key, rarCol) {
    const G = m.gunG; while (G.children.length) G.remove(G.children[0]); m.gunKey = key; m.flash = null; const d = GUNS[key];
    if (key === 'pick') { box(34, 2.2, 2.2, mat(0x7a5a38), 12, 0, 0, G); box(3, 4, 14, mat(0x8a9098), 28, 0, 0, G); box(3, 7, 3, mat(0x8a9098), 30, -2.5, 6, G); box(3, 7, 3, mat(0x8a9098), 30, -2.5, -6, G); return; }
    const gm = mat(d.col); box(d.b[0], d.b[1], d.b[2], gm, d.b[0] / 2, 0, 0, G); box(d.bar[0], d.bar[1], d.bar[1], darkMat, d.b[0] + d.bar[0] / 2 - 2, 0.6, 0, G); if (d.mag) box(3, 8, 3.2, darkMat, d.b[0] * 0.45 + d.mag[0], d.mag[1], 0, G); if (d.stock) box(d.stock, 5, 3.4, gm, -d.stock / 2, -0.8, 0, G); if (d.scope) { box(8, 2.5, 2.5, darkMat, 12, 4, 0, G); }
    if (key === 'rocket') { const cone = new THREE.Mesh(new THREE.ConeGeometry(4.6, 9, 8), mat(0xc84a2a)); cone.rotation.z = -Math.PI / 2; cone.position.set(d.b[0] + d.bar[0] - 2, 0, 0); G.add(cone); }
    const fl = new THREE.Mesh(new THREE.ConeGeometry(3.4, 11, 6), flashMat); fl.rotation.z = -Math.PI / 2; fl.position.set(d.b[0] + d.bar[0] + 5, 0.6, 0); fl.visible = false; G.add(fl); m.flash = fl;
  }
  const allM = [];
  // ---------------------------------------------------------------- build static things from the sim's world
  const dyn = { deadHash: -1 }, roofs = [];
  function reset() {
    let n = 0, nt = 0; for (const o of L.obs) if (o.k === 'r' && !o.built) { const h = 70; setM(wallMesh, n, o.x + o.w / 2, h / 2, o.y + o.h / 2, o.w, h, o.h); { const cxm = o.x + o.w / 2, cym = o.y + o.h / 2, bb = L.buildings.find(b => cxm > b.x - 2 && cxm < b.x + b.w + 2 && cym > b.y - 2 && cym < b.y + b.h + 2); wallMesh.setColorAt(n, C.set(bb ? bb.col : '#cdbfae').offsetHSL(0, 0, -0.04)); } n++; if (nt < 6300) { setM(trimMesh, nt++, o.x + o.w / 2, 4, o.y + o.h / 2, o.w + 2.4, 8, o.h + 2.4); setM(trimMesh, nt++, o.x + o.w / 2, h - 3, o.y + o.h / 2, o.w + 3, 6, o.h + 3); } } wallMesh.count = n; trimMesh.count = nt; flush(wallMesh); flush(trimMesh);
    n = 0; roofs.length = 0; for (const b of L.buildings) { setM(floorMesh, n, b.x + b.w / 2, 1.5, b.y + b.h / 2, b.w, 3, b.h); floorMesh.setColorAt(n, C.set(b.floor || '#8a7a68')); n++; roofs.push(b); } floorMesh.count = n; flush(floorMesh);
    n = 0; for (const o of L.rocks) { const k = hash(o.x, o.y); setM(rockMesh, n, o.x, o.r * 0.32, o.y, o.r * (0.9 + k * 0.3), o.r * (0.55 + k * 0.4), o.r * (1.1 - k * 0.2), k * 6); rockMesh.setColorAt(n, C.set(L.biomeAt(o.x, o.y) === 3 ? '#b4bcc6' : L.biomeAt(o.x, o.y) === 2 ? '#a89478' : '#8a8d92').offsetHSL(0, 0, (k - 0.5) * 0.1)); n++; } rockMesh.count = n; flush(rockMesh);
    for (const m of lakeMeshes) scene.remove(m); lakeMeshes = L.lakes.map(l => { const m = new THREE.Mesh(lakeGeo, lakeMat); m.scale.set(l.r, 2.5, l.r); m.position.set(l.x, 1, l.y); m.receiveShadow = true; scene.add(m); return m; });
    // grass tufts, flowers, shrubs by biome
    n = 0; for (let k = 0; k < 90000 && n < 36000; k++) { const x = hash(k, 11) * MAP, y = hash(k, 12) * MAP, d = Math.hypot(x - L.CX, y - L.CY); if (d > 5000) continue; const bi = L.biomeAt(x, y); if (bi === 3 && hash(k, 13) < 0.7) continue; if (L.POIS.some(p => Math.hypot(x - p[1], y - p[2]) < p[3])) continue; if (L.lakes.some(l => Math.hypot(x - l.x, y - l.y) < l.r + 20)) continue; const q = hash(k, 14);
      let col, h = 9 + q * 9, w = 2.6; if (bi === 2) { col = q < 0.5 ? '#a99a52' : '#8a8a48'; h = 6 + q * 8; } else if (bi === 3) { col = '#b8c8d6'; h = 5; } else if (bi === 4) { col = q < 0.5 ? '#3d5a30' : '#566b34'; h = 12 + q * 12; w = 2.2; } else if (bi === 1) col = q < 0.5 ? '#2f7a36' : '#3d8a40'; else col = q < 0.5 ? '#5aa84a' : '#7bc15a';
      if (bi === 0 && hash(k, 15) < 0.07) { col = ['#f2d84a', '#f07aa8', '#fff', '#b07af0'][Math.floor(hash(k, 16) * 4)]; h = 4; w = 2.4; setM(grassM, n, x, 20, y, 0, 0, 0, 0); }
      setM(grassM, n, x, h / 2, y, w, h, w, q * 6); grassM.setColorAt(n, C.set(col)); n++; } grassM.count = n; flush(grassM);
    dyn.deadHash = -1; for (const o of allM) scene.remove(o); allM.length = 0; for (const a of L.actors) a.m3 = null;
  }
  const TCOL = [['#6a4a2a', '#2f7a3a', '#3f9a4a', '#4faa58'], ['#6a4a2a', '#c8dce8', '#e4f0f6', '#f6fafc'], ['#3f8f4a', '#000', '#000', '#000'], ['#4a3a2a', '#35553a', '#46684a', '#3c5c40']], PCOL = ['#6a4a2a', '#5ab04a', '#78c860'];
  function syncTrees() {
    let h = 0; for (const t of L.trees) h += t.dead ? 1 : 0; if (h === dyn.deadHash) return; dyn.deadHash = h; let n = 0, nr = 0;
    for (const t of L.trees) { if (t.dead) continue; const r = t.r, k = hash(t.x, t.y), sc = 0.85 + k * 0.5, j = (k - 0.5) * 0.08; let c;
      if (t.ty === 2) { c = TCOL[2]; setM(trunkMesh, n, t.x, 24 * sc, t.y, r * 1.5, 48 * sc, r * 1.5, 0); trunkMesh.setColorAt(n, C.set(c[0]).offsetHSL(0, 0, j)); setM(leafA, n, t.x, 0, t.y, 0, 0, 0); setM(leafB, n, t.x, 0, t.y, 0, 0, 0); setM(leafC, n, t.x, 0, t.y, 0, 0, 0); leafA.setColorAt(n, C.set('#000')); leafB.setColorAt(n, C.set('#000')); leafC.setColorAt(n, C.set('#000'));
        if (nr < 5990) { setM(roundM, nr, t.x + r * 1.2, 30 * sc, t.y, r * 0.6, 11 * sc, r * 0.6, 0); roundM.setColorAt(nr, C.set(c[0]).offsetHSL(0, 0, j)); nr++; } }
      else if (t.pl || t.ty === 3) { c = t.pl ? PCOL : TCOL[3]; setM(trunkMesh, n, t.x, 18 * sc, t.y, r * 0.8, 36 * sc, r * 0.8, k * 6); trunkMesh.setColorAt(n, C.set(c[0])); setM(leafA, n, t.x, 0, t.y, 0, 0, 0); setM(leafB, n, t.x, 0, t.y, 0, 0, 0); setM(leafC, n, t.x, 0, t.y, 0, 0, 0); leafA.setColorAt(n, C.set('#000')); leafB.setColorAt(n, C.set('#000')); leafC.setColorAt(n, C.set('#000'));
        if (nr < 5990) { setM(roundM, nr, t.x, 52 * sc, t.y, r * 1.5 * sc, r * 1.15 * sc, r * 1.5 * sc, k * 6); roundM.setColorAt(nr, C.set(c[1]).offsetHSL(j, 0, j * 1.5)); nr++; } if (nr < 5990) { setM(roundM, nr, t.x + r * 0.7, 62 * sc, t.y + r * 0.3, r * 0.95 * sc, r * 0.8 * sc, r * 0.95 * sc, k * 3); roundM.setColorAt(nr, C.set(c[2]).offsetHSL(j, 0, j * 1.5)); nr++; } }
      else { c = TCOL[t.ty]; setM(trunkMesh, n, t.x, 15 * sc, t.y, r * 0.8, 30 * sc, r * 0.8, 0); trunkMesh.setColorAt(n, C.set(c[0])); setM(leafA, n, t.x, 36 * sc, t.y, r * 2.2 * sc, 40 * sc, r * 2.2 * sc, k * 6); setM(leafB, n, t.x, 58 * sc, t.y, r * 1.6 * sc, 38 * sc, r * 1.6 * sc, k * 6); setM(leafC, n, t.x, 78 * sc, t.y, r * 1.0 * sc, 34 * sc, r * 1.0 * sc, k * 6); leafA.setColorAt(n, C.set(c[1]).offsetHSL(j, 0, j)); leafB.setColorAt(n, C.set(c[2]).offsetHSL(j, 0, j)); leafC.setColorAt(n, C.set(c[3]).offsetHSL(j, 0, j)); }
      n++; }
    trunkMesh.count = leafA.count = leafB.count = leafC.count = n; roundM.count = nr; for (const m of [trunkMesh, leafA, leafB, leafC, roundM]) flush(m);
  }
  // ---------------------------------------------------------------- camera (over-the-shoulder, like Fortnite)
  const SHOULDER = 40;
  function camFor(f, st, t, dt) {
    const v = L.view, shake = L.shake, rx = shake ? (Math.random() - 0.5) * shake * 1.5 : 0, ry = shake ? (Math.random() - 0.5) * shake * 1.5 : 0;
    if (st === 'menu') { const a = t * 0.05; camera.position.set(L.CX + Math.cos(a) * 4300, 1500 + Math.sin(t * 0.3) * 250, L.CY + Math.sin(a) * 4300); camera.lookAt(L.CX, 0, L.CY); return; }
    if (!f) return;
    const mine = f === L.player && L.player.alive, yaw = mine ? v.yaw : (f.a || v.yaw), pit = mine ? v.pitch : 0.3, dx = Math.cos(yaw), dz = Math.sin(yaw), alt = f.falling ? (1 - f.fall / L.FALLT) * L.BUSH : 0, cro = f.cro || 0;
    if (f.isBus) { const p = Math.max(0.15, v.pitch + 0.3); camera.position.set(f.x - dx * 800 * Math.cos(p) + rx, L.BUSH + 300 + Math.sin(p) * 420, f.y - dz * 800 * Math.cos(p)); camera.lookAt(f.x + dx * 150, L.BUSH - 200, f.y + dz * 150); return; }
    const e = pit - 0.22, ce = Math.cos(e), se = Math.sin(e), fx = dx * ce, fy = -se, fz = dz * ce;
    if (v.fp && mine) { const eh = alt + 46 - cro * 18; camera.position.set(f.x + dx * 6 + rx, eh + ry, f.y + dz * 6); camera.lookAt(camera.position.x + fx * 100, camera.position.y + fy * 100, camera.position.z + fz * 100); return; }
    const D = f.falling ? 260 : 118, sd = f.falling ? 0 : SHOULDER, px = f.x, py = alt + 54 - cro * 14, pz = f.y; // pivot just above the shoulder
    let cx = px - fx * D - dz * 0 + (-dz) * sd, cy = py - fy * D, cz = pz - fz * D + dx * sd; cy = Math.max(cy, 7);
    camera.position.set(cx + rx, cy + ry, cz); camera.lookAt(cx + fx * 100, cy + fy * 100, cz + fz * 100);
  }
  // ---------------------------------------------------------------- per frame
  const ICOL = { light: '#e8c070', med: '#8ac070', shell: '#e07050', heavy: '#70a8e0', rocket: '#ff8a40' };
  const sunSnap = (v) => Math.round(v / 2) * 2;
  function render(dt) {
    const st = L.state, t = L.time; syncTrees();
    let foc = L.focus; if (st === 'menu') foc = null; const fx = foc ? foc.x : L.CX, fz = foc ? foc.y : L.CY;
    // water drift
    wtex.offset.x += dt * 0.012; wtex.offset.y += dt * 0.006; cloudM.position.x = (t * 14) % 3000 - 1500;
    // player-built walls
    let n = 0; for (const o of L.obs) if (o.built && !o.dead && n < 500) { setM(builtMesh, n, o.x + o.w / 2, 30, o.y + o.h / 2, o.w, 60, o.h); builtMesh.setColorAt(n, C.setHSL(0.09, 0.45, 0.3 + 0.25 * clamp(o.hp / o.max, 0, 1)).offsetHSL(0, 0, ((o.x + o.y) % 7) * 0.006)); n++; } builtMesh.count = n; flush(builtMesh);
    // roofs: hidden over the building you stand in so you can see inside
    let nr = 0; const inB = b => foc && !foc.falling && foc.x > b.x - 4 && foc.x < b.x + b.w + 4 && foc.y > b.y - 4 && foc.y < b.y + b.h + 4;
    for (const b of roofs) { if (inB(b)) continue; const k = hash(b.x, b.y), rc = ['#8a4a3a', '#6a5a52', '#4a5f78', '#7a6a3a', '#5a6a4a'][Math.floor(k * 5)]; setM(roofMesh, nr, b.x + b.w / 2, 73, b.y + b.h / 2, b.w + 14, 6, b.h + 14); roofMesh.setColorAt(nr++, C.set(rc)); setM(roofMesh, nr, b.x + b.w / 2, 82, b.y + b.h / 2, b.w * 0.62, 12, b.h * 0.62); roofMesh.setColorAt(nr++, C.set(rc).offsetHSL(0, 0, -0.05)); } roofMesh.count = nr; flush(roofMesh);
    // items near the camera
    const cx = foc ? foc.x : 0, cz = foc ? foc.y : 0; let ni = 0, nb = 0;
    if (st !== 'menu') for (const it of L.items) { if (it.dead || Math.abs(it.x - cx) > 1500 || Math.abs(it.y - cz) > 1500 || ni >= 690) continue; const bob = 12 + Math.sin(t * 3 + it.x) * 3;
      if (it.k === 'w') { setM(itemMesh, ni, it.x, bob + 4, it.y, 30, 8, 9, t * 1.5); itemMesh.setColorAt(ni, C.set(L.WEAP[it.w].col)); ni++; setM(beamMesh, nb, it.x, 55, it.y, 8, 110, 8); beamMesh.setColorAt(nb, C.set(L.RAR[it.r].c)); nb++; }
      else if (it.k === 'ammo') { setM(itemMesh, ni, it.x, bob, it.y, 15, 11, 15, t); itemMesh.setColorAt(ni, C.set(ICOL[it.t])); ni++; }
      else if (it.k === 'heal') { const sh = it.t === 'mini' || it.t === 'shield'; setM(itemMesh, ni, it.x, bob + 2, it.y, 14, 14, 14, t * 2); itemMesh.setColorAt(ni, C.set(sh ? '#4aa8ff' : '#f2f2f2')); ni++; setM(beamMesh, nb, it.x, 32, it.y, 4, 64, 4); beamMesh.setColorAt(nb, C.set(sh ? '#4aa8ff' : '#ff6a7a')); nb++; }
      else if (it.k === 'chest') { setM(itemMesh, ni, it.x, 13, it.y, 40, 24, 28, 0); itemMesh.setColorAt(ni, C.set('#c88a1a')); ni++; setM(itemMesh, ni, it.x, 29, it.y, 42, 8, 30, 0); itemMesh.setColorAt(ni, C.set('#ffd23f')); ni++; setM(beamMesh, nb, it.x, 100, it.y, 14, 200, 14); beamMesh.setColorAt(nb, C.set('#ffd23f')); nb++; } }
    itemMesh.count = ni; beamMesh.count = nb; flush(itemMesh); flush(beamMesh);
    // actors
    for (const a of L.actors) { const m = a.m3 || mkMesh(a), hide = L.view.fp && a === L.player && a.alive && st !== 'menu', vis = a.alive && !a.onBus && !hide; m.g.visible = vis; m.sh.visible = a.alive && !a.onBus && a.falling; if (!a.alive || a.onBus) continue;
      a.cro = (a.cro || 0) + ((a.crouch ? 1 : 0) - (a.cro || 0)) * Math.min(1, dt * 12); const alt = a.falling ? (1 - a.fall / L.FALLT) * L.BUSH : 0, spd = Math.hypot(a.vx, a.vy), moving = spd > 20, ph = Math.sin(a.anim * (spd > 250 ? 17 : 12)) * (moving && !a.falling ? 1 : 0);
      m.g.position.set(a.x, alt, a.y); m.g.rotation.y = -a.a; m.g.scale.y = 1 - a.cro * 0.3; m.sh.position.set(a.x, 1, a.y); m.chute.visible = a.falling && a.fall < L.FALLT * 0.88;
      m.legs[0].rotation.z = ph * 0.75; m.legs[1].rotation.z = -ph * 0.75; if (a.falling) { m.legs[0].rotation.x = 0.35; m.legs[1].rotation.x = -0.35; } else { m.legs[0].rotation.x = m.legs[1].rotation.x = 0; }
      const s = a.slots[a.cur], key = s ? s.w : 'pick'; if (m.gunKey !== key) setGun(m, key); const swing = a.swingT > 0 ? Math.sin(a.swingT * 17) : 0, melee = key === 'pick';
      m.gunG.rotation.z = melee ? 0.2 + swing * 1.3 : 0; m.gunG.position.set(9, 35 + (a.falling ? 8 : 0) + Math.abs(ph) * 0.8, 4.5); m.gunG.visible = !a.falling;
      m.arms[0].rotation.z = a.falling ? 2.6 : melee ? 1.1 + swing * 0.8 : 1.35; m.arms[1].rotation.z = a.falling ? 2.6 : melee ? 1.0 + swing * 0.8 : 1.15; m.arms[0].position.z = -9.4; m.arms[1].position.z = 9.4; if (!a.falling && !melee) { m.arms[0].rotation.y = 0.28; m.arms[1].rotation.y = -0.3; } else { m.arms[0].rotation.y = m.arms[1].rotation.y = 0; }
      if (m.flash) { const w = L.WEAP[key]; m.flash.visible = !!(w && !w.melee && a.cd > w.rate - 0.055); } }
    // bullets + particles
    let nbul = 0; for (const b of L.bullets) { if (nbul >= 600) break; setM(bulletMesh, nbul, b.x, 36, b.y, b.splash ? 40 : b.tr ? 90 : 34, b.splash ? 8 : 2.2, b.splash ? 8 : 2.2, -Math.atan2(b.vy, b.vx)); bulletMesh.setColorAt(nbul, C.set(b.splash ? '#ff9a2a' : b.tr ? '#bfe8ff' : '#ffe9a0')); nbul++; } bulletMesh.count = nbul; flush(bulletMesh);
    let np = 0; for (const p of L.parts) { if (np >= 600) break; setM(partMesh, np, p.x, 14 + (0.9 - Math.min(0.9, p.life)) * 50, p.y, p.r * 1.4, p.r * 1.4, p.r * 1.4, p.x); partMesh.setColorAt(np, C.set(p.c)); np++; } partMesh.count = np; flush(partMesh);
    // storm + bus
    const sm = L.storm; storm.visible = next.visible = !!sm && sm.ph >= 0; if (sm && sm.ph >= 0) { storm.scale.set(Math.max(1, sm.r), 1, Math.max(1, sm.r)); storm.position.set(sm.cx, 800, sm.cy); next.visible = sm.ph < L.PHN && !sm.shrinking; next.scale.set(sm.nr, 1, sm.nr); next.position.set(sm.nx, 200, sm.ny); }
    const bs = L.bus; bus.visible = !!bs && bs.t * bs.spd < bs.len + 300; if (bs) { bus.position.set(bs.x, L.BUSH + Math.sin(t * 2) * 6, bs.y); bus.rotation.y = -Math.atan2(bs.dy, bs.dx); }
    camFor(foc, st, t, dt); skyM.position.copy(camera.position);
    sun.target.position.set(sunSnap(fx), 0, sunSnap(fz)); sun.position.set(sunSnap(fx) + SUNDIR.x * 1600, SUNDIR.y * 1600, sunSnap(fz) + SUNDIR.z * 1600); sun.target.updateMatrixWorld();
    renderer.render(scene, camera);
  }
  const _v = new THREE.Vector3();
  function project(x, y, h) { _v.set(x, h, y).project(camera); if (_v.z > 1 || _v.z < -1) return null; return { x: (_v.x * 0.5 + 0.5) * W, y: (-_v.y * 0.5 + 0.5) * H, d: _v.z }; }
  window.R3 = { render, reset, project, camera }; reset();
})();
