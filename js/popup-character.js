/* =========================================================
   Silentema dentro del pop-up de proyectos (escena guionada)

   En la lámina marcada con  personaje: true  (js/projects.js):
     1. Entra caminando desde afuera de la pantalla. Sólo se ve dentro
        de la franja de la lámina: las dos líneas de arriba y abajo la
        recortan, como si fueran una ventana.
     2. Va a cada imagen de la lámina, en orden: la agarra con la mano
        derecha (SilentemaGrabMirror.fbx), se la queda viendo unos
        segundos (SilentemaMirandoImagen.fbx) y la devuelve a su lugar.
     3. Al terminar se sale por el lado contrario al que entró.
     4. Si le das clic, se muere (SilemtemaMuertev2.fbx): la foto que
        tenga se le cae al piso y a los pocos segundos regresa sola a
        su lugar. Ella se queda ahí tirada.
   En celular (760 px o menos) la lámina es una sola columna: sólo va por
   la imagen 1. Camina por el fondo de la lámina, como en computadora, y es
   tan alta como haga falta para alcanzar la imagen 1 desde ahí.
   Usa el mismo modelo que el inicio (js/hero3d.js): no se descarga dos veces.
   ========================================================= */
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const CHARACTER_INDEX = 0;   // modelo 01 (Silentema) de js/characters.js
const ANIMATIONS = {
  grab: 'assets/models/Silentema/SilentemaGrabMirror.fbx',   // agarrar (con la mano derecha)
  look: 'assets/models/Silentema/SilentemaMirandoImagen.fbx', // quedársela viendo
  die:  'assets/models/Silentema/SilemtemaMuertev2.fbx'       // al darle clic (cae hacia adelante)
};
const SIZE = 1.12;            // tamaño: 1 = justo para alcanzar la imagen 1 desde el piso
const LOOK_SECONDS = 2.5;     // cuánto se queda viendo cada foto
const PHOTO_BACK_AFTER = 3;   // segundos que la foto se queda en el piso antes de regresar
const WALK_SPEED = 0.55;      // alturas por segundo (igual que en el inicio)
const HAND_AWAY = 0.12;       // al ver la foto: cuánto más lejos de su cara estira la mano (en alturas de ella; 0 = como viene la animación)
const LOOK_YAW = 2.5;         // al verla queda de 3/4 de espaldas: vemos la foto por encima de su hombro
const ELEVATION = THREE.MathUtils.degToRad(8);   // la vemos casi de frente

const pj = document.getElementById('project');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// en celular (igual que en css/styles.css) la lámina es una sola columna: sólo va por la imagen 1
const phoneMQ = window.matchMedia('(max-width: 760px)');
let phone = false;

/* ---------- lienzo: ocupa sólo la franja de la lámina ---------- */
const canvas = document.createElement('canvas');
canvas.className = 'pc-stage';
canvas.setAttribute('aria-hidden', 'true');
canvas.hidden = true;
pj.appendChild(canvas);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 8000);  // 1 unidad = 1 píxel
camera.position.set(0, Math.sin(ELEVATION) * 3000, Math.cos(ELEVATION) * 3000);
camera.lookAt(0, 0, 0);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8890b0, 2.4));
const sun = new THREE.DirectionalLight(0xffffff, 2.4);
sun.position.set(400, 900, 700);
scene.add(sun);

const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let W = 1, B = 1;      // ancho de la ventana y alto de la franja (px)
let canvasTop = 0;     // dónde empieza el lienzo en la pantalla

const rig = new THREE.Group();
scene.add(rig);
const shadow = new THREE.Mesh(
  new THREE.CircleGeometry(1, 40),
  new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.14, depthWrite: false })
);
shadow.rotation.x = -Math.PI / 2;
shadow.position.y = 0.5;
rig.add(shadow);

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const UP = new THREE.Vector3(0, 1, 0);

/* ---------- pantalla (px dentro de la franja) ↔ mundo ---------- */
function toNdc(x, y) { return ndc.set((x / W) * 2 - 1, -(y / B) * 2 + 1); }
function screenToFloor(x, y, out = new THREE.Vector3()) {
  raycaster.setFromCamera(toNdc(x, y), camera);
  raycaster.ray.intersectPlane(floor, out);
  return out;
}
const _n = new THREE.Vector3(), _plane = new THREE.Plane();
function screenAtDepth(x, y, depthPoint, out = new THREE.Vector3()) {
  camera.getWorldDirection(_n);
  raycaster.setFromCamera(toNdc(x, y), camera);
  raycaster.ray.intersectPlane(_plane.setFromNormalAndCoplanarPoint(_n.negate(), depthPoint), out);
  return out;
}
const _p = new THREE.Vector3();
function toScreen(v, out = new THREE.Vector2()) {
  _p.copy(v).project(camera);
  return out.set((_p.x + 1) / 2 * W, (1 - _p.y) / 2 * B);
}

/* ---------- personaje ---------- */
let body = null, inner = null, mixer = null;
const actions = {};
let current = null;
let bones = null;
let allBones = [];
let contactTime = 2.0;   // momento de "grab" en que la mano llega a la imagen (lo más adelante que estira)
let peakTime = 2.7;      // momento en que la mano queda más alto (para calcular su tamaño)
let loading = null;

function waitHero() {
  if (window.Hero3D) return Promise.resolve(window.Hero3D);
  return new Promise((res) => window.addEventListener('hero3d-ready', () => res(window.Hero3D), { once: true }));
}

function cloneCharacter(src) {
  // el inicio guarda materiales en userData (vista wireframe): se apartan para clonar rápido
  const saved = new Map();
  src.traverse((o) => { saved.set(o, o.userData); o.userData = {}; });
  const copy = SkeletonUtils.clone(src);
  src.traverse((o) => { o.userData = saved.get(o) || {}; });
  const a = [], b = [];
  src.traverse((o) => { if (o.isMesh) a.push(o); });
  copy.traverse((o) => { if (o.isMesh) b.push(o); });
  const drop = [];
  b.forEach((o, i) => {
    const orig = a[i];
    if (orig && orig.userData.isWire) drop.push(o);          // sin las líneas del wireframe
    else if (orig) o.material = orig.userData.solid || orig.material;
    o.frustumCulled = false;
  });
  drop.forEach((o) => o.parent && o.parent.remove(o));
  copy.position.set(0, 0, 0);
  copy.rotation.set(0, 0, 0);
  copy.scale.set(1, 1, 1);
  return copy;
}

// Refleja una animación de Mixamo (izquierda ↔ derecha)
function mirrorClip(clip) {
  const swap = (n) => n.replace(/Left|Right/g, (s) => (s === 'Left' ? 'Right' : 'Left'));
  const tracks = clip.tracks.map((t) => {
    const v = t.values.slice();
    if (/\.quaternion$/.test(t.name)) for (let i = 0; i < v.length; i += 4) { v[i + 1] = -v[i + 1]; v[i + 2] = -v[i + 2]; }
    else if (/\.position$/.test(t.name)) for (let i = 0; i < v.length; i += 3) v[i] = -v[i];
    return new t.constructor(swap(t.name), t.times.slice(), v);
  });
  return new THREE.AnimationClip(clip.name + '_espejo', clip.duration, tracks);
}

const findBone = (re) => { let f = null; body.traverse((o) => { if (!f && o.isBone && re.test(o.name)) f = o; }); return f; };

// ¿en qué momento de la animación la mano llega más alto? (axis 'y')
// ¿o más adelante, hacia la imagen? (axis 'z', respecto a hacia dónde mira ella)
function highestMoment(action, bone, axis = 'y') {
  const v = new THREE.Vector3();
  let best = -Infinity, when = 0;
  mixer.stopAllAction();
  action.reset().play();
  for (let t = 0; t <= action.getClip().duration; t += 0.05) {
    mixer.setTime(t);
    body.updateMatrixWorld(true);
    body.worldToLocal(bone.getWorldPosition(v));
    if (v[axis] > best) { best = v[axis]; when = t; }
  }
  mixer.stopAllAction();
  return { when, y: best };
}

function load() {
  if (loading) return loading;
  loading = (async () => {
    const hero = await waitHero();
    const [entry, grab, look, die] = await Promise.all([
      hero.getCharacter(CHARACTER_INDEX),
      hero.loadAsset(ANIMATIONS.grab),
      hero.loadAsset(ANIMATIONS.look),
      hero.loadAsset(ANIMATIONS.die)
    ]);
    body = cloneCharacter(entry.model);
    rig.add(body);
    inner = body.children[0] || body;
    mixer = new THREE.AnimationMixer(inner);
    bones = {
      L: findBone(/left_?hand$/i), R: findBone(/right_?hand$/i), head: findBone(/head$/i), hips: findBone(/hips$/i),
      Rarm: findBone(/right_?arm$/i), Rfore: findBone(/right_?fore_?arm$/i)
    };
    allBones = [];
    body.traverse((o) => { if (o.isBone) allBones.push(o); });

    actions.idle = mixer.clipAction(entry.actions.idle.getClip());
    actions.walk = mixer.clipAction(entry.actions.walk.getClip());
    actions.look = mixer.clipAction(hero.adaptClip(look.animations[0], inner));
    actions.die = mixer.clipAction(hero.adaptClip(die.animations[0], inner));
    actions.die.setLoop(THREE.LoopOnce, 1);
    actions.die.clampWhenFinished = true;

    // agarra con la mano derecha: si el archivo sube la izquierda, se refleja aquí
    let grabClip = hero.adaptClip(grab.animations[0], inner);
    let action = mixer.clipAction(grabClip);
    const l = highestMoment(action, bones.L), r = highestMoment(action, bones.R);
    if (l.y > r.y) {
      mixer.uncacheAction(grabClip);
      grabClip = mirrorClip(grabClip);
      action = mixer.clipAction(grabClip);
    }
    actions.grab = action;
    actions.grab.setLoop(THREE.LoopOnce, 1);
    actions.grab.clampWhenFinished = true;
    // la mano toca la imagen cuando más se estira hacia adelante; después la sube para despegarla
    peakTime = highestMoment(actions.grab, bones.R).when;
    contactTime = highestMoment(actions.grab, bones.R, 'z').when;
    mixer.setTime(0);
  })();
  return loading;
}

function play(name, fade = 0.3, { from = 0, speed = 1 } = {}) {
  const next = actions[name];
  if (!next) return;
  if (next === current && name !== 'grab') return;
  next.reset();
  next.time = from;
  next.timeScale = speed;
  next.setEffectiveWeight(1).fadeIn(fade).play();
  if (current && current !== next) current.fadeOut(fade);
  current = next;
}

/* ---------- escena ---------- */
let slide = null;          // lámina con personaje
let tiles = [];            // sus imágenes, en orden
let idx = 0;               // imagen que le toca
let phase = 'off';         // off → wait → walk → turn → grab → look → putback → (walk…) → exit → gone | dead
let fromLeft = true;
let Hpx = 250;             // altura del personaje en pantalla
const feet = new THREE.Vector2();    // destino de los pies (px en la franja)
const pos = new THREE.Vector2();     // posición actual de los pies
let yawFrom = 0, yawTo = 0, yawT = 1, yawDur = 0.5;
let phaseT = 0;
let holdTarget = 0, handBlend = 0;   // 0 = la foto cuelga de la mano, 1 = delante de su cara
let photo = null;
const hitBox = { x0: 0, y0: 0, x1: 0, y1: 0, ok: false };

function setScale(h) {
  Hpx = h;
  body.scale.setScalar((Hpx / Math.cos(ELEVATION)) / (window.Hero3D.height || 4.3));
  shadow.scale.set(Hpx * 0.17, Hpx * 0.17, 1);
}

// dónde queda la mano derecha (en px, respecto a los pies) cuando toca la imagen.
// Se mide una vez con 100 px de alto; como la cámara es ortográfica, crece en proporción.
let contactUnit = null, peakUnit = null;
function measureContact() {
  const keepH = Hpx;
  setScale(100);
  rig.position.set(0, 0, 0);
  rig.rotation.y = Math.PI;                 // de espaldas, hacia la "pared" donde está la foto
  const handAt = (t) => {
    mixer.stopAllAction();
    actions.grab.reset().play();
    mixer.setTime(t);
    rig.updateMatrixWorld(true);
    const hand = toScreen(bones.R.getWorldPosition(new THREE.Vector3()));
    return hand.sub(toScreen(new THREE.Vector3(0, 0, 0))).divideScalar(100);
  };
  contactUnit = handAt(contactTime);
  peakUnit = handAt(peakTime);
  mixer.stopAllAction();
  current = null;
  setScale(keepH);
}
function contactOffset() { return contactUnit.clone().multiplyScalar(Hpx); }

function sizeCanvas() {
  const r = slide.getBoundingClientRect();
  canvasTop = Math.round(r.top + 1);                       // justo debajo de la línea de arriba
  canvas.style.top = `${canvasTop}px`;
  const w = window.innerWidth, h = Math.max(1, Math.round(r.height - 1));
  if (w !== W || h !== B) {
    W = w; B = h;
    canvas.style.height = `${B}px`;
    renderer.setSize(W, B, false);
    camera.left = -W / 2; camera.right = W / 2; camera.top = B / 2; camera.bottom = -B / 2;
    camera.updateProjectionMatrix();
    return true;
  }
  return false;
}

const floorY = () => B - 14;   // los pies, un poco arriba de la línea de abajo
function tileRect(t) {
  const r = t.getBoundingClientRect();
  return { x: r.left, y: r.top - canvasTop, w: r.width, h: r.height };
}

// Tamaño: el justo para que, parada en el piso, alcance la imagen 1 (un poco más grande)
function fitSize() {
  const r = tileRect(tiles[0]);
  if (!contactUnit) measureContact();
  const k = -peakUnit.y;                                  // cuánto sube la mano por cada px de altura
  const fit = (floorY() - (r.y + r.h * 0.62)) / Math.max(k, 0.3);
  setScale(clamp(fit * (phone ? 1 : SIZE), B * 0.45, B * 0.95));   // en celular, justo lo necesario
}

// Dónde pararse para agarrar la imagen i
function spotFor(i) {
  const r = tileRect(tiles[i]);
  const off = contactOffset();
  const reach = -off.y;
  const ty = clamp(floorY() - reach, r.y + r.h * 0.25, r.y + r.h * 0.88);
  return new THREE.Vector2(r.x + r.w / 2 - off.x, Math.min(floorY(), ty + reach));
}

function start(slideEl) {
  slide = slideEl;
  tiles = [...slide.querySelectorAll('.tile--img')];
  if (phone) tiles = tiles.slice(0, 1);
  if (!tiles.length) return;
  phase = 'wait';
  canvas.hidden = false;
  load().then(() => {
    if (phase === 'off') return;
    sizeCanvas();
    clock.getDelta();
    renderer.setAnimationLoop(frame);
  }).catch((err) => console.warn('No se pudo cargar a Silentema en el pop-up', err));
}

// ¿Ya se ve la lámina? Basta con que se vea la mitad de ella o, si es más alta que
// la pantalla (en celular las fotos van una debajo de otra), media pantalla de ella.
function slideInView() {
  const r = slide.getBoundingClientRect(), v = pj.getBoundingClientRect();
  const visible = Math.min(r.bottom, v.bottom) - Math.max(r.top, v.top);
  return visible > 0.5 * Math.min(r.height, v.height);
}

function begin() {
  sizeCanvas();
  fitSize();
  idx = 0;
  feet.copy(spotFor(0));
  // entra por el lado más cercano a la imagen 1, desde afuera de la pantalla
  fromLeft = feet.x < W / 2;
  pos.set(fromLeft ? -Hpx * 0.6 : W + Hpx * 0.6, feet.y);
  rig.rotation.y = fromLeft ? Math.PI / 2 : -Math.PI / 2;
  current = null;
  play('walk', 0);
  phase = 'walk';
}

function turnTo(yaw, dur) {
  yawFrom = rig.rotation.y;
  yawTo = yawFrom + wrap(yaw - yawFrom);
  yawT = 0;
  yawDur = dur;
}

function setPhase(p) { phase = p; phaseT = 0; }

/* ---------- brazo derecho más estirado (IK de dos huesos: hombro y codo) ----------
   La animación "MirandoImagen" trae la mano muy cerca de la cara. Después de
   aplicar la animación, se mueve la mano hacia adelante y un poco hacia afuera
   doblando hombro y codo, como lo haría un IK en Blender o Unity. */
const handAway = () => (window.__pcHandAway ?? HAND_AWAY);   // __pcHandAway: sólo para pruebas
const _S = new THREE.Vector3(), _E = new THREE.Vector3(), _H = new THREE.Vector3(), _T = new THREE.Vector3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _ax = new THREE.Vector3(), _off = new THREE.Vector3();
const _rq = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _wq = new THREE.Quaternion();
function rotateBoneWorld(bone, q) {
  bone.parent.getWorldQuaternion(_pq);
  bone.getWorldQuaternion(_wq).premultiply(q);
  bone.quaternion.copy(_pq.invert().multiply(_wq));
  bone.updateMatrixWorld(true);
}
function reachHand(weight) {
  const away = handAway();
  if (!away || !bones.Rarm || !bones.Rfore) return;
  bones.Rarm.getWorldPosition(_S);
  bones.Rfore.getWorldPosition(_E);
  bones.R.getWorldPosition(_H);
  // destino: hacia adelante de ella y un poco hacia su derecha
  const Hw = Hpx / Math.cos(ELEVATION);
  _off.set(-0.25 * away * Hw, 0, away * Hw).applyAxisAngle(UP, rig.rotation.y).multiplyScalar(weight);
  _T.copy(_H).add(_off);
  const la = _S.distanceTo(_E), lb = _E.distanceTo(_H);
  const d = clamp(_S.distanceTo(_T), Math.abs(la - lb) + 1e-3, (la + lb) * 0.995);
  // 1) el codo se abre lo necesario para que la mano llegue a esa distancia
  _a.subVectors(_S, _E).normalize();
  _b.subVectors(_H, _E).normalize();
  const now = Math.acos(clamp(_a.dot(_b), -1, 1));
  const want = Math.acos(clamp((la * la + lb * lb - d * d) / (2 * la * lb), -1, 1));
  _ax.crossVectors(_a, _b);
  if (_ax.lengthSq() > 1e-10) rotateBoneWorld(bones.Rfore, _rq.setFromAxisAngle(_ax.normalize(), want - now));
  // 2) el hombro gira para apuntar la mano al destino
  bones.R.getWorldPosition(_H);
  _a.subVectors(_H, _S).normalize();
  _b.subVectors(_T, _S).normalize();
  rotateBoneWorld(bones.Rarm, _rq.setFromUnitVectors(_a, _b));
}

/* ---------- ver los huesos (sólo para revisar: PopupCharacter.huesos(true) en la consola) ---------- */
let skeletonHelper = null;
function showBones(on) {
  if (on && !skeletonHelper && body) {
    skeletonHelper = new THREE.SkeletonHelper(body);
    skeletonHelper.material.depthTest = false;
    skeletonHelper.material.linewidth = 2;
    skeletonHelper.renderOrder = 10;
    scene.add(skeletonHelper);
  }
  if (skeletonHelper) skeletonHelper.visible = !!on;
}
function handFaceDistance() {
  if (!bones) return null;
  bones.R.getWorldPosition(_H);
  bones.head.getWorldPosition(_S);
  return +(_H.distanceTo(_S) / (Hpx / Math.cos(ELEVATION))).toFixed(3);   // en alturas de ella
}

/* ---------- foto ---------- */
function photoMesh(img) {
  const tex = new THREE.Texture(img);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const edge = new THREE.MeshBasicMaterial({ color: 0xf4f2ee });
  const face = new THREE.MeshBasicMaterial({ map: tex });
  return new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), [edge, edge, edge, edge, face, face]);
}

function snapshot(m) { return { p: m.position.clone(), q: m.quaternion.clone(), s: m.scale.clone() }; }

function takePhoto(tile) {
  const img = tile.querySelector('img');
  if (!img || !img.complete || !img.naturalWidth) return false;
  const r = tileRect(tile);
  const mesh = photoMesh(img);
  mesh.position.copy(screenAtDepth(r.x + r.w / 2, r.y + r.h / 2, bones.R.getWorldPosition(new THREE.Vector3())));
  mesh.scale.set(r.w, r.h, 3);
  mesh.quaternion.copy(camera.quaternion);
  scene.add(mesh);
  photo = { mesh, tile, aspect: r.w / r.h, mode: 'take', t: 0, from: snapshot(mesh), vel: new THREE.Vector3(), spin: new THREE.Vector3(), rest: 0 };
  tile.classList.add('is-taken');                         // en la página queda el hueco
  return true;
}

function returnPhoto() {
  if (!photo || photo.mode === 'return') return;
  photo.mode = 'return';
  photo.t = 0;
  photo.from = snapshot(photo.mesh);
}

function dropPhoto() {
  photo.mesh.removeFromParent();
  photo.mesh.geometry.dispose();
  photo.mesh.material.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
  photo.tile.classList.remove('is-taken');
  photo = null;
}

const _h = new THREE.Vector3(), _head = new THREE.Vector3(), _pA = new THREE.Vector3(), _pB = new THREE.Vector3();
const _qA = new THREE.Quaternion(), _qB = new THREE.Quaternion(), _e = new THREE.Euler();
const _tp = new THREE.Vector3(), _tq = new THREE.Quaternion(), _box = new THREE.Box3(), _z = new THREE.Vector3(), _qf = new THREE.Quaternion();

// dónde va la foto cuando la tiene en la mano
function heldPose(outP, outQ, w, h) {
  bones.R.getWorldPosition(_h);
  // colgando de la mano (al agarrarla y al devolverla), de frente a nosotros
  _pA.set(_h.x, _h.y - h * 0.42, _h.z + 2);
  _qA.copy(camera.quaternion);
  // delante de su cara y de frente a ella (de 3/4 de espaldas: la vemos por encima de su hombro)
  bones.head.getWorldPosition(_head);
  const yaw = rig.rotation.y;
  const reach = Hpx / Math.cos(ELEVATION) * (0.22 + handAway());
  _pB.set(lerp(_head.x + Math.sin(yaw) * reach, _h.x, 0.35), _h.y + h * 0.4, lerp(_head.z + Math.cos(yaw) * reach, _h.z, 0.35));
  _qB.setFromEuler(_e.set(-0.18, yaw + Math.PI, 0, 'YXZ'));
  const k = ease(handBlend);
  outP.lerpVectors(_pA, _pB, k);
  outQ.slerpQuaternions(_qA, _qB, k);
}

function updatePhoto(dt) {
  if (!photo) return;
  const m = photo.mesh;
  const w = Hpx * 0.42, h = w / photo.aspect;

  if (photo.mode === 'take' || photo.mode === 'held') {
    heldPose(_tp, _tq, w, h);
    if (photo.mode === 'take') {
      // vuela desde su lugar en la página hasta la mano
      photo.t = Math.min(1, photo.t + dt / 0.3);
      if (photo.t >= 1) photo.mode = 'held';
    }
    const a = photo.mode === 'held' ? 1 : ease(photo.t);
    m.position.lerpVectors(photo.from.p, _tp, a);
    m.quaternion.slerpQuaternions(photo.from.q, _tq, a);
    m.scale.set(lerp(photo.from.s.x, w, a), lerp(photo.from.s.y, h, a), Math.max(2, w * 0.02));
  } else if (photo.mode === 'return') {
    // regresa volando a su lugar en la página
    photo.t = Math.min(1, photo.t + dt / 0.55);
    const a = ease(photo.t);
    const r = tileRect(photo.tile);
    screenAtDepth(r.x + r.w / 2, r.y + r.h / 2, photo.from.p, _tp);
    m.position.lerpVectors(photo.from.p, _tp, a);
    m.quaternion.slerpQuaternions(photo.from.q, camera.quaternion, a);
    m.scale.set(lerp(photo.from.s.x, r.w, a), lerp(photo.from.s.y, r.h, a), lerp(photo.from.s.z, 3, a));
    if (photo.t >= 1) dropPhoto();
  } else if (photo.mode === 'fall' || photo.mode === 'rest') {
    // cae con física sencilla: gravedad, rebote y se acuesta en el piso
    if (photo.mode === 'fall') {
      photo.vel.y -= Hpx * 5 * dt;
      m.position.addScaledVector(photo.vel, dt);
      _qf.setFromEuler(_e.set(photo.spin.x * dt, photo.spin.y * dt, photo.spin.z * dt));
      m.quaternion.premultiply(_qf);
      m.updateMatrixWorld(true);
      _box.setFromObject(m);
      if (_box.min.y < 0) {
        m.position.y -= _box.min.y;
        if (photo.vel.y < 0) photo.vel.y *= -0.3;
        photo.vel.x *= 0.6; photo.vel.z *= 0.6;
        photo.spin.multiplyScalar(0.5);
        // se va acostando: su cara queda hacia arriba o hacia abajo
        _z.set(0, 0, 1).applyQuaternion(m.quaternion);
        _qf.setFromUnitVectors(_z, _z.y >= 0 ? UP : UP.clone().negate()).multiply(m.quaternion);
        m.quaternion.slerp(_qf, 0.35);
        if (Math.abs(photo.vel.y) < Hpx * 0.15) {
          photo.mode = 'rest';
          m.quaternion.copy(_qf);
          m.updateMatrixWorld(true);
          m.position.y -= _box.setFromObject(m).min.y;
        }
      }
    }
    photo.rest += dt;
    if (photo.rest > PHOTO_BACK_AFTER) returnPhoto();
  }
}

/* ---------- morir (clic en Silentema) ---------- */
function canDie() { return ['walk', 'turn', 'grab', 'look', 'putback', 'exit'].includes(phase); }

function die() {
  setPhase('dead');
  holdTarget = 0;
  play('die', 0.12);
  // se pone de perfil, mirando hacia el centro, para caer hacia adelante a lo ancho sin salirse de la franja
  turnTo(pos.x < W / 2 ? Math.PI / 2 : -Math.PI / 2, 0.3);
  pj.classList.remove('pc-hover');
  if (photo && photo.mode !== 'return') {
    // la foto se le cae de las manos
    photo.mode = 'fall';
    photo.rest = 0;
    const s = Hpx;
    photo.vel.set((Math.random() - 0.5) * s * 0.6, s * 0.5, s * 0.35);
    photo.spin.set(-2 - Math.random() * 3, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 3);
  }
}

// ¿el puntero está sobre ella? (caja alrededor de su esqueleto en pantalla)
const _sv = new THREE.Vector2(), _bw = new THREE.Vector3();
const body2d = { x0: 0, x1: 0, y1: 0 };   // hasta dónde llega su cuerpo hacia abajo (px en la franja)
function updateHitBox() {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of allBones) {
    toScreen(b.getWorldPosition(_bw), _sv);
    x0 = Math.min(x0, _sv.x); x1 = Math.max(x1, _sv.x);
    y0 = Math.min(y0, _sv.y); y1 = Math.max(y1, _sv.y);
  }
  body2d.x0 = x0; body2d.x1 = x1; body2d.y1 = y1;
  if (!canDie()) { hitBox.ok = false; return; }
  const pad = Hpx * 0.06;
  Object.assign(hitBox, { x0: x0 - pad, x1: x1 + pad, y0: y0 - pad * 1.6, y1: y1 + pad * 0.5, ok: true });
}
function isOver(e) {
  if (!hitBox.ok || canvas.hidden) return false;
  const x = e.clientX, y = e.clientY - canvasTop;
  if (y < 0 || y > B) return false;                       // fuera de la franja no se ve
  return x >= hitBox.x0 && x <= hitBox.x1 && y >= hitBox.y0 && y <= hitBox.y1;
}
pj.addEventListener('pointermove', (e) => pj.classList.toggle('pc-hover', isOver(e)), { passive: true });
pj.addEventListener('click', (e) => {
  if (!isOver(e)) return;
  e.preventDefault();
  e.stopPropagation();                                    // que no abra la imagen de abajo
  die();
}, true);

/* ---------- bucle ---------- */
const clock = new THREE.Clock();
const _f = new THREE.Vector3(), _f2 = new THREE.Vector3();
function frame() {
  const dt = Math.min(clock.getDelta(), window.__pcMaxDt || 0.05);   // __pcMaxDt: sólo para pruebas
  if (!slide || !slide.isConnected) return;
  const resized = sizeCanvas();
  if (phase === 'wait') {
    if (!slideInView()) return;
    begin();
  } else if (resized && phase !== 'dead' && phase !== 'gone') {
    fitSize();
    if (phase === 'exit') feet.set(fromLeft ? W + Hpx * 0.7 : -Hpx * 0.7, floorY());
    else { feet.copy(spotFor(idx)); if (phase !== 'walk') pos.copy(feet); }
  }
  // fuera de la vista: no se dibuja ni avanza la escena
  if (canvasTop + B < 0 || canvasTop > window.innerHeight) return;

  phaseT += dt;
  if (phase === 'walk' || phase === 'exit') {
    const d = _sv.copy(feet).sub(pos);
    const step = WALK_SPEED * Hpx * dt;
    if (d.length() <= step) {
      pos.copy(feet);
      if (phase === 'exit') {
        setPhase('gone');
        canvas.hidden = true;
        renderer.setAnimationLoop(null);
        return;
      }
      setPhase('turn');
      play('idle', 0.35);
      turnTo(Math.PI, 0.55);                              // se voltea hacia la foto
    } else {
      pos.addScaledVector(d.normalize(), step);
      // mira hacia donde camina
      screenToFloor(pos.x, pos.y, _f);
      screenToFloor(feet.x, feet.y, _f2);
      const want = Math.atan2(_f2.x - _f.x, _f2.z - _f.z);
      rig.rotation.y += wrap(want - rig.rotation.y) * Math.min(1, dt * 8);
    }
  } else if (phase === 'turn') {
    if (yawT >= 1) {
      setPhase('grab');
      play('grab', 0.3);
    }
  } else if (phase === 'grab') {
    const t = actions.grab.time;
    if (!photo && t >= contactTime) takePhoto(tiles[idx]);
    if (t >= actions.grab.getClip().duration - 0.45) {
      setPhase('look');
      play('look', 0.6);
      turnTo(pos.x < W / 2 ? LOOK_YAW : -LOOK_YAW, 0.9);  // voltea hacia el centro de la página
    }
  } else if (phase === 'look') {
    if (phaseT > 0.5) holdTarget = 1;                     // la sube delante de su cara
    if (actions.look.time > 15) actions.look.time = 5;    // sin bajarla
    if (phaseT > 1.6 + LOOK_SECONDS) {
      // ya la vio: se voltea y la devuelve a su lugar
      setPhase('putback');
      holdTarget = 0;
      play('idle', 0.5);
      turnTo(Math.PI, 0.7);
    }
  } else if (phase === 'putback') {
    if (current === actions.idle && yawT >= 1 && phaseT > 0.7) play('grab', 0.3, { from: 0.8, speed: 1.3 });
    if (current === actions.grab) {
      const t = actions.grab.time;
      if (photo && photo.mode !== 'return' && t >= contactTime) returnPhoto();
      if (t >= actions.grab.getClip().duration - 0.45) {
        idx++;
        if (idx < tiles.length) {
          feet.copy(spotFor(idx));                        // la siguiente foto
          setPhase('walk');
        } else {
          feet.set(fromLeft ? W + Hpx * 0.7 : -Hpx * 0.7, floorY());   // se sale por el otro lado
          setPhase('exit');
        }
        play('walk', 0.35);
      }
    }
  }

  if (phase === 'dead') {
    // tirada en el piso: que la línea de abajo no le corte el cuerpo (se recorre un poco hacia atrás)
    const over = body2d.y1 + Hpx * 0.05 - floorY();
    if (over > 0) pos.y -= over * Math.min(1, dt * 6);
    // ni que se salga por las orillas de la pantalla (en celular es muy angosta)
    const m = Hpx * 0.1;
    const right = body2d.x1 + m - W, left = m - body2d.x0;
    if (body2d.x1 - body2d.x0 + 2 * m > W) pos.x += (W / 2 - (body2d.x0 + body2d.x1) / 2) * Math.min(1, dt * 6);  // no cabe: centrada
    else if (right > 0) pos.x -= right * Math.min(1, dt * 6);
    else if (left > 0) pos.x += left * Math.min(1, dt * 6);
  }
  handBlend = holdTarget ? Math.min(1, handBlend + dt / 1.1) : Math.max(0, handBlend - dt / 0.6);
  if (yawT < 1) {
    yawT = Math.min(1, yawT + dt / yawDur);
    rig.rotation.y = lerp(yawFrom, yawTo, ease(yawT));
  }

  screenToFloor(pos.x, pos.y, _f);
  rig.position.copy(_f);
  mixer.update(dt);
  rig.updateMatrixWorld(true);
  if (handBlend > 0) reachHand(ease(handBlend));         // al ver la foto, la mano más lejos de su cara
  // la sombra sigue a la cadera (al morir cae hacia atrás)
  bones.hips.getWorldPosition(_bw);
  rig.worldToLocal(_bw);
  shadow.position.set(_bw.x, 0.5, _bw.z);
  updatePhoto(dt);
  updateHitBox();
  renderer.render(scene, camera);
}

/* ---------- API para js/main.js ---------- */
function stop() {
  renderer.setAnimationLoop(null);
  if (photo) dropPhoto();
  if (mixer) mixer.stopAllAction();
  current = null;
  handBlend = holdTarget = 0;
  yawT = 1;
  hitBox.ok = false;
  pj.classList.remove('pc-hover');
  slide = null;
  tiles = [];
  phase = 'off';
  canvas.hidden = true;
}

window.PopupCharacter = {
  // se llama al abrir (o cambiar) de proyecto: busca la lámina con personaje
  open(container) {
    stop();
    if (window.Hero3D) window.Hero3D.setPaused(true);    // el inicio no se dibuja mientras tanto
    if (reduceMotion) return;                             // si piden menos movimiento, no entra
    phone = phoneMQ.matches;
    const el = container && container.querySelector('[data-personaje]');
    if (el) start(el);
  },
  close() {
    stop();
    if (window.Hero3D) window.Hero3D.setPaused(false);
  },
  // para revisar desde la consola
  huesos: showBones,
  debug: () => ({ manoCara: handFaceDistance(), phase, idx, Hpx: Math.round(Hpx), feet: feet.toArray().map(Math.round), pos: pos.toArray().map(Math.round), contactTime, handBlend: +handBlend.toFixed(2), photo: photo && photo.mode, hitBox: hitBox.ok ? [hitBox.x0, hitBox.y0 + canvasTop, hitBox.x1, hitBox.y1 + canvasTop].map(Math.round) : null, band: [W, B] })
};
