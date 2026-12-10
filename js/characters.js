/* =========================================================
   TUS PERSONAJES — aparecen en el inicio y el visitante
   puede cambiar entre ellos con el selector.

   Campos:
     name            Nombre que se muestra en el selector
     model           Modelo (.fbx, .glb o .gltf). Usamos .glb exportados desde Blender a
                     partir de los FBX "_2k", con texturas WebP: pesan ~75% menos que el FBX.
                     (Los FBX originales siguen en cada carpeta, como respaldo.)
     specular        (opcional, sólo .glb) Brillo del material. Por defecto '#333333',
                     el mismo que traen los FBX de Mixamo
     animationFiles  Animaciones en archivos separados (Mixamo, "Without Skin")
                       idle  → quieto          (obligatoria)
                       walk  → caminar        (obligatoria)
                       run   → correr         (opcional, si el clic está lejos)
                       greet → saludo         (opcional, al darle clic al personaje;
                                               puede ser cualquier animación, p. ej. morirse)
     greetHold       (opcional) Segundos que se queda en la última pose de "greet"
                     antes de volver a moverse (útil para una muerte: se queda en el piso)
     greetRepeat     (opcional) Cuántas veces se repite "greet" seguida (p. ej. un saludo
                     corto de Mixamo se ve mejor repetido 2 veces). Por defecto 1
     greetHint       (opcional) Qué dice la pista para el clic sobre el personaje
                     ("clic sobre mí para ___"). Por defecto "saludar"
     bg              Color de fondo del inicio con este personaje
     text            Color del nombre gigante
     accent          (opcional) Color de acento para el resto del sitio.
                     Si no lo pones, se usa "bg".
     height          (opcional) Altura en escena. Por defecto 4.3
     yawOffset       (opcional) Giro si el modelo no mira a la cámara (Math.PI = media vuelta)
     procedural      (opcional) true para objetos SIN animaciones (como la mesa):
                     el código los hace "caminar" balanceándose y saltar al darles clic.
                     Si un modelo no trae ninguna animación, se activa solo.

   El orden de la lista es el orden del selector; el primero es el que
   aparece al entrar (después se recuerda el último que eligió el visitante).
   ========================================================= */

export const CHARACTERS = [
  {
    name: 'Silentema',
    model: 'assets/models/Silentema/silentema.glb',   // GLB con texturas WebP (antes: silentemaTposev2_2k.fbx, 3.4 MB)
    animationFiles: {
      idle: 'assets/models/Silentema/silentemaIlde.fbx',
      walk: 'assets/models/Silentema/silentemaCaminar.fbx'
    },
    // paleta pastel: fondo claro + letras de color vivo (antes: fondo #ff5b23, letras #ffffff)
    bg: '#ebe4fa',     // lavanda
    text: '#7656dc',   // violeta suave (antes #6a35f5)
    accent: '#7656dc'
  },
  {
    name: 'Charlie',
    model: 'assets/models/Charlie/charlie.glb',        // antes: charlyTpose_2k.fbx (4.0 MB)
    animationFiles: {
      idle: 'assets/models/Charlie/charlyIlde.fbx',
      walk: 'assets/models/Charlie/charlyCaminar.fbx',
      greet: 'assets/models/Charlie/CharlieAccion.fbx'   // al darle clic, se pone a pelear
    },
    greetHint: 'pelear',
    bg: '#efe8dc',
    text: '#ff4a1c',
    accent: '#ff4a1c'
  },
  {
    name: 'Don Chepo',
    model: 'assets/models/DonChepo/donChepo.glb',     // antes: donChepoTpose_2k.fbx (3.5 MB)
    animationFiles: {
      idle: 'assets/models/DonChepo/donChepoIlde.fbx',
      walk: 'assets/models/DonChepo/donChepoCaminar.fbx'
    },
    bg: '#fdf3c4',     // amarillo claro (antes: fondo #c8102e, letras #ffffff)
    text: '#e4102b',   // rojo
    accent: '#e4102b'
  },
  {
    name: 'Rui',
    model: 'assets/models/Rui/rui.glb',               // antes: ruiTpose_2k.fbx (3.9 MB)
    animationFiles: {
      idle: 'assets/models/Rui/ruiilde2.fbx',
      walk: 'assets/models/Rui/ruiWalk.fbx',
      greet: 'assets/models/Rui/RuiSaludo.fbx'   // al darle clic, saluda
    },
    greetRepeat: 2,
    bg: '#fde0ec',     // rosa         (antes: fondo #ff8fc2, letras #3a1d4f)
    text: '#e4127b',   // magenta
    accent: '#e4127b'
  },
  {
    name: 'Kim-Juan',
    model: 'assets/models/Kim-Juan/kim-juan.glb',     // antes: Kim-JuanTposev2_2k.fbx (5.0 MB)
    animationFiles: {
      idle: 'assets/models/Kim-Juan/kim-JuanIlde.fbx',
      walk: 'assets/models/Kim-Juan/kim-JuanCaminar.fbx',
      greet: 'assets/models/Kim-Juan/kim-JuanMuerte.fbx'   // al darle clic, se muere
    },
    greetHold: 1.6,
    greetHint: 'derribarme',
    bg: '#ece3d3',     // beige        (antes: fondo #2a3fd1, letras #ffffff)
    text: '#1e96d4',   // celeste
    accent: '#1e96d4'
  },
  {
    name: 'Kirstin',
    model: 'assets/models/Kirstin/kirstin.glb',       // antes: kirstinTpose_2k.fbx (4.0 MB)
    animationFiles: {
      idle: 'assets/models/Kirstin/KirstinIldee.fbx',
      walk: 'assets/models/Kirstin/kirstinCaminar.fbx',
      greet: 'assets/models/Kirstin/KirstinAccio.fbx'    // al darle clic, tose
    },
    greetHint: 'toser',
    bg: '#e9e9e7',     // gris claro   (antes: fondo #8a7dff, letras #ffffff)
    text: '#161616',   // casi negro
    accent: '#161616'
  },
  {
    // Extra: objeto sin animaciones que "camina" con movimiento programado
    name: 'Mesa',
    model: 'assets/models/Mesa/mesa.glb',             // antes: nuevoMesa3.fbx (4.1 MB)
    specular: '#cccccc',   // brillo que traía el FBX (los personajes usan #333333)
    procedural: true,
    height: 1.7,
    bg: '#fde3df',     // rojo pastel  (antes: fondo #ffd23f, letras #141414)
    text: '#e1261c',   // rojo
    accent: '#e1261c'
  }
];
