// Tabellone 3D di Pictionary (Three.js). Espone window.Board3D.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const INK = 0x1f1a2e, COLS = 6, SP = 1.25, RZ = 1.4;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

let renderer, scene, camera, canvas, raf = 0, ro;
let world, tiles = [], pawns = [], ring, trophy, badges = [];
let colors = [], built = null, cur = 0, posArr = [], center = new THREE.Vector3(), overview = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
let follow = null; // Object3D seguito durante il movimento
const tweens = [];
const clock = new THREE.Clock();

// ---------- texture da canvas ----------
const tcache = new Map();
function canvasTex(key, draw, size = 256) {
  if (tcache.has(key)) return tcache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  tcache.set(key, t); return t;
}
const emojiTex = (e) => canvasTex('e' + e, (g, s) => { g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${s * .62}px ${EMOJI_FONT}`; g.fillText(e, s / 2, s / 2 + s * .05); });
const badgeTex = (e, bg, ring) => canvasTex('b' + e + bg + ring, (g, s) => {
  g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 14, 0, 7); g.fillStyle = bg; g.fill(); g.lineWidth = 14; g.strokeStyle = ring || '#1f1a2e'; g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${s * .5}px ${EMOJI_FONT}`; g.fillText(e, s / 2, s / 2 + s * .04);
});
const textTex = (txt) => canvasTex('t' + txt, (g, s) => { g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#1f1a2e'; g.font = `700 ${s * .34}px Fredoka, Nunito, sans-serif`; g.fillText(txt, s / 2, s / 2 + s * .03); });
const checkerTex = () => canvasTex('chk', (g, s) => { const n = 6, q = s / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.fillStyle = (x + y) % 2 ? '#fff' : '#1f1a2e'; g.fillRect(x * q, y * q, q, q); } });

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .6, metalness: 0, ...o });

function tileXZ(i, rows) {
  const r = Math.floor(i / COLS), c = r % 2 ? COLS - 1 - i % COLS : i % COLS;
  return new THREE.Vector3((c - (COLS - 1) / 2) * SP, 0, (r - (rows - 1) / 2) * RZ);
}

// ---------- costruzione scena ----------
function init() {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  canvas = renderer.domElement; canvas.style.display = 'block';
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(38, 1, .1, 100);
  scene.add(new THREE.HemisphereLight(0xfff6e5, 0x7a6a8a, 1.4));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-5, 12, 6); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0005;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 30 });
  scene.add(sun);
  ro = new ResizeObserver(resize);
}

function build(G, P, BT, COL) {
  if (world) { scene.remove(world); world.traverse(o => { o.geometry?.dispose(); }); }
  world = new THREE.Group(); scene.add(world);
  tiles = []; pawns = []; badges = [];
  const n = G.board.length, rows = Math.ceil(n / COLS);
  const bw = COLS * SP + .7, bd = rows * RZ + .7;

  // terreno con ombra
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: .18 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -.62; ground.receiveShadow = true; world.add(ground);
  // base del tabellone: bordo scuro + prato
  const edge = new THREE.Mesh(new RoundedBoxGeometry(bw + .22, .5, bd + .22, 4, .3), mat(INK));
  edge.position.y = -.38; edge.castShadow = true; world.add(edge);
  const base = new THREE.Mesh(new RoundedBoxGeometry(bw, .5, bd, 4, .26), mat(0x7dcf6f, { roughness: .85 }));
  base.position.y = -.3; base.receiveShadow = true; world.add(base);

  // strada tra le caselle
  const roadM = mat(0xf6e2b8, { roughness: .9 }), arrowM = mat(0xb8925a);
  for (let i = 0; i < n - 1; i++) {
    const a = tileXZ(i, rows), b = tileXZ(i + 1, rows), len = a.distanceTo(b);
    const g = new THREE.Group(); g.position.copy(a).lerp(b, .5); g.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
    const road = new THREE.Mesh(new RoundedBoxGeometry(.5, .1, len, 2, .04), roadM); road.position.y = -.02; road.receiveShadow = true; g.add(road);
    const ar = new THREE.Mesh(new THREE.ConeGeometry(.1, .2, 3), arrowM); ar.rotation.x = Math.PI / 2; ar.position.y = .06; g.add(ar);
    world.add(g);
  }

  // caselle
  const tileGeo = new RoundedBoxGeometry(.98, .3, .98, 4, .12), outGeo = new RoundedBoxGeometry(1.06, .26, 1.06, 4, .14), decalGeo = new THREE.PlaneGeometry(.72, .72);
  const outM = mat(INK);
  G.board.forEach((s, i) => {
    const p = tileXZ(i, rows), st = i === 0, fin = i === n - 1;
    const g = new THREE.Group(); g.position.copy(p);
    const out = new THREE.Mesh(outGeo, outM); out.position.y = .02; g.add(out);
    const top = new THREE.Mesh(tileGeo, mat(st ? 0xffffff : fin ? 0xffffff : BT[s.t].c, fin ? { map: checkerTex() } : {}));
    top.position.y = .1; top.castShadow = true; top.receiveShadow = true; g.add(top);
    const tex = st ? textTex('VIA') : fin ? null : emojiTex(BT[s.t].e);
    if (tex) { const d = new THREE.Mesh(decalGeo, new THREE.MeshBasicMaterial({ map: tex, transparent: true })); d.rotation.x = -Math.PI / 2; d.position.y = .256; g.add(d); }
    if (s.ap) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTex('⚡', '#ffca3a'), depthWrite: false })); sp.scale.set(.42, .42, 1); sp.position.set(.36, .62, -.36); g.add(sp); badges.push(sp); }
    if (fin) { trophy = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTex('🏆', '#fff'), depthWrite: false })); trophy.scale.set(.7, .7, 1); trophy.position.y = .95; g.add(trophy); }
    world.add(g); tiles.push(g);
  });

  // decorazioni: alberelli e cespugli fuori dal tabellone
  const trunkM = mat(0x8a5a3b), leafM = mat(0x3f9a56, { flatShading: true }), leaf2 = mat(0x56b870, { flatShading: true });
  const spots = [[-bw / 2 - .7, -bd / 2 + .6], [bw / 2 + .7, -bd / 2 + 1.6], [-bw / 2 - .75, bd / 2 - 1.2], [bw / 2 + .65, bd / 2 - .4], [bw / 2 + .8, 0], [-bw / 2 - .8, .4]];
  spots.forEach(([x, z], k) => {
    const t = new THREE.Group(); t.position.set(x, -.62, z);
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, .45, 6), trunkM); tr.position.y = .22; tr.castShadow = true; t.add(tr);
    const l1 = new THREE.Mesh(new THREE.ConeGeometry(.42, .75, 7), k % 2 ? leafM : leaf2); l1.position.y = .75; l1.castShadow = true; t.add(l1);
    const l2 = new THREE.Mesh(new THREE.ConeGeometry(.32, .55, 7), k % 2 ? leaf2 : leafM); l2.position.y = 1.08; l2.castShadow = true; t.add(l2);
    t.scale.setScalar(.8 + (k % 3) * .15); world.add(t);
  });

  // anello del turno
  ring = new THREE.Mesh(new THREE.TorusGeometry(.6, .06, 10, 48), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  ring.rotation.x = -Math.PI / 2; world.add(ring);

  // personaggi: pedina con corpo, base e testa-emoji
  P.teams.forEach((t, k) => {
    const c = new THREE.Color(COL[k % COL.length]);
    const ch = new THREE.Group();
    const inner = new THREE.Group(); ch.add(inner);
    const baseD = new THREE.Mesh(new THREE.CylinderGeometry(.24, .27, .08, 24), mat(INK)); baseD.position.y = .04; baseD.castShadow = true; inner.add(baseD);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(.16, .2, 6, 16), mat(c, { roughness: .45 })); body.position.y = .3; body.castShadow = true; inner.add(body);
    const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTex(P.pawns[k], '#ffffff', COL[k % COL.length]), depthWrite: false }));
    head.scale.set(.6, .6, 1); head.position.y = .78; inner.add(head);
    ch.scale.setScalar(1.3);
    ch.userData = { inner, head, seed: k * 1.7 };
    world.add(ch); pawns.push(ch);
  });

  // inquadratura d'insieme
  center.set(0, 0, 0);
  built = { G, n, rows, bw, bd };
  resize();
}

function slotOffset(k, pos) {
  const same = []; pos.forEach((p, j) => { if (p === pos[k]) same.push(j); });
  const m = same.length, idx = same.indexOf(k);
  if (m < 2) return new THREE.Vector3();
  const a = (idx / m) * Math.PI * 2 + Math.PI / 4, r = m > 2 ? .3 : .24;
  return new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
}
function tileTop(i) { return tiles[i].position.clone().setY(.26); }

function computeOverview() {
  if (!built) return;
  const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300, aspect = w / h;
  camera.aspect = aspect; camera.updateProjectionMatrix();
  const vfov = THREE.MathUtils.degToRad(camera.fov), hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
  const elev = THREE.MathUtils.degToRad(58);
  const needW = (built.bw + 2.4) / 2 / Math.tan(hfov / 2);
  const needD = (built.bd * Math.sin(elev) + 1.2) / 2 / Math.tan(vfov / 2);
  const dist = Math.max(needW, needD) * 1.02;
  overview.look.set(0, -.2, .35);
  overview.pos.set(0, Math.sin(elev) * dist, Math.cos(elev) * dist).add(overview.look);
}

function resize() {
  if (!canvas || !canvas.parentElement) return;
  const w = canvas.parentElement.clientWidth, h = canvas.parentElement.clientHeight;
  renderer.setSize(w, h, false); canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  computeOverview();
  if (!follow) { camPos.copy(overview.pos); camLook.copy(overview.look); }
}

// ---------- animazione ----------
function loop() {
  if (!canvas.isConnected) { raf = 0; return; }
  raf = requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
  for (let i = tweens.length - 1; i >= 0; i--) { const tw = tweens[i]; tw.t += dt / tw.d; const k = Math.min(1, tw.t); tw.f(k); if (k >= 1) { tweens.splice(i, 1); tw.done(); } }
  // pedina di turno saltella sul posto
  pawns.forEach((p, k) => {
    const { inner, seed } = p.userData;
    if (p.userData.moving) return;
    const idle = k === cur && !reduced;
    inner.position.y = idle ? Math.abs(Math.sin(t * 3.2)) * .14 : 0;
    inner.rotation.y = idle ? Math.sin(t * 1.6 + seed) * .25 : 0;
    inner.scale.set(1, 1, 1);
  });
  if (ring) { const s = 1 + Math.sin(t * 4) * (reduced ? 0 : .08); ring.scale.set(s, s, s); ring.material.opacity = 1; }
  if (trophy) trophy.position.y = .95 + Math.sin(t * 2) * .08;
  badges.forEach((b, i) => b.position.y = .62 + Math.sin(t * 3 + i) * .05);
  // camera morbida
  let gPos = overview.pos, gLook = overview.look;
  if (follow && !reduced) { gLook = follow.position.clone().setY(.1); gPos = gLook.clone().add(new THREE.Vector3(0, 4.6, 4.4)); }
  const a = 1 - Math.pow(.004, dt);
  camPos.lerp(gPos, a); camLook.lerp(gLook, a);
  camera.position.copy(camPos); camera.lookAt(camLook);
  renderer.render(scene, camera);
}
const tween = (d, f) => new Promise(done => {
  const tw = { t: 0, d, f, done: () => { if (!tw.fin) { tw.fin = true; done(); } } };
  tweens.push(tw);
  // sicurezza: se l'animazione viene sospesa (schermo spento, scheda in background) chiude comunque
  setTimeout(() => { if (!tw.fin) { const i = tweens.indexOf(tw); if (i >= 0) tweens.splice(i, 1); f(1); tw.done(); if (canvas && canvas.isConnected) renderer.render(scene, camera); } }, d * 1000 + 250);
});
const ease = k => k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;

// ---------- API ----------
function mount(el, G, P, BT, COL) {
  if (!renderer) init();
  colors = COL;
  if (!built || built.G !== G) build(G, P, BT, COL);
  el.appendChild(canvas);
  ro.disconnect(); ro.observe(el);
  resize();
  sync(G.pos, G.cur, COL);
  camPos.copy(overview.pos); camLook.copy(overview.look); follow = null;
  if (!raf) { clock.getDelta(); loop(); }
}
function sync(pos, c, COL) {
  posArr = pos.slice(); cur = c;
  pawns.forEach((p, k) => { if (!p.userData.moving) p.position.copy(tileTop(pos[k])).add(slotOffset(k, pos)); });
  ring.position.copy(tileTop(pos[c])).setY(.27);
  ring.material.color.set(COL[c % COL.length]);
}
async function move(k, steps, onStep) {
  const p = pawns[k], last = built.n - 1, { inner } = p.userData;
  p.userData.moving = true; follow = p;
  const hop = reduced ? .18 : .32;
  for (let s = 0; s < steps && posArr[k] < last; s++) {
    const from = p.position.clone(); posArr[k]++;
    const to = tileTop(posArr[k]);
    inner.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
    onStep && onStep(s);
    await tween(hop, k2 => {
      const e = ease(k2);
      p.position.lerpVectors(from, to, e);
      inner.position.y = Math.sin(Math.PI * k2) * (reduced ? .15 : .55);
      const sq = k2 < .15 ? 1 - k2 * 1.2 : k2 > .85 ? 1 - (1 - k2) * 1.2 : 1.08;
      inner.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
      ring.position.lerp(to.clone().setY(.27), .2);
    });
    inner.scale.set(1.15, .8, 1.15); await tween(.08, k2 => inner.scale.set(1.15 - .15 * k2, .8 + .2 * k2, 1.15 - .15 * k2));
  }
  p.userData.moving = false;
  sync(posArr, k, colors);
  await new Promise(r => setTimeout(r, 450));
  follow = null;
}

window.Board3D = { ok: true, mount, sync, move };
window.dispatchEvent(new Event('board3d-ready'));
