/* =========================================================
   Hero 3D — personajes que caminan hacia donde haces clic
   y el visitante puede cambiar entre ellos.
   Usa Three.js (cargado desde CDN con el importmap de index.html).
   La lista de personajes está en js/characters.js
   ========================================================= */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { CHARACTERS } from './characters.js';
import { quadWireMesh } from './quads.js'; // wireframe en quads que sigue la animación

/* ---------------------------------------------------------
   AJUSTES GENERALES
   --------------------------------------------------------- */
const CONFIG = {
  height: 4.3,         // altura por defecto de los personajes en escena

  // Nombres de animación a buscar DENTRO del modelo (si no usas animationFiles).
  // Si no coincide exacto, se busca por palabra clave (idle, walk, run, wave…).
  animations: { idle: 'Idle', walk: 'Walking', run: 'Running', greet: 'Wave' },

  // Quita el desplazamiento propio de la animación (root motion) para que
  // el personaje camine "en su lugar" y sea el código quien lo mueva.
  inPlace: true,

  walkSpeed: 2.3,      // unidades por segundo
  runSpeed: 5.6,
  runDistance: 4.5     // a partir de esta distancia corre en lugar de caminar
};
const STORAGE_KEY = 'portafolio:personaje';

/* --------------------------------------------------------- */

const hero = document.getElementById('inicio');
const canvas = document.getElementById('stage');
const loaderEl = document.getElementById('stageLoader');
const hintEl = document.getElementById('stageHint');
const pickerEl = document.getElementById('picker');
const pickerName = document.getElementById('pickerName');
const pickerCount = document.getElementById('pickerCount');
const pickerDots = document.getElementById('pickerDots');
const root = document.documentElement;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
const CAM_TARGET = new THREE.Vector3(0, 2.15, 0);
camera.position.set(0, 3.2, 13);
camera.lookAt(CAM_TARGET);

/* ---------- luces ---------- */
scene.add(new THREE.HemisphereLight(0xffffff, 0x8890b0, 2.4));
const sun = new THREE.DirectionalLight(0xffffff, 2.6);
sun.position.set(4, 9, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -10;
sun.shadow.camera.right = 10;
sun.shadow.camera.top = 10;
sun.shadow.camera.bottom = -10;
sun.shadow.radius = 6;
sun.shadow.bias = -0.0005;
scene.add(sun);

/* ---------- piso invisible (sólo recibe la sombra) ---------- */
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(80, 80),
  new THREE.ShadowMaterial({ opacity: 0.22 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

/* ---------- marcador de clic ---------- */
const marker = new THREE.Mesh(
  new THREE.RingGeometry(0.2, 0.27, 48),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })
);
marker.rotation.x = -Math.PI / 2;
marker.position.y = 0.01;
scene.add(marker);
let markerTime = 1;

/* ---------- límites del área donde puede caminar ---------- */
const Z_MIN = -5;   // lo más lejos de la cámara
const Z_MAX = 1.4;  // lo más cerca de la cámara

function halfWidthAt(z) {
  const dist = camera.position.z - z;
  // margen para que el personaje no se salga por los lados
  return Math.max(0, Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect * dist - CONFIG.height * 0.35);
}

/* ---------- estado ---------- */
const rig = new THREE.Group();          // se mueve por la escena; contiene al personaje activo
scene.add(rig);
let active = null;                      // { def, model, mixer, actions, hasRun }
let current = null;                     // acción de animación que se está reproduciendo
let moving = false;
let running = false;
let greeting = false;
let greetHoldTime = 0;  // segundos que falta quedarse en la pose final de "greet" (greetHold)
let idleTime = 0;
const target = new THREE.Vector3();

// movimiento programado para objetos sin animación
let walkPhase = 0;      // avanza con cada "paso"
let walkAmp = 0;        // 0 = quieto, 1 = caminando (se suaviza)
let greetTime = 1;      // 0..1 durante el salto
let landTime = 9;       // segundos desde que aterrizó (para el tambaleo)
const tumble = new THREE.Euler();          // vueltas que dará en el aire (múltiplos de 360°)
const _q = new THREE.Quaternion();
const _pivot = new THREE.Vector3();
let clockTime = 0;

// "pop" al cambiar de personaje (resorte con un pequeño rebote)
let popScale = 0, popVel = 0, popTarget = 1;

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function findClip(clips, wanted, keywords) {
  return (
    clips.find((c) => c.name === wanted) ||
    clips.find((c) => c.name.toLowerCase() === String(wanted).toLowerCase()) ||
    clips.find((c) => keywords.some((k) => c.name.toLowerCase().includes(k)))
  );
}

function fadeTo(name, duration = 0.25) {
  const next = active && active.actions[name];
  if (!next || next === current) return;
  next.reset().setEffectiveWeight(1).fadeIn(duration).play();
  if (current) current.fadeOut(duration);
  current = next;
}

/* ---------- carga de modelos ---------- */
const draco = new DRACOLoader();
draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(draco);
const fbxLoader = new FBXLoader();

// Carga .glb/.gltf o .fbx y devuelve { scene, animations }
function loadAsset(url, onProgress) {
  const isFbx = /\.fbx($|\?)/i.test(url);
  return new Promise((resolve, reject) => {
    if (isFbx) {
      fbxLoader.load(url, (obj) => resolve({ scene: obj, animations: obj.animations || [] }), onProgress, reject);
    } else {
      gltfLoader.load(url, (gltf) => resolve({ scene: gltf.scene, animations: gltf.animations || [] }), onProgress, reject);
    }
  });
}

// Elimina el avance horizontal del hueso raíz (Hips) para que la animación sea "in place"
function makeInPlace(clip) {
  const track = clip.tracks.find((t) => /hips\.position$/i.test(t.name)) ||
                clip.tracks.find((t) => t.name.endsWith('.position'));
  if (!track) return clip;
  const v = track.values;
  const x0 = v[0], z0 = v[2];
  for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; }
  return clip;
}

// Adapta una animación de Mixamo descargada con otro "upload" del personaje:
//  · nombres con otro prefijo ("mixamorig1Hips", "mixamorig:Hips") → los del modelo
//  · quita pistas de huesos que el modelo no tiene (p. ej. dedos)
//  · si la cadera está a otra altura (personaje de otro tamaño), escala su movimiento
function adaptClip(clip, model) {
  let modelHips = null;
  model.traverse((o) => { if (!modelHips && o.isBone && /hips$/i.test(o.name)) modelHips = o; });
  const prefix = modelHips ? modelHips.name.replace(/hips$/i, '') : null;

  clip.tracks = clip.tracks.filter((t) => {
    const dot = t.name.indexOf('.');
    let bone = t.name.slice(0, dot);
    if (!model.getObjectByName(bone) && prefix !== null) {
      bone = bone.replace(/^mixamorig\d*:?/i, prefix);
      t.name = bone + t.name.slice(dot);
    }
    return !!model.getObjectByName(bone);
  });

  const hipsTrack = modelHips && clip.tracks.find((t) => t.name === `${modelHips.name}.position`);
  if (hipsTrack) {
    const ratio = modelHips.position.y / (hipsTrack.values[1] || 1);
    if (ratio > 1.25 || ratio < 0.8) for (let i = 0; i < hipsTrack.values.length; i++) hipsTrack.values[i] *= ratio;
  }
  return clip;
}

// Los GLB traen material PBR (MeshStandardMaterial); para que se vean igual que
// los FBX de Mixamo (Phong) se pasan sus texturas a un material Phong equivalente.
function toPhong(m, specular = 0x333333) {
  if (!m || !m.isMeshStandardMaterial) return m;
  const p = new THREE.MeshPhongMaterial({
    name: m.name,
    map: m.map,
    normalMap: m.normalMap,
    color: 0xcccccc,        // el mismo difuso (0.8) que traen los FBX de Mixamo
    specular,               // el mismo brillo que traía el FBX (ver "specular" en characters.js)
    shininess: 20,
    side: m.side
  });
  if (m.normalMap) p.normalScale.copy(m.normalScale);
  m.dispose();
  return p;
}

// Corrige problemas típicos de materiales exportados en FBX
function fixMaterials(obj, specular) {
  obj.traverse((o) => {
    if (!o.isMesh) return;
    const conv = (m) => toPhong(m, specular);
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
    o.castShadow = true;
    o.frustumCulled = false;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((m) => {
      if (!m) return;
      if ('shininess' in m) m.shininess = Math.min(m.shininess, 20);
      if (m.map) {
        m.map.colorSpace = THREE.SRGBColorSpace;
        // los colores de vértice exportados (a menudo gris oscuro) oscurecen la textura
        m.vertexColors = false;
      }
      // FBX suele exportar la transparencia mal (a menudo usa la textura de color
      // como "alphaMap", lo que vuelve transparentes las zonas oscuras).
      // Usamos material sólido y, si hay alpha, sólo recortes del canal alpha real.
      if (m.alphaMap) {
        m.alphaMap = null;
        m.alphaTest = 0.5;
      }
      m.opacity = 1;
      m.transparent = false;
      m.depthWrite = true;
      m.needsUpdate = true;
    });
  });
}

async function buildCharacter(def, onProgress) {
  const height = def.height || CONFIG.height;
  const { scene: model, animations: embedded } = await loadAsset(def.model, onProgress);

  // escalar a la altura deseada y apoyar los pies en el piso
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  model.scale.multiplyScalar(height / (size.y || 1));
  model.updateMatrixWorld(true);
  box.setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y -= box.min.y;
  model.rotation.y = def.yawOffset || 0;
  fixMaterials(model, def.specular);

  // contenedor: aquí se aplican los movimientos "procedurales" (objetos sin animación)
  const holder = new THREE.Group();
  holder.add(model);

  // animaciones: las de archivos separados tienen prioridad sobre las del modelo
  const external = {};
  const files = Object.entries(def.animationFiles || {}).filter(([, url]) => url);
  await Promise.all(files.map(async ([key, url]) => {
    try {
      const { animations } = await loadAsset(url);
      if (animations[0]) {
        external[key] = adaptClip(animations[0], model);
        external[key].name = key;
      }
    } catch (err) {
      console.warn(`[${def.name}] No se pudo cargar la animación "${key}" (${url})`, err);
    }
  }));

  const names = Object.assign({}, CONFIG.animations, def.animations);
  const map = {
    idle: external.idle || findClip(embedded, names.idle, ['idle', 'stand', 'breath']) || embedded[0],
    walk: external.walk || findClip(embedded, names.walk, ['walk']),
    run: external.run || findClip(embedded, names.run, ['run', 'jog']),
    greet: external.greet || findClip(embedded, names.greet, ['wave', 'greet', 'hello'])
  };
  const hasRun = !!map.run && map.run !== map.walk;
  if (!map.walk) map.walk = map.run || map.idle;
  if (!map.run) map.run = map.walk;

  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const [key, clip] of Object.entries(map)) {
    if (!clip) continue;
    if (CONFIG.inPlace && (key === 'walk' || key === 'run')) makeInPlace(clip);
    const action = mixer.clipAction(clip);
    if (key === 'greet') {
      const reps = Math.max(1, def.greetRepeat || 1);
      action.setLoop(reps > 1 ? THREE.LoopRepeat : THREE.LoopOnce, reps);
      action.clampWhenFinished = true;
    }
    actions[key] = action;
  }
  // sin animaciones (p. ej. un objeto como la mesa) → movimiento programado
  const procedural = !!def.procedural || !map.idle;
  const entry = { def, model: holder, mixer, actions, hasRun, procedural, canGreet: !!actions.greet || procedural };
  mixer.addEventListener('finished', (e) => {
    if (active === entry && e.action === actions.greet && greeting) {
      // con greetHold se queda en la última pose (p. ej. tirado en el piso) un rato
      greetHoldTime = def.greetHold || 0;
      if (!greetHoldTime) endGreet(0.4);
    }
  });
  return entry;
}

// Termina el saludo (o la animación de clic) y vuelve a quieto / caminar
function endGreet(fade) {
  greeting = false;
  greetHoldTime = 0;
  fadeTo(moving ? (running ? 'run' : 'walk') : 'idle', fade);
}

/* ---------- vista de malla: Sólido / Wireframe / Ambos ---------- */
const WIRE_MAT = new THREE.MeshBasicMaterial({ wireframe: true, transparent: true, opacity: 0.9, depthWrite: false });
const HIDDEN_MAT = new THREE.MeshBasicMaterial({ visible: false }); // oculta el sólido sin ocultar sus líneas
let viewMode = 'solid';

// Las líneas se calculan la primera vez que se pide el wireframe de cada personaje
function ensureWire(entry) {
  if (entry.wires) return;
  entry.wires = [];
  const meshes = [];
  entry.model.traverse((o) => { if (o.isMesh && !o.userData.isWire) meshes.push(o); });
  meshes.forEach((o) => {
    o.userData.solid = o.material;
    const wire = quadWireMesh(o, WIRE_MAT);
    o.add(wire); // hija de la malla: se mueve y se deforma con ella
    entry.wires.push(wire);
  });
}

function applyView(entry) {
  if (!entry) return;
  if (viewMode !== 'solid') ensureWire(entry);
  entry.model.traverse((o) => {
    if (o.isMesh && !o.userData.isWire && o.userData.solid) o.material = viewMode === 'wire' ? HIDDEN_MAT : o.userData.solid;
  });
  (entry.wires || []).forEach((w) => { w.visible = viewMode !== 'solid'; });
  WIRE_MAT.opacity = viewMode === 'wire' ? 0.9 : 0.35;
  hero.classList.toggle('is-wire', viewMode === 'wire'); // atenúa el nombre gigante para que se lean las líneas
}

const viewToggle = document.getElementById('viewToggle');
if (viewToggle) {
  viewToggle.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-view]');
    if (!b) return;
    viewMode = b.dataset.view;
    viewToggle.querySelectorAll('button').forEach((x) => {
      x.classList.toggle('is-active', x === b);
      x.setAttribute('aria-pressed', String(x === b));
    });
    applyView(active);
  });
}

// Caché: cada personaje se descarga una sola vez
const cache = new Map();
function getCharacter(index, onProgress) {
  if (!cache.has(index)) {
    const p = buildCharacter(CHARACTERS[index], onProgress);
    p.catch(() => cache.delete(index)); // si falla, se puede reintentar
    cache.set(index, p);
  }
  return cache.get(index);
}

/* ---------- colores ---------- */
function applyColors(def) {
  root.style.setProperty('--hero-bg', def.bg);
  root.style.setProperty('--hero-text', def.text);
  root.style.setProperty('--accent', def.accent || def.bg);
  marker.material.color.set(def.text);
  WIRE_MAT.color.set(def.text);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = def.bg;
}

/* ---------- selector de personajes ---------- */
let selected = -1;
let request = 0;

CHARACTERS.forEach((def, i) => {
  const dot = document.createElement('button');
  dot.type = 'button';
  dot.className = 'picker__dot';
  dot.style.setProperty('--dot', def.text);   // el color vivo: con fondos pastel se distinguen mejor
  dot.setAttribute('aria-label', `Ver modelo ${i + 1}`);
  dot.addEventListener('click', () => select(i));
  pickerDots.appendChild(dot);
});
document.getElementById('pickerPrev').addEventListener('click', () => select((selected - 1 + CHARACTERS.length) % CHARACTERS.length));
document.getElementById('pickerNext').addEventListener('click', () => select((selected + 1) % CHARACTERS.length));
if (CHARACTERS.length < 2) pickerEl.hidden = true;

function updatePicker(i) {
  // sólo el número de modelo (sin nombre)
  pickerName.textContent = String(i + 1).padStart(2, '0');
  pickerCount.textContent = `de ${String(CHARACTERS.length).padStart(2, '0')}`;
  [...pickerDots.children].forEach((d, n) => d.setAttribute('aria-current', n === i ? 'true' : 'false'));
}

const waitFor = (cond) => new Promise((resolve) => {
  const check = () => (cond() ? resolve() : requestAnimationFrame(check));
  check();
});

async function select(i) {
  if (i === selected) return;
  const token = ++request;
  const first = selected === -1;
  selected = i;
  const def = CHARACTERS[i];
  const label = `modelo ${String(i + 1).padStart(2, '0')}`; // en pantalla no se muestran nombres
  updatePicker(i);
  applyColors(def);
  try { localStorage.setItem(STORAGE_KEY, def.name); } catch (e) { /* modo privado */ }

  // el personaje actual se encoge mientras se carga el nuevo
  popTarget = 0;

  // mostramos el cargador sólo si tarda (si ya estaba en caché ni se nota)
  const loaderTimer = setTimeout(() => {
    if (token !== request) return;
    loaderEl.hidden = false;
    loaderEl.textContent = `cargando ${label}…`;
  }, first ? 0 : 250);

  let entry;
  try {
    entry = await getCharacter(i, (xhr) => {
      if (token === request && xhr.total) {
        loaderEl.textContent = `cargando ${label} ${Math.round((xhr.loaded / xhr.total) * 100)}%`;
      }
    });
  } catch (err) {
    console.error(`No se pudo cargar a ${def.name}:`, err);
    clearTimeout(loaderTimer);
    if (token !== request) return;
    loaderEl.hidden = false;
    loaderEl.textContent = `No se pudo cargar el ${label}`;
    popTarget = 1; // dejamos visible al anterior
    return;
  }
  clearTimeout(loaderTimer);
  if (token !== request) return; // el visitante ya eligió otro

  await waitFor(() => popScale < 0.05 || !active);
  if (token !== request) return;

  // cambio de personaje (conserva posición y dirección del anterior)
  if (active) {
    active.mixer.stopAllAction();
    rig.remove(active.model);
  }
  current = null;
  greeting = false;
  greetHoldTime = 0;
  active = entry;
  rig.add(entry.model);
  applyView(entry); // conserva la vista elegida (sólido / wireframe) al cambiar de personaje
  fadeTo(moving ? (running && entry.hasRun ? 'run' : 'walk') : 'idle', 0);
  if (!entry.hasRun) running = false;

  hintEl.textContent = entry.procedural
    ? 'haz clic en el piso para moverme · clic sobre mí para saltar'
    : entry.actions.greet
      ? `haz clic en el piso para moverme · clic sobre mí para ${entry.def.greetHint || 'saludar'}`
      : 'haz clic en cualquier parte del piso para moverme';
  walkAmp = 0;

  loaderEl.hidden = true;
  hero.classList.add('is-ready');
  popScale = 0.001;
  popVel = 0;
  popTarget = 1;

  // precargamos el siguiente en segundo plano para que el cambio sea instantáneo
  const next = (i + 1) % CHARACTERS.length;
  if (!cache.has(next)) {
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500));
    idle(() => getCharacter(next).catch(() => {}));
  }
}

// personaje inicial: el último que vio el visitante, o el primero de la lista
let initial = 0;
try {
  const saved = localStorage.getItem(STORAGE_KEY);
  const idx = CHARACTERS.findIndex((c) => c.name === saved);
  if (idx >= 0) initial = idx;
} catch (e) { /* sin acceso a localStorage */ }
select(initial);

/* ---------- interacción con la escena ---------- */
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

canvas.addEventListener('click', (e) => {
  if (!active) return;
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);

  // ¿clic sobre el personaje? → saluda (si tiene animación de saludo)
  if (active.canGreet && raycaster.intersectObject(active.model, true).length) {
    if (!greeting) {
      greeting = true;
      moving = false;
      idleTime = 0;
      greetTime = 0;
      if (active.procedural) pickTumble();
      fadeTo('greet', 0.2);
    }
    return;
  }

  // clic en el piso → caminar hasta ahí
  const hit = new THREE.Vector3();
  if (!raycaster.ray.intersectPlane(groundPlane, hit)) {
    // clic por encima del horizonte: lo mandamos al fondo
    const ray = raycaster.ray;
    const t = (Z_MIN - ray.origin.z) / (ray.direction.z || -1e-6);
    hit.set(ray.origin.x + ray.direction.x * t, 0, Z_MIN);
  }
  hit.z = THREE.MathUtils.clamp(hit.z, Z_MIN, Z_MAX);
  const hw = halfWidthAt(hit.z);
  hit.x = THREE.MathUtils.clamp(hit.x, -hw, hw);

  target.copy(hit);
  running = active.hasRun && rig.position.distanceTo(target) > CONFIG.runDistance;
  moving = true;
  greeting = false;
  greetHoldTime = 0;
  fadeTo(running ? 'run' : 'walk');

  marker.position.set(hit.x, 0.01, hit.z);
  markerTime = 0;
  hintEl.classList.add('is-hidden');
});

/* ---------- tamaño ---------- */
function resize() {
  const w = hero.clientWidth;
  const h = hero.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // en pantallas angostas alejamos la cámara para que el personaje quepa
  const narrow = camera.aspect < 0.8;
  camera.position.set(0, narrow ? 3.6 : 3.2, narrow ? 17 : 13);
  camera.lookAt(CAM_TARGET);
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(hero);
resize();

/* ---------- bucle ---------- */
const clock = new THREE.Clock();
let visible = true;
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  if (visible) clock.getDelta();
}).observe(hero);

/* Elige al azar cómo va a girar en el aire. Siempre son vueltas COMPLETAS
   (múltiplos de 360°) en cada eje, así que al terminar queda exactamente parada. */
function pickTumble() {
  const TURN = Math.PI * 2;
  const sign = () => (Math.random() < 0.5 ? -1 : 1);
  const x = sign() * (Math.random() < 0.25 ? 2 : 1);           // mortal hacia adelante/atrás (a veces doble)
  let y = Math.random() < 0.6 ? sign() : 0;                     // giro como trompo
  let z = Math.random() < 0.6 ? sign() : 0;                     // voltereta de lado
  if (!y && !z) (Math.random() < 0.5 ? (y = sign()) : (z = sign()));
  tumble.set(x * TURN, y * TURN, z * TURN, 'YXZ');
}

const smooth = (t) => t * t * (3 - 2 * t);

/* Caminata "a mano" para objetos sin esqueleto (como la mesa):
   se balancea de pata en pata, rebota y se inclina al avanzar.
   Al darle clic salta, da vueltas en todas direcciones y cae parada. */
function animateProcedural(dt) {
  const h = active.model;
  const height = active.def.height || CONFIG.height;
  const speed = running ? CONFIG.runSpeed : CONFIG.walkSpeed;
  walkAmp += ((moving ? 1 : 0) - walkAmp) * Math.min(1, dt * 8);
  if (moving) walkPhase += dt * speed * 3.4;
  clockTime += dt;
  landTime += dt;

  const step = Math.sin(walkPhase);
  let y = Math.abs(step) * 0.22 * walkAmp;                     // rebote en cada paso
  let roll = step * 0.16 * walkAmp;                            // balanceo de lado a lado
  let pitch = 0.1 * walkAmp + Math.sin(walkPhase * 2) * 0.03 * walkAmp; // se inclina hacia adelante
  let yaw = 0;
  let sy = 1 + Math.sin(clockTime * 2.2) * 0.012 * (1 - walkAmp);       // "respira" en reposo

  // en reposo: balanceo sutil
  roll += Math.sin(clockTime * 1.6) * 0.015 * (1 - walkAmp);

  // tambaleo al aterrizar (se va apagando)
  const wob = Math.exp(-landTime * 7);
  roll += Math.sin(landTime * 30) * 0.12 * wob;
  pitch += Math.sin(landTime * 24 + 1) * 0.06 * wob;

  if (greeting) {
    // línea de tiempo del salto (0.9 s):
    //  0.00–0.12  se agacha para tomar impulso
    //  0.12–0.86  en el aire: sube, da vueltas y baja
    //  0.86–1.00  aterriza aplastándose un poco
    greetTime = Math.min(1, greetTime + dt / 0.9);
    const t = greetTime;
    const TAKEOFF = 0.12, LAND = 0.86;

    if (t < TAKEOFF) {
      sy = 1 - 0.22 * Math.sin((t / TAKEOFF) * Math.PI * 0.5);
    } else if (t < LAND) {
      const u = (t - TAKEOFF) / (LAND - TAKEOFF);
      const jump = height * 1.6;
      y = 4 * jump * u * (1 - u);                              // parábola
      sy = 1 + 0.12 * Math.sin(u * Math.PI);                   // se estira en el aire
      const r = smooth(u);                                      // gira rápido en medio, suave al final
      _q.setFromEuler(new THREE.Euler(tumble.x * r, tumble.y * r, tumble.z * r, 'YXZ'));
    } else {
      const v = (t - LAND) / (1 - LAND);
      sy = 1 - 0.2 * Math.sin(v * Math.PI);                    // aplastón al caer
    }

    if (t >= 1) {
      greeting = false;
      idleTime = 0;
      landTime = 0;                                             // empieza el tambaleo
      sy = 1;
    }

    const inAir = t >= TAKEOFF && t < LAND;
    if (inAir) {
      // girar alrededor del centro de la mesa (no de las patas) para que no se hunda en el piso
      _pivot.set(0, height * 0.5, 0);
      const rotated = _pivot.clone().applyQuaternion(_q);
      h.quaternion.copy(_q);
      h.position.set(_pivot.x - rotated.x, y + _pivot.y - rotated.y, _pivot.z - rotated.z);
      h.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
      return;
    }
  }

  h.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
  h.position.set(0, y, 0);
  h.rotation.set(pitch, yaw, roll, 'YXZ');
}

function update(dt) {
  // animación "pop" al cambiar de personaje
  if (popTarget === 0) {
    popScale = Math.max(0, popScale - dt * 6);          // encoger rápido
  } else {
    popVel += ((popTarget - popScale) * 220 - popVel * 16) * dt; // resorte con rebote
    popScale += popVel * dt;
  }
  rig.scale.setScalar(Math.max(0.0001, popScale));

  if (!active) return;

  // pausa en la pose final de "greet" (greetHold) y luego se levanta despacio
  if (greetHoldTime > 0) {
    greetHoldTime -= dt;
    if (greetHoldTime <= 0 && greeting) endGreet(0.9);
  }

  if (moving) {
    const dx = target.x - rig.position.x;
    const dz = target.z - rig.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 0.05) {
      moving = false;
      idleTime = 0;
      if (!greeting) fadeTo('idle', 0.35);
    } else {
      // girar suavemente hacia el destino
      const desired = Math.atan2(dx, dz);
      const diff = wrap(desired - rig.rotation.y);
      rig.rotation.y += diff * Math.min(1, dt * 10);

      // avanzar (más lento si todavía está girando mucho)
      const speed = running ? CONFIG.runSpeed : CONFIG.walkSpeed;
      const turnFactor = Math.abs(diff) > 1.3 ? 0.15 : 1;
      const step = Math.min(dist, speed * dt * turnFactor);
      rig.position.x += (dx / dist) * step;
      rig.position.z += (dz / dist) * step;
    }
  } else if (!greeting) {
    // tras un momento quieto, vuelve a mirar a la cámara
    idleTime += dt;
    if (idleTime > 0.9) {
      const toCam = Math.atan2(camera.position.x - rig.position.x, camera.position.z - rig.position.z);
      rig.rotation.y += wrap(toCam - rig.rotation.y) * Math.min(1, dt * 3);
    }
  }

  if (active.procedural) animateProcedural(dt);

  // marcador de clic
  if (markerTime < 1) {
    markerTime = Math.min(1, markerTime + dt * 1.4);
    marker.material.opacity = 0.9 * (1 - markerTime);
    marker.scale.setScalar(0.6 + markerTime * 1.2);
  }
}

/* ---------- compartido con el pop-up de proyectos (js/popup-character.js) ---------- */
let paused = false;
window.Hero3D = {
  height: CONFIG.height,
  getCharacter: (i) => getCharacter(i),   // misma caché: el modelo no se descarga dos veces
  loadAsset,
  adaptClip,
  setPaused(v) { paused = !!v; if (!paused) clock.getDelta(); } // el inicio no se dibuja mientras hay pop-up
};
window.dispatchEvent(new Event('hero3d-ready'));

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!visible || paused) return;
  if (active) active.mixer.update(dt);
  update(dt);
  renderer.render(scene, camera);
});
