# Portafolio 3D — Eric López Parra

Mi portafolio como artista 3D: **[silentema.github.io](https://silentema.github.io)**

Aquí junto los proyectos en los que he trabajado en la carrera de Multimedia y Animación Digital (FCFM, UANL) y algunos personales. En el inicio puedes elegir entre varios de mis personajes y moverlos por la pantalla con clics.

## Proyectos

- **Regiomontacos**: videojuego en Unity donde eres un taquero que atiende a sus clientes contra reloj. Hice el modelado, texturizado y animación de todos los assets y personajes.
- **For my Pawty**: videojuego de mundo abierto en Unreal Engine. Modelé la fachada de un Oxxo, la casa del protagonista y varios assets interactuables.
- **Picozapato**: proyecto personal de esculpido high poly en Blender, con plumas hechas con hair cards.

## Con qué está hecho

HTML, CSS y JavaScript sin frameworks. Los modelos 3D se muestran con [Three.js](https://threejs.org); los modelé y preparé en Blender.

## Correrlo en local

Necesita un servidor local, porque los modelos no cargan abriendo el `index.html` directo:

```
python -m http.server 5500
```

y luego entrar a http://localhost:5500

## Estructura

| Archivo | Qué tiene |
| --- | --- |
| `index.html` | Textos, Sobre mí y Contacto |
| `js/projects.js` | Los proyectos y el contenido de cada pop-up |
| `js/characters.js` | Los personajes del inicio y sus colores |
| `js/visor3d.js` | El visor de modelos (sólido / wireframe) |
| `herramientas/` | Scripts de Blender para aligerar modelos y el CV |

Los modelos que usa el sitio son versiones ligeras. Las texturas se reducen con `herramientas/reducir_texturas.py`, los FBX se convierten con `herramientas/fbx_a_glb.py` y los GLB con `herramientas/glb_ligero.py`. Los archivos originales en alta resolución no están en el repositorio.
