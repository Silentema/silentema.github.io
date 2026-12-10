/* =========================================================
   Visor 3D del pop-up de proyectos
   Abre modelos .fbx, .glb o .gltf, se gira con el mouse y
   permite ver el modelo sólido, en wireframe o ambos a la vez.

   Uso (desde main.js):
     const visor = window.Visor3D.mount(contenedor, 'ruta/modelo.fbx');
     visor.dispose();   // al cerrar o cambiar de imagen
   ========================================================= */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { quadEdges, quadLinesGeometry } from './quads.js'; // wireframe en quads (compartido con el inicio)

const MODES = [
  ['solid', 'Sólido'],
  ['wire', 'Wireframe'],
  ['both', 'Ambos']
];
const WIRE_COLOR = 0x2b2a27;

// Cada modelo se descarga una sola vez por visita (volver a abrirlo es instantáneo)
const cache = new Map();
function loadModel(url, onProgress) {
  if (!cache.has(url)) {
    const isFbx = /\.fbx($|\?)/i.test(url);
    const p = new Promise((resolve, reject) => {
      if (isFbx) new FBXLoader().load(url, resolve, onProgress, reject);
      else new GLTFLoader().load(url, (g) => { g.scene.userData.clips = g.animations; resolve(g.scene); }, onProgress, reject);
    }).then(prepare);
    p.catch(() => cache.delete(url)); // si falla, se puede reintentar
    cache.set(url, p);
  }
  return cache.get(url);
}

// Espera a que la imagen de una textura termine de cargar (el FBX las carga después del modelo)
async function textureImage(tex) {
  if (!tex) return null;
  for (let t = 0; t < 100 && !tex.image; t++) await new Promise((r) => setTimeout(r, 50));
  const img = tex.image;
  if (img instanceof HTMLImageElement && !img.complete) {
    await new Promise((r) => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }); });
  }
  return img && img.width ? img : null;
}

// ¿La textura tiene transparencia de verdad (vidrio, plástico) o sólo huecos fuera de las UV?
// channel 3 = alfa de la imagen; channel 1 = verde (así lee three.js un "alphaMap")
function isTranslucent(img, channel) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  try { ctx.drawImage(img, 0, 0, 64, 64); } catch { return false; }
  const d = ctx.getImageData(0, 0, 64, 64).data;
  let used = 0, semi = 0;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + channel] / 255;
    if (channel === 3 && a < 0.02) continue; // zona vacía entre islas UV
    used++;
    if (a < 0.9) semi++;
  }
  return used > 0 && semi / used > 0.5;
}

async function fixMaterial(m) {
  if ('shininess' in m) m.shininess = Math.min(m.shininess, 30);
  if (m.map) { m.map.colorSpace = THREE.SRGBColorSpace; m.vertexColors = false; }

  // Blender marca casi todo como transparente (alpha "Blend") aunque no lo sea, y en el FBX
  // conecta la textura de color también como "alphaMap". Sólo se deja transparente lo que de
  // verdad lo es (p. ej. el vidrio de las botellas); lo demás se dibuja opaco.
  const mapImg = await textureImage(m.map);
  let translucent = false;
  if (m.alphaMap) {
    const aImg = await textureImage(m.alphaMap);
    if (aImg && mapImg && aImg.src && aImg.src === mapImg.src) {
      m.alphaMap = null; // es la misma imagen de color: su alfa ya va en el color
      translucent = isTranslucent(mapImg, 3);
    } else if (aImg) {
      translucent = isTranslucent(aImg, 1);
    }
    if (!translucent && m.alphaMap) { m.alphaMap = null; m.alphaTest = 0.5; }
  } else if (mapImg && m.transparent) {
    translucent = isTranslucent(mapImg, 3);
    // alfa de todo o nada (malla de alambre, hojas): se recortan los huecos en vez de rellenarlos
    // (umbral bajo + alphaToCoverage para que el alambre delgado no desaparezca de lejos)
    if (!translucent) { m.alphaTest = 0.15; m.alphaToCoverage = true; }
  }

  m.transparent = translucent;
  m.depthWrite = !translucent;
  if (!translucent) m.opacity = 1;
  m.side = THREE.DoubleSide;
  // empuja el sólido un poco hacia atrás para que las líneas del modo "Ambos" se vean limpias
  m.polygonOffset = true;
  m.polygonOffsetFactor = 1;
  m.polygonOffsetUnits = 1;
  m.needsUpdate = true;
}

// Materiales compartidos de las líneas y del sólido "invisible" del modo Wireframe
const LINE_WIRE = new THREE.LineBasicMaterial({ color: WIRE_COLOR, transparent: true, opacity: 0.85 });
const LINE_BOTH = new THREE.LineBasicMaterial({ color: WIRE_COLOR, transparent: true, opacity: 0.4, depthWrite: false });
const HIDDEN = new THREE.MeshBasicMaterial({ visible: false }); // el sólido ni se procesa; sus líneas (hijas) sí se dibujan

// Ajustes de materiales y preparación del wireframe de cada malla.
async function prepare(root) {
  const stats = { quads: 0, tris: 0, verts: 0 };
  // se juntan primero: añadir las líneas dentro de traverse las recorrería otra vez
  const meshes = [];
  root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const mats = new Set();
  meshes.forEach((o) => (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m && mats.add(m)));
  await Promise.all([...mats].map(fixMaterial));

  meshes.forEach((o) => {
    const g = o.geometry;
    o.userData.solid = o.material;
    if (o.isSkinnedMesh) {
      // con esqueleto las líneas no seguirían la deformación: wireframe de triángulos
      o.userData.wireSolo = new THREE.MeshBasicMaterial({ color: WIRE_COLOR, wireframe: true });
      stats.tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
      stats.verts += g.attributes.position.count;
      return;
    }
    const topo = quadEdges(g);
    const lines = new THREE.LineSegments(quadLinesGeometry(g, topo.pairs), LINE_BOTH);
    lines.visible = false;
    lines.userData.isOverlay = true;
    o.add(lines);
    o.userData.lines = lines;
    stats.quads += topo.quads;
    stats.tris += topo.tris;
    stats.verts += topo.verts;
  });
  root.userData.stats = stats;
  return root;
}

function setMode(root, mode) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const lines = o.userData.lines;
    if (lines) {
      o.material = mode === 'wire' ? HIDDEN : o.userData.solid;
      lines.visible = mode !== 'solid';
      lines.material = mode === 'wire' ? LINE_WIRE : LINE_BOTH;
    } else if (o.userData.solid) {
      o.material = mode === 'wire' ? o.userData.wireSolo : o.userData.solid;
    }
  });
}


function mount(container, url, opts = {}) {
  const el = document.createElement('div');
  el.className = 'v3d';
  el.innerHTML = `
    <div class="v3d__modes" role="group" aria-label="Vista del modelo">
      ${MODES.map(([k, label], i) => `<button type="button" data-mode="${k}" aria-pressed="${i === 0}" class="${i === 0 ? 'is-active' : ''}">${label}</button>`).join('')}
    </div>
    <span class="v3d__hint mono">arrastra para girar · rueda para zoom · clic derecho para mover</span>
    <span class="v3d__status mono">cargando modelo…</span>`;
  container.appendChild(el);
  const status = el.querySelector('.v3d__status');

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  el.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  // entorno suave para que los materiales PBR (vidrio, metal, superficies lisas) tengan reflejos
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.6;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8579, 1.8));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(3, 5, 4);
  const rim = new THREE.DirectionalLight(0xffffff, 0.9);
  rim.position.set(-4, 2, -3);
  scene.add(key, rim);

  const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 1000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 1.2;
  controls.addEventListener('start', () => { controls.autoRotate = false; }); // se detiene al tocarlo

  let model = null;
  let mixer = null;                       // animación del modelo (opts.animation)
  const clock = new THREE.Clock();
  const holder = new THREE.Group();       // gira el modelo sin tocar el que está en caché (opts.rotate)
  const [rx = 0, ry = 0, rz = 0] = opts.rotate || [];
  holder.rotation.set(THREE.MathUtils.degToRad(rx), THREE.MathUtils.degToRad(ry), THREE.MathUtils.degToRad(rz));
  scene.add(holder);
  let glassMats = [];
  let disposed = false;
  let mode = 'solid';

  const resize = () => {
    const w = el.clientWidth || 1, h = el.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(el);
  resize();

  renderer.setAnimationLoop(() => {
    const dt = clock.getDelta();
    if (mixer) mixer.update(dt);
    controls.update();
    renderer.render(scene, camera);
  });

  el.querySelector('.v3d__modes').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-mode]');
    if (!b) return;
    mode = b.dataset.mode;
    el.querySelectorAll('.v3d__modes button').forEach((x) => {
      const on = x === b;
      x.classList.toggle('is-active', on);
      x.setAttribute('aria-pressed', String(on));
    });
    if (model) setMode(model, mode);
  });

  loadModel(url, (e) => {
    if (!disposed && e.lengthComputable) status.textContent = `cargando modelo… ${Math.round((e.loaded / e.total) * 100)}%`;
  }).then((root) => {
    if (disposed) return;
    model = root;
    setMode(model, mode);
    holder.add(model);
    // animación: true = la primera del archivo; o el nombre exacto de una
    const clips = model.userData.clips || [];
    if (opts.animation && clips.length) {
      const clip = typeof opts.animation === 'string' ? THREE.AnimationClip.findByName(clips, opts.animation) : clips[0];
      if (clip) { mixer = new THREE.AnimationMixer(model); mixer.clipAction(clip).play(); }
    }
    // el vidrio necesita reflejos más fuertes para leerse como vidrio
    glassMats = [];
    model.traverse((o) => {
      if (!o.isMesh) return;
      const solid = o.userData.solid || o.material; // (en modo wireframe o.material es el de líneas)
      (Array.isArray(solid) ? solid : [solid]).forEach((m) => {
        if (m && m.transparent && m.isMeshStandardMaterial) {
          m.envMap = envTex;
          m.envMapIntensity = 1.6;
          m.needsUpdate = true;
          glassMats.push(m);
        }
      });
    });

    // encuadrar la cámara al tamaño del modelo
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(holder);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const radius = Math.max(size.length() / 2, 1e-3);
    const dist = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.05;
    camera.near = dist / 100;
    camera.far = dist * 100;
    camera.position.copy(center).add(new THREE.Vector3(0.75, 0.45, 1).normalize().multiplyScalar(dist));
    camera.updateProjectionMatrix();
    controls.target.copy(center);
    controls.minDistance = radius * 0.2;
    controls.maxDistance = dist * 4;
    controls.update();

    status.remove();
  }).catch((err) => {
    if (disposed) return;
    console.warn('[Visor3D] No se pudo cargar', url, err);
    status.textContent = 'no se pudo cargar el modelo';
  });

  return {
    dispose() {
      disposed = true;
      renderer.setAnimationLoop(null);
      ro.disconnect();
      controls.dispose();
      if (mixer) { mixer.stopAllAction(); mixer.uncacheRoot(model); } // regresa a su pose original
      if (model) { setMode(model, 'solid'); holder.remove(model); } // el modelo queda en caché
      glassMats.forEach((m) => { m.envMap = null; m.needsUpdate = true; }); // el entorno se libera abajo
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss(); // libera el contexto WebGL (el navegador permite pocos a la vez)
      el.remove();
    }
  };
}

window.Visor3D = { mount };
