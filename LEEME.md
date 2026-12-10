# Portafolio 3D

Sitio estático (HTML + CSS + JS, sin instalaciones ni frameworks).

## Ver el sitio en tu computadora

Levanta un servidor local (necesario para el personaje 3D; con doble clic al `index.html` no carga):

```powershell
python -m http.server 5500
```

y entra a http://localhost:5500

## Personalizar

| Qué | Dónde |
| --- | --- |
| Nombre, textos, herramientas, contacto | `index.html` (busca "Eric López Parra") |
| Correo y redes sociales | `index.html`, sección `CONTACTO` |
| Tu foto | `index.html`, sección `SOBRE MÍ` → `assets/img/yo.jpg` |
| Proyectos y categorías | `js/projects.js` |
| Colores por defecto | `css/styles.css`, variables en `:root` (cada personaje los cambia) |
| Personajes 3D del inicio y su color de fondo | `js/characters.js` |

### Personajes del inicio

Cada personaje camina hacia donde haces clic (y saluda al darle clic, si tiene animación de saludo).
Necesita esqueleto y al menos 2 animaciones: *idle* (quieto) y *walk* (caminar); *run* y *greet* son opcionales.
Si no quieres animar a mano, [Mixamo](https://www.mixamo.com) lo rigea gratis y te da esas animaciones.

También acepta `.glb` con todas las animaciones dentro: en ese caso omite `animationFiles` y pon
`animations: { idle: 'Idle', walk: 'Walk' }` con los nombres de tus acciones.
Si camina "patinando", ajusta `walkSpeed` / `runSpeed` en `js/hero3d.js`; si camina de espaldas, usa `yawOffset: Math.PI`.

#### Agregar o cambiar personajes

Todos los personajes están en **`js/characters.js`**. El visitante cambia entre ellos con el selector
del inicio, y cada uno trae su propio color de fondo. El sitio recuerda el último que eligió el visitante.
El sitio lee los FBX de Mixamo tal cual, pero conviene pasar el **modelo** a .glb para que cargue
más rápido (ver "Convertir a GLB" abajo). Las animaciones se quedan en FBX.

1. Crea una carpeta en `assets/models/` con el modelo y sus animaciones
   (Mixamo → *FBX Binary*, animaciones *Without Skin*; caminar/correr de preferencia *In Place*).
2. Agrega un bloque a la lista:

```js
{
  name: 'Nuevo',
  model: 'assets/models/Nuevo/nuevoTpose.fbx',
  animationFiles: {
    idle: 'assets/models/Nuevo/nuevoIdle.fbx',
    walk: 'assets/models/Nuevo/nuevoCaminar.fbx',
    run:  'assets/models/Nuevo/nuevoCorrer.fbx',   // opcional: corre si el clic está lejos
    greet:'assets/models/Nuevo/nuevoSaludo.fbx'    // opcional: saluda al darle clic
  },
  bg: '#ff5b23',      // fondo del inicio
  text: '#ffffff',    // color del nombre gigante
  accent: '#ff5b23'   // opcional: acento del resto del sitio
}
```

**Objetos sin animación** (como la Mesa): basta con `model`, sin `animationFiles`, y `procedural: true`.
El código los hace "caminar" balanceándose de pata en pata, y al darles clic saltan con un giro.
Usa `height` para darles un tamaño acorde (la mesa usa `1.7`; las personas, `4.3`).

Consejo de color: elige un fondo que contraste con la ropa del personaje (complementario),
y un color de nombre que se lea sobre el fondo.

Cada personaje se descarga sólo cuando se elige (y el siguiente se precarga en segundo plano).

#### Reducir texturas a 2K (recomendado para cada personaje nuevo)

Los modelos que usa el sitio son las versiones `_2k.fbx`: pesan ~65% menos que los de 4K
y se ven prácticamente igual. Para un personaje nuevo:

```powershell
python herramientas/reducir_texturas.py assets/models/Nuevo/nuevoTpose.fbx
```

Crea `nuevoTpose_2k.fbx` junto al original (que no se toca) sin modificar malla ni esqueleto,
así que las animaciones de Mixamo siguen funcionando. Usa esa ruta en `js/characters.js`.
Para comparar antes/después: http://localhost:5500/herramientas/comparar-texturas.html

#### Convertir a GLB (recomendado, después de reducir a 2K)

Los modelos del inicio son `.glb` con texturas WebP: pesan ~75% menos que el `_2k.fbx` y se ven igual
(el sitio les pone el mismo material que tenía el FBX). Se convierten con Blender, sin abrirlo:

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.0\blender.exe" -b --factory-startup --python herramientas/fbx_a_glb.py -- assets/models/Nuevo/nuevoTpose_2k.fbx assets/models/Nuevo/nuevo.glb
```

El script quita el giro de 90° que Blender le pone al esqueleto de Mixamo, para que las animaciones
FBX le sigan quedando. El FBX original no se toca. Usa la ruta del `.glb` en `js/characters.js`.

### Añadir un proyecto

1. Copia tus imágenes a `assets/img/` y tus modelos a `assets/models/`.
2. En `js/projects.js` agrega un bloque. `category` decide con qué botón del apartado
   Proyectos aparece: `'videojuegos'` (Videojuegos) o `'personales'` (Modelado 3D personal).

```js
{
  title: 'Mi personaje',
  category: 'personales',
  year: 2026,
  description: 'Breve descripción del proceso.',
  software: ['Blender', 'Substance Painter'],
  cover: 'assets/img/mi-personaje.jpg',
  images: ['assets/img/mi-personaje-2.jpg', 'assets/img/mi-personaje-wire.jpg'],
  models: [                                   // opcional: visor 3D (sólido / wireframe / ambos)
    { name: 'Personaje', src: 'assets/models/mi-personaje_1k.fbx' }
  ],
  wide: false
}
```

Consejos: imágenes JPG/WebP de ~2000 px de ancho y menos de 500 KB. Los modelos pueden ser `.fbx`
(con texturas incrustadas) o `.glb`; para que carguen rápido, reduce sus texturas a 1K:

```powershell
python herramientas/reducir_texturas.py "assets/models/mi-personaje.fbx" --max 1024
```

## Publicarlo gratis

- **Netlify Drop**: arrastra la carpeta a https://app.netlify.com/drop
- **GitHub Pages**: sube la carpeta a un repositorio y activa *Settings → Pages*.
- **Vercel** o **Cloudflare Pages** también funcionan sin configuración.
