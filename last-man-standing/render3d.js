/* render3d.js - the Three.js view for LAST MAN STANDING. It only reads the simulation state exposed as window.LMS. */
(() => {
  'use strict';
  const L = window.LMS, W = 960, H = 640, TAU = Math.PI * 2, gl = document.getElementById('gl');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: true }); } catch (e) { window.R3 = null; return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.setSize(W, H, false);
  const scene = new THREE.Scene(), SKY = 0x8ec8f0; scene.background = new THREE.Color(SKY); scene.fog = new THREE.Fog(SKY, 1600, 5600);
  const camera = new THREE.PerspectiveCamera(68, W / H, 2, 12000);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x6a7a55, 0.95)); const sun = new THREE.DirectionalLight(0xfff0d0, 0.85); sun.position.set(600, 1200, 400); scene.add(sun);
  const MAP = L.MAP, M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
  const setM = (mesh, i, x, y, z, sx, sy, sz, ry) => { Q.setFromAxisAngle(UP, ry || 0); M4.compose(V.set(x, y, z), Q, S.set(sx, sy, sz)); mesh.setMatrixAt(i, M4); };
  const inst = (geo, mat, cap, col) => { const m = new THREE.InstancedMesh(geo, mat, cap); m.frustumCulled = false; m.count = 0; if (col) m.setColorAt(0, C.set('#fff')); scene.add(m); return m; };
  // water + ground (texture from the same colour function as the minimap)
  const water = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x1f5f9a })); water.position.set(MAP / 2, -3, MAP / 2); scene.add(water);
  const tc = document.createElement('canvas'); tc.width = tc.height = 2048; const tx = tc.getContext('2d'); const TS = 40, TP = 2048 / MAP * TS; for (let j = 0; j < MAP / TS; j++) for (let i = 0; i < MAP / TS; i++) { tx.fillStyle = L.groundCol(i * TS + 20, j * TS + 20); tx.fillRect(i * TP, j * TP, TP + 1, TP + 1); }
  const tex = new THREE.CanvasTexture(tc); tex.magFilter = THREE.LinearFilter; tex.anisotropy = 4; const ground = new THREE.Mesh(new THREE.PlaneGeometry(MAP, MAP).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: tex })); ground.position.set(MAP / 2, 0, MAP / 2); scene.add(ground);
  // static instanced scenery
  const wallMesh = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), 3000, 1), builtMesh = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xc89a5a }), 500, 1), floorMesh = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), 400, 1);
  const trunkMesh = inst(new THREE.CylinderGeometry(0.2, 0.28, 1, 6), new THREE.MeshLambertMaterial(), 6000, 1), leafA = inst(new THREE.ConeGeometry(1, 1, 7), new THREE.MeshLambertMaterial(), 6000, 1), leafB = inst(new THREE.ConeGeometry(1, 1, 7), new THREE.MeshLambertMaterial(), 6000, 1);
  const rockMesh = inst(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0x8e9196, flatShading: true }), 900);
  const lakeGeo = new THREE.CylinderGeometry(1, 1, 1, 40), lakeMat = new THREE.MeshLambertMaterial({ color: 0x2a7ac0 }); let lakeMeshes = [];
  const itemMesh = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), 700, 1), beamMesh = inst(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }), 700, 1);
  const bulletMesh = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 600, 1), partMesh = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 600, 1);
  const stormMat = new THREE.MeshBasicMaterial({ color: 0x8a3aff, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false, fog: false }), storm = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 2400, 96, 1, true), stormMat); scene.add(storm);
  const next = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 400, 96, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, fog: false })); scene.add(next);
  // the battle bus
  const bus = new THREE.Group(); { const b = new THREE.Mesh(new THREE.BoxGeometry(170, 50, 76), new THREE.MeshLambertMaterial({ color: 0x3f7fe0 })); bus.add(b); const w = new THREE.Mesh(new THREE.BoxGeometry(100, 20, 78), new THREE.MeshLambertMaterial({ color: 0xe8f2ff })); w.position.set(-10, 10, 0); bus.add(w); const ball = new THREE.Mesh(new THREE.SphereGeometry(34, 12, 8), new THREE.MeshLambertMaterial({ color: 0xff6a3a })); ball.position.set(-4, 80, 0); ball.scale.set(2.2, 1, 1.2); bus.add(ball); const t = new THREE.Mesh(new THREE.BoxGeometry(14, 40, 80), new THREE.MeshLambertMaterial({ color: 0xffd23f })); t.position.set(-90, 8, 0); bus.add(t); } bus.scale.setScalar(1.7); scene.add(bus);
  // actors
  const shadowGeo = new THREE.CircleGeometry(13, 14).rotateX(-Math.PI / 2), shadowMat = new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.28, depthWrite: false });
  const bodyGeo = new THREE.CylinderGeometry(8, 9.5, 22, 10), headGeo = new THREE.SphereGeometry(7.5, 10, 8), gunGeo = new THREE.BoxGeometry(1, 1, 1), chuteGeo = new THREE.SphereGeometry(34, 14, 7, 0, TAU, 0, Math.PI / 2), legGeo = new THREE.BoxGeometry(5, 14, 6);
  const GUNCOL = { pick: 0x9a9a9a, pistol: 0x555555, smg: 0x777744, ar: 0x445544, shotgun: 0x774433, sniper: 0x334466, rocket: 0x884422 };
  function mkMesh(a) {
    const g = new THREE.Group(), skin = new THREE.MeshLambertMaterial({ color: a.skin }); const body = new THREE.Mesh(bodyGeo, skin); body.position.y = 25; g.add(body);
    const head = new THREE.Mesh(headGeo, new THREE.MeshLambertMaterial({ color: 0xf3d2b0 })); head.position.y = 44; g.add(head); const hat = new THREE.Mesh(new THREE.SphereGeometry(8, 10, 6, 0, TAU, 0, Math.PI / 2), skin); hat.position.y = 45; g.add(hat);
    const legL = new THREE.Mesh(legGeo, new THREE.MeshLambertMaterial({ color: 0x2a3040 })), legR = legL.clone(); legL.position.set(0, 7, -4); legR.position.set(0, 7, 4); g.add(legL, legR);
    const gun = new THREE.Mesh(gunGeo, new THREE.MeshLambertMaterial({ color: 0x444444 })); gun.position.set(14, 28, 6); gun.scale.set(24, 5, 5); g.add(gun);
    const chute = new THREE.Mesh(chuteGeo, new THREE.MeshLambertMaterial({ color: 0xf2f5fb, side: THREE.DoubleSide })); chute.position.y = 80; g.add(chute); const sh = new THREE.Mesh(shadowGeo, shadowMat); scene.add(sh);
    scene.add(g); allM.push(g, sh); a.m3 = { g, gun, chute, legL, legR, sh, body, head, hat }; return a.m3;
  }
  const allM = [];
  // ------------------------------------------------------------------ static scenery from the sim's world
  const dyn = { deadHash: -1 };
  function reset() {
    let n = 0; for (const o of L.obs) if (o.k === 'r' && !o.built) { setM(wallMesh, n, o.x + o.w / 2, 34, o.y + o.h / 2, o.w, 68, o.h); wallMesh.setColorAt(n, C.set(((o.x * 7 + o.y * 3) | 0) % 3 ? '#6b5a52' : '#5e4f48')); n++; } wallMesh.count = n; wallMesh.instanceMatrix.needsUpdate = true; if (wallMesh.instanceColor) wallMesh.instanceColor.needsUpdate = true;
    n = 0; for (const b of L.buildings) { setM(floorMesh, n, b.x + b.w / 2, 1.5, b.y + b.h / 2, b.w, 3, b.h); floorMesh.setColorAt(n, C.set(b.col)); n++; } floorMesh.count = n; floorMesh.instanceMatrix.needsUpdate = true; if (floorMesh.instanceColor) floorMesh.instanceColor.needsUpdate = true;
    n = 0; for (const o of L.rocks) { setM(rockMesh, n, o.x, o.r * 0.35, o.y, o.r, o.r * 0.8, o.r, o.x); n++; } rockMesh.count = n; rockMesh.instanceMatrix.needsUpdate = true;
    for (const m of lakeMeshes) scene.remove(m); lakeMeshes = L.lakes.map(l => { const m = new THREE.Mesh(lakeGeo, lakeMat); m.scale.set(l.r, 2, l.r); m.position.set(l.x, 1, l.y); scene.add(m); return m; });
    dyn.deadHash = -1; for (const o of allM) scene.remove(o); allM.length = 0; for (const a of L.actors) a.m3 = null;
  }
  const TCOL = [['#6a4a2a', '#2f7a3a', '#3f9a4a'], ['#6a4a2a', '#d4e4ee', '#f4f8fb'], ['#3f8f4a', '#000', '#000'], ['#4a3a2a', '#35553a', '#46684a']], PCOL = ['#6a4a2a', '#58a64a', '#74c05c'];
  function syncTrees() {
    let h = 0; for (const t of L.trees) h += t.dead ? 1 : 0; if (h === dyn.deadHash) return; dyn.deadHash = h; let n = 0;
    for (const t of L.trees) { if (t.dead) continue; const r = t.r, c = t.pl ? PCOL : TCOL[t.ty];
      if (t.ty === 2) { setM(trunkMesh, n, t.x, 24, t.y, r * 1.5, 48, r * 1.5); setM(leafA, n, t.x, 0, t.y, 0, 0, 0); setM(leafB, n, t.x, 0, t.y, 0, 0, 0); }
      else { setM(trunkMesh, n, t.x, 15, t.y, r * 0.9, 30, r * 0.9); setM(leafA, n, t.x, 44, t.y, r * 1.9, 48, r * 1.9); setM(leafB, n, t.x, 66, t.y, r * 1.35, 40, r * 1.35); }
      trunkMesh.setColorAt(n, C.set(c[0])); leafA.setColorAt(n, C.set(c[1])); leafB.setColorAt(n, C.set(c[2])); n++; }
    trunkMesh.count = leafA.count = leafB.count = n; for (const m of [trunkMesh, leafA, leafB]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
  // ------------------------------------------------------------------ per frame
  const ICOL = { ammo: { light: '#e8c070', med: '#8ac070', shell: '#e07050', heavy: '#70a8e0', rocket: '#ff8a40' } };
  function camFor(f, st, t) {
    const v = L.view, shake = L.shake, rx = shake ? (Math.random() - 0.5) * shake * 1.5 : 0, ry = shake ? (Math.random() - 0.5) * shake * 1.5 : 0;
    if (st === 'menu') { const a = t * 0.05; camera.position.set(L.CX + Math.cos(a) * 4300, 1500 + Math.sin(t * 0.3) * 250, L.CY + Math.sin(a) * 4300); camera.lookAt(L.CX, 0, L.CY); return; }
    if (!f) return;
    const yaw = f === L.player && L.player.alive ? v.yaw : (f.a || v.yaw), dx = Math.cos(yaw), dz = Math.sin(yaw), alt = f.falling ? (1 - f.fall / L.FALLT) * L.BUSH : 0, cro = f.cro || 0;
    if (f.isBus) { const p = Math.max(0.15, v.pitch + 0.3); camera.position.set(f.x - dx * 800 * Math.cos(p) + rx, L.BUSH + 300 + Math.sin(p) * 420, f.y - dz * 800 * Math.cos(p)); camera.lookAt(f.x + dx * 150, L.BUSH - 200, f.y + dz * 150); return; }
    if (v.fp && f === L.player && f.alive) { const eh = alt + 42 - cro * 16; camera.position.set(f.x + dx * 6 + rx, eh + ry, f.y + dz * 6); const pit = -v.pitch + 0.45; camera.lookAt(f.x + dx * 200 * Math.cos(pit), eh + Math.sin(pit) * 200, f.y + dz * 200 * Math.cos(pit)); return; }
    const p = clamp(v.pitch, 0.08, 1.25), D = f.falling ? 230 : 175, side = 26;
    camera.position.set(f.x - dx * D * Math.cos(p) - dz * side + rx, alt + 28 - cro * 10 + Math.sin(p) * D + 14 + ry, f.y - dz * D * Math.cos(p) + dx * side);
    camera.lookAt(f.x + dx * 230 - dz * side * 0.6, alt + 26 - cro * 8 - (f.falling ? 120 : 0), f.y + dz * 230 + dx * side * 0.6);
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function render(dt) {
    const st = L.state, t = L.time; syncTrees();
    let foc = L.focus; if (st === 'menu') foc = null;
    // dynamic: built walls
    let n = 0; for (const o of L.obs) if (o.built && !o.dead && n < 500) { setM(builtMesh, n, o.x + o.w / 2, 30, o.y + o.h / 2, o.w, 60, o.h); builtMesh.setColorAt(n, C.setHSL(0.09, 0.45, 0.35 + 0.25 * clamp(o.hp / o.max, 0, 1))); n++; } builtMesh.count = n; builtMesh.instanceMatrix.needsUpdate = true; if (builtMesh.instanceColor) builtMesh.instanceColor.needsUpdate = true;
    // items near the camera
    const cx = st === 'menu' ? 0 : camera.position.x, cz = st === 'menu' ? 0 : camera.position.z; let ni = 0, nb = 0;
    if (st !== 'menu') for (const it of L.items) { if (it.dead || Math.abs(it.x - cx) > 1400 || Math.abs(it.y - cz) > 1400 || ni >= 690) continue; const bob = 10 + Math.sin(t * 3 + it.x) * 3;
      if (it.k === 'w') { setM(itemMesh, ni, it.x, bob + 4, it.y, 28, 8, 9, t * 1.5); itemMesh.setColorAt(ni, C.set(L.WEAP[it.w].col)); ni++; setM(beamMesh, nb, it.x, 50, it.y, 7, 100, 7); beamMesh.setColorAt(nb, C.set(L.RAR[it.r].c)); nb++; }
      else if (it.k === 'ammo') { setM(itemMesh, ni, it.x, bob, it.y, 14, 10, 14, t); itemMesh.setColorAt(ni, C.set(ICOL.ammo[it.t])); ni++; }
      else if (it.k === 'heal') { const sh = it.t === 'mini' || it.t === 'shield'; setM(itemMesh, ni, it.x, bob + 2, it.y, 13, 13, 13, t * 2); itemMesh.setColorAt(ni, C.set(sh ? '#4aa8ff' : '#f2f2f2')); ni++; setM(beamMesh, nb, it.x, 30, it.y, 4, 60, 4); beamMesh.setColorAt(nb, C.set(sh ? '#4aa8ff' : '#ff6a7a')); nb++; }
      else if (it.k === 'chest') { setM(itemMesh, ni, it.x, 13, it.y, 38, 24, 26, 0); itemMesh.setColorAt(ni, C.set('#d89a22')); ni++; setM(beamMesh, nb, it.x, 90, it.y, 14, 180, 14); beamMesh.setColorAt(nb, C.set('#ffd23f')); nb++; } }
    itemMesh.count = ni; beamMesh.count = nb; itemMesh.instanceMatrix.needsUpdate = beamMesh.instanceMatrix.needsUpdate = true; if (itemMesh.instanceColor) itemMesh.instanceColor.needsUpdate = true; if (beamMesh.instanceColor) beamMesh.instanceColor.needsUpdate = true;
    // actors
    for (const a of L.actors) { const m = a.m3 || mkMesh(a), vis = a.alive && !a.onBus && !(L.view.fp && a === L.player && a.alive && st !== 'menu'); m.g.visible = vis; m.sh.visible = a.alive && !a.onBus; if (!a.alive || a.onBus) continue;
      a.cro = (a.cro || 0) + ((a.crouch ? 1 : 0) - (a.cro || 0)) * Math.min(1, dt * 12); m.g.scale.y = 1 - a.cro * 0.3; const alt = a.falling ? (1 - a.fall / L.FALLT) * L.BUSH : 0, moving = Math.hypot(a.vx, a.vy) > 20, bob = moving && !a.falling ? Math.sin(a.anim * 14) : 0; m.g.position.set(a.x, alt + Math.abs(bob) * 2, a.y); m.g.rotation.y = -a.a; m.sh.position.set(a.x, 1, a.y); m.chute.visible = a.falling && a.fall < L.FALLT * 0.85; m.legL.rotation.z = bob * 0.7; m.legR.rotation.z = -bob * 0.7;
      const s = a.slots[a.cur], w = s ? L.WEAP[s.w] : null; m.gun.material.color.setHex(w ? GUNCOL[s.w] : 0x555555); const melee = !w || w.melee; m.gun.scale.set(melee ? 30 : w.rng > 600 ? 34 : 24, melee ? 3 : 5, melee ? 3 : 5); m.gun.rotation.z = a.swingT > 0 ? Math.sin(a.swingT * 17) * 1.2 : 0; m.gun.visible = !a.falling; }
    // bullets + particles
    let nbul = 0; for (const b of L.bullets) { if (nbul >= 600) break; setM(bulletMesh, nbul, b.x, 26, b.y, b.splash ? 36 : b.tr ? 70 : 26, b.splash ? 7 : 2.5, b.splash ? 7 : 2.5, -Math.atan2(b.vy, b.vx)); bulletMesh.setColorAt(nbul, C.set(b.splash ? '#ff9a2a' : b.tr ? '#bfe8ff' : '#ffe9a0')); nbul++; } bulletMesh.count = nbul; bulletMesh.instanceMatrix.needsUpdate = true; if (bulletMesh.instanceColor) bulletMesh.instanceColor.needsUpdate = true;
    let np = 0; for (const p of L.parts) { if (np >= 600) break; setM(partMesh, np, p.x, 14 + (0.9 - Math.min(0.9, p.life)) * 40, p.y, p.r * 1.4, p.r * 1.4, p.r * 1.4, p.x); partMesh.setColorAt(np, C.set(p.c)); np++; } partMesh.count = np; partMesh.instanceMatrix.needsUpdate = true; if (partMesh.instanceColor) partMesh.instanceColor.needsUpdate = true;
    // storm + bus
    const sm = L.storm; storm.visible = next.visible = !!sm && sm.ph >= 0; if (sm && sm.ph >= 0) { storm.scale.set(Math.max(1, sm.r), 1, Math.max(1, sm.r)); storm.position.set(sm.cx, 600, sm.cy); next.visible = sm.ph >= 0 && sm.ph < L.PHN && !sm.shrinking; next.scale.set(sm.nr, 1, sm.nr); next.position.set(sm.nx, 200, sm.ny); }
    const bs = L.bus; bus.visible = !!bs && bs.t * bs.spd < bs.len + 300; if (bs) { bus.position.set(bs.x, L.BUSH + Math.sin(t * 2) * 6, bs.y); bus.rotation.y = -Math.atan2(bs.dy, bs.dx); }
    camFor(foc, st, t); renderer.render(scene, camera);
  }
  const _v = new THREE.Vector3();
  function project(x, y, h) { _v.set(x, h, y).project(camera); if (_v.z > 1 || _v.z < -1) return null; return { x: (_v.x * 0.5 + 0.5) * W, y: (-_v.y * 0.5 + 0.5) * H, d: _v.z }; }
  window.R3 = { render, reset, project, camera }; reset();
})();
