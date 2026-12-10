/* =========================================================
   Wireframe en quads (lo usan el visor del pop-up y el inicio)

   Los modelos llegan al navegador triangulados (glTF siempre lo está, y el FBX
   se triangula al cargarlo). Para dibujar la topología como en Blender se
   reconstruyen los quads: cada par de triángulos vecinos que forma un
   cuadrilátero plano y convexo se une, y su diagonal no se dibuja. Se eligen
   primero los pares más "cuadrados", así que las diagonales salen antes que
   los lados. Los triángulos reales se quedan como triángulos.
   ========================================================= */
import * as THREE from 'three';

const DEG = 180 / Math.PI;

/**
 * Aristas de la malla ya sin diagonales.
 * @returns {{ pairs: Uint32Array, quads: number, tris: number, verts: number }}
 *   pairs: índices de vértice ORIGINALES de la geometría, de dos en dos (a, b, a, b…),
 *   así sirven tanto para líneas sueltas como para mallas con esqueleto.
 */
export function quadEdges(g) {
  const pos = g.attributes.position;
  const count = pos.count;
  g.computeBoundingBox();
  const size = g.boundingBox.getSize(new THREE.Vector3()).length() || 1;
  const q = size * 1e-5;

  // 1) soldar vértices por posición (glTF/FBX los duplican en las costuras de UV y normales)
  const weld = new Map();
  const remap = new Uint32Array(count);
  const rep = [];   // vértice original que representa a cada vértice soldado
  const P = [];
  for (let i = 0; i < count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const key = `${Math.round(x / q)},${Math.round(y / q)},${Math.round(z / q)}`;
    let id = weld.get(key);
    if (id === undefined) { id = rep.length; weld.set(key, id); rep.push(i); P.push(x, y, z); }
    remap[i] = id;
  }
  const NV = rep.length;

  // 2) triángulos y aristas
  const idx = g.index ? g.index.array : null;
  const nIn = (idx ? idx.length : count) / 3;
  const T = [];
  for (let t = 0; t < nIn; t++) {
    const a = remap[idx ? idx[3 * t] : 3 * t], b = remap[idx ? idx[3 * t + 1] : 3 * t + 1], c = remap[idx ? idx[3 * t + 2] : 3 * t + 2];
    if (a !== b && b !== c && a !== c) T.push(a, b, c);
  }
  const NT = T.length / 3;
  const edges = new Map(); // clave → [u, v, tri0, tri1, nTris]
  const key = (u, v) => (u < v ? u * NV + v : v * NV + u);
  for (let t = 0; t < NT; t++) {
    for (let k = 0; k < 3; k++) {
      const u = T[3 * t + k], v = T[3 * t + (k + 1) % 3];
      const kk = key(u, v);
      let e = edges.get(kk);
      if (!e) { e = [u, v, t, -1, 0]; edges.set(kk, e); }
      else if (e[4] === 1) e[3] = t;
      e[4]++;
    }
  }

  // 3) candidatos a diagonal: arista compartida por 2 triángulos casi coplanares que forman un quad convexo
  const vec = (i, out) => out.set(P[3 * i], P[3 * i + 1], P[3 * i + 2]);
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n0 = new THREE.Vector3(), n1 = new THREE.Vector3();
  const ang = (o, p1, p2) => e1.subVectors(p1, o).angleTo(e2.subVectors(p2, o)) * DEG;
  const third = (t, u, v) => { for (let k = 0; k < 3; k++) { const w = T[3 * t + k]; if (w !== u && w !== v) return w; } return -1; };
  const cands = [];
  for (const [kk, e] of edges) {
    if (e[4] !== 2) continue;
    const [u, v, t0, t1] = e;
    const c = third(t0, u, v), d = third(t1, u, v);
    if (c < 0 || d < 0 || c === d) continue;
    vec(u, A); vec(v, B); vec(c, C); vec(d, D);
    n0.subVectors(B, A).cross(e2.subVectors(C, A)).normalize();
    n1.subVectors(D, A).cross(e2.subVectors(B, A)).normalize();
    if (n0.dot(n1) < 0.82) continue;               // pliegue de más de ~35°: es una arista real
    const angU = ang(A, C, B) + ang(A, B, D);      // ángulo del quad en cada esquina
    const angV = ang(B, C, A) + ang(B, A, D);
    const angC = ang(C, A, B), angD = ang(D, A, B);
    if (angU > 170 || angV > 170) continue;        // quad cóncavo
    const score = Math.abs(angU - 90) + Math.abs(angV - 90) + Math.abs(angC - 90) + Math.abs(angD - 90);
    if (score > 220) continue;
    cands.push([score, kk, t0, t1]);
  }
  cands.sort((x, y) => x[0] - y[0]);
  const paired = new Uint8Array(NT);
  const hidden = new Set();
  for (const [, kk, t0, t1] of cands) {
    if (paired[t0] || paired[t1]) continue;
    paired[t0] = paired[t1] = 1;
    hidden.add(kk);
  }

  // 4) aristas visibles: todas menos las diagonales ocultas
  const pairs = new Uint32Array((edges.size - hidden.size) * 2);
  let o = 0;
  for (const [kk, e] of edges) {
    if (hidden.has(kk)) continue;
    pairs[o++] = rep[e[0]];
    pairs[o++] = rep[e[1]];
  }
  return { pairs, quads: hidden.size, tris: NT - 2 * hidden.size, verts: NV };
}

/** Geometría de líneas sueltas (para modelos sin esqueleto). */
export function quadLinesGeometry(g, pairs) {
  const pos = g.attributes.position;
  const out = new Float32Array(pairs.length * 3);
  for (let k = 0; k < pairs.length; k++) {
    out[3 * k] = pos.getX(pairs[k]); out[3 * k + 1] = pos.getY(pairs[k]); out[3 * k + 2] = pos.getZ(pairs[k]);
  }
  const lines = new THREE.BufferGeometry();
  lines.setAttribute('position', new THREE.BufferAttribute(out, 3));
  return lines;
}

/**
 * Malla de wireframe que se deforma igual que el original (sirve para personajes
 * animados). Comparte los atributos de la geometría original y usa triángulos
 * "aplastados" (a, b, b): con wireframe: true three.js dibuja justo la arista a–b.
 */
export function quadWireMesh(mesh, material) {
  const g = mesh.geometry;
  const { pairs, quads, tris, verts } = quadEdges(g);
  const wg = new THREE.BufferGeometry();
  for (const name of ['position', 'skinIndex', 'skinWeight']) {
    if (g.attributes[name]) wg.setAttribute(name, g.attributes[name]);
  }
  const n = pairs.length / 2;
  const index = new (g.attributes.position.count > 65535 ? Uint32Array : Uint16Array)(n * 3);
  for (let k = 0; k < n; k++) {
    index[3 * k] = pairs[2 * k];
    index[3 * k + 1] = index[3 * k + 2] = pairs[2 * k + 1];
  }
  wg.setIndex(new THREE.BufferAttribute(index, 1));

  let wire;
  if (mesh.isSkinnedMesh) {
    wire = new THREE.SkinnedMesh(wg, material);
    wire.bind(mesh.skeleton, mesh.bindMatrix);
  } else {
    wire = new THREE.Mesh(wg, material);
  }
  wire.frustumCulled = false;
  wire.castShadow = wire.receiveShadow = false;
  wire.raycast = () => {};          // no estorba los clics sobre el personaje
  wire.userData.isWire = true;
  wire.userData.stats = { quads, tris, verts };
  return wire;
}
