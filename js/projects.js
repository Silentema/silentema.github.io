/* =========================================================
   TUS PROYECTOS — edita esta lista para actualizar la página.

   En el apartado "Proyectos" salen todos juntos, en el orden de esta lista.
   Cada miniatura lleva arriba a la derecha un recuadro con su "category":
     videojuegos  → "Videojuego"
     personales   → "Modelado 3D personal"
   Al darle clic a la miniatura se abre el pop-up del proyecto, armado
   como una presentación (láminas con título grande y fotos acomodadas).
   Al darle clic a cualquier foto del pop-up se ve en grande, con flechas.

   Campos:
     title        Nombre del proyecto
     category     'videojuegos' o 'personales' (claves de CATEGORIES, abajo)
     year         Año
     subtitle     Opcional: subtítulo bajo el título
     description  Texto principal
     software     Herramientas usadas
     links        Opcional: cuentas del proyecto, en la portada del pop-up:
                  [{ icon: 'instagram', label: '@cuenta', url: 'https://www.instagram.com/cuenta/' }]
     closing      Opcional: texto final, hasta abajo del pop-up (después de la última lámina)
     credits      Equipo del proyecto: [{ name: 'Nombre', role: 'Programador' }, ...]
                  (salen al final del pop-up, junto al texto de "closing")
     cover        Foto de la portada del pop-up (y de la miniatura, si no hay "thumb")
     thumb        Opcional: otra foto sólo para la miniatura de la cuadrícula
     coverFocus   Opcional: qué parte de la foto se ve en la miniatura cuadrada
                  ('50% 50%' = centro, '85% 50%' = más a la derecha, '50% 20%' = más arriba)
     coverNote    Opcional: letrero de broma al primer clic en la portada del pop-up
     sections     Las "láminas" del pop-up, en orden:
                    { title: 'Renders', layout: 'collage', text: 'opcional', media: [...] }
                  layout:
                    'collage'    fotos encimadas como en una lámina (por defecto)
                    'cuadricula' fotos del mismo tamaño en filas
                    'texto'      texto a un lado y fotos al otro
                    'grande'     una cosa a todo lo ancho (video, YouTube, modelo 3D)
                    'recortes'   objetos con fondo transparente (.png/.webp), sin recuadro
                  personaje: true  → en esta lámina entra Silentema caminando, agarra
                                     la primera imagen y se la queda viendo
                  media: rutas de imágenes o videos, o también
                    { youtube: 'https://www.youtube.com/watch?v=XXXX' }
                    { model: 'ruta.glb', name: 'Mesa' }   ← visor 3D (sólido / wireframe)
                    { model: 'ruta.glb', animation: true }   ← reproduce su animación (o el nombre de una)
                    { model: 'ruta.glb', rotate: [-90, 0, 0] } ← lo gira al mostrarlo (grados en x, y, z)
                    { src: 'video.mp4', speed: 2 }       ← video más rápido (2 = al doble)
                    { src: 'video.mp4', poster: 'foto.jpg' } ← imagen mientras carga (y no
                                                           descarga el video hasta que se ve)
                    { src: 'video.mp4', bg: '#000000' }   ← color de las barras a los lados (si el video es vertical)
                    { src: 'foto.jpg', note: 'Texto' }  ← letrero de broma al primer clic (el segundo la abre en grande)
     images / videos / youtube / models
                  (formato sencillo) si un proyecto no tiene "sections", con
                  esto se arman las láminas automáticamente.
     wide         true = tarjeta doble ancho (para destacar)

   Mientras un proyecto no tenga foto, se muestra un recuadro de "foto pendiente".
   ========================================================= */

// texto del recuadro de la esquina superior derecha de cada miniatura
window.CATEGORIES = {
  videojuegos: 'Videojuego',
  personales: 'Modelado 3D personal'
};

window.PROJECTS = [
  /* ---------------- Videojuegos ---------------- */
  {
    title: 'Regiomontacos',
    category: 'videojuegos',
    year: '2025',
    description:
      'Videojuego hecho en Unity 3D para un proyecto escolar, en el que eres un taquero callejero y tendrás que preparar tacos a tus clientes en el menor tiempo posible para evitar que se vayan enojados del lugar.',
    software: ['Unity', 'Blender'],
    // closing + credits salen hasta el final del pop-up, después de la última lámina
    closing: 'Este proyecto fue elegido como el mejor del semestre y fue presentado en la exposición anual de la carrera "Expo LMAD" de la Facultad de Ciencias Físico Matemáticas de la UANL.',
    credits: [
      { name: 'Ángel Sustaita', role: 'Programador' },
      { name: 'Manuel Acosta', role: 'Programador' },
      { name: 'Eric López Parra', role: 'Artista 3D' }
    ],
    // renders de assets/Portafolio/Regiomontacos/Renders, optimizados para web
    thumb: 'assets/img/regiomontacos/regiomontacos-01.jpg',        // miniatura de la cuadrícula
    cover: 'assets/img/regiomontacos/regiomontacos-portada.jpg',   // primera imagen del pop-up (RegiomontacosMiniatura.png)
    sections: [
      // personaje: true → Silentema entra caminando, agarra la imagen 1 y se la queda viendo
      { title: 'Puesto de tacos', layout: 'collage', personaje: true,
        media: [
          'assets/img/regiomontacos/regiomontacos-04.jpg',
          'assets/img/regiomontacos/regiomontacos-02.jpg',
          'assets/img/regiomontacos/regiomontacos-03.jpg'
        ] },
      { title: 'Escenario', layout: 'collage',
        text: 'En este videojuego, mi tarea fue desarrollar, modelar, texturizar y animar todos los assets y personajes. Lo considero como mi trabajo favorito, ya que le puse mucho empeño, dedicación y detalle a cada uno de los modelos y texturas.',
        media: [
          'assets/img/regiomontacos/regiomontacos-01.jpg',
          'assets/img/regiomontacos/regiomontacos-07.jpg',
          'assets/img/regiomontacos/regiomontacos-06.jpg',
          'assets/img/regiomontacos/regiomontacos-05.jpg'
        ] },
      // .mkv (H.264): funciona en Chrome/Edge/Firefox; para Safari conviene exportarlos como .mp4
      { title: 'Videos', layout: 'grande',
        media: [
          'assets/Portafolio/Regiomontacos/Renders/0001-0343.mkv',
          'assets/Portafolio/Regiomontacos/Renders/0098-0759.mkv'
        ] },
      // modelo con texturas a 1K (GLB: el FBX perdía la textura de la mesa)
      { title: 'Modelo 3D', layout: 'grande',
        media: [{ model: 'assets/Portafolio/Regiomontacos/Modelos/mesa_1k.glb', name: 'Mesa' }] },
      { title: 'Gameplay', layout: 'grande',
        media: [{ youtube: 'https://www.youtube.com/watch?v=BPD8Bm8TeH0' }] }
    ]
  },
  {
    title: 'For my Pawty',
    category: 'videojuegos',
    year: '',
    description:
      'For my Pawty es un videojuego de mundo abierto creado en Unreal Engine, en el cual personificas a la mascota de una persona deprimida. Tu objetivo es explorar la casa y salir al vecindario para buscar cosas y traérselas a su dueño, con el fin de hacerlo feliz y animarlo.',
    software: ['Unreal Engine', 'Blender'],
    // cuenta del proyecto: sale en la portada del pop-up, bajo "Software"
    links: [{ icon: 'instagram', label: '@formypawty', url: 'https://www.instagram.com/formypawty/' }],
    // sin "closing": al final sólo salen los créditos
    credits: [
      { name: 'Luis Hernández Sigala', role: 'Programador' },
      { name: 'Danae Esparza López', role: 'Artista 2D' },
      { name: 'Eric López Parra', role: 'Artista 3D' }
    ],
    // capturas de Portafolio/ForMyPawty/Renders, pasadas a JPG y sin el aviso rojo de memoria de Unreal
    cover: 'assets/img/formypawty/formypawty-01.jpg',   // ScreenShot00019
    coverNote: 'No hay sistema',                        // la portada también es el Oxxo: letrero de broma al primer clic
    // la descripción sigue repartida en las láminas (text)
    sections: [
      { title: 'Fachada de Oxxo', layout: 'collage',
        text: 'Este fue un proyecto colaborativo en el cual ayudé a hacer ciertas estructuras de arquitectura realistas que servirían como escenario jugable.\n\nLa primera que desarrollé fue la fachada de un Oxxo.',
        // en todas las fotos del Oxxo, al primer clic sale un letrero de broma
        media: ['02', '03', '04', '05'].map((n) => ({ src: `assets/img/formypawty/formypawty-${n}.jpg`, note: 'No hay sistema' })) },
      { title: 'Casa del protagonista', layout: 'collage',
        text: 'La segunda estructura que desarrollé para este proyecto fue la casa del protagonista, por fuera y por dentro. Yo me encargué de la arquitectura.',
        media: ['assets/img/formypawty/formypawty-12.jpg'] },
      { title: 'Interiores', layout: 'collage',
        text: 'Después, con assets descargados de internet, fui llenando y decorando la casa por dentro.',
        media: ['06', '07', '08', '09', '10', '11'].map((n) => `assets/img/formypawty/formypawty-${n}.jpg`) },
      // modelos de ForMyPawty/Modelos, versiones ligeras (texturas 1K WebP) hechas con
      // herramientas/glb_ligero.py; los GLB originales se quedan como respaldo
      { title: 'Assets adicionales', layout: 'cuadricula',
        text: 'Para el proyecto también nos pedían cumplir con un mínimo de assets modelados por nosotros, los cuales servirían como objetos interactuables dentro del juego. Estos son algunos de los que más me gustaron.',
        media: [
          // animation: true → reproduce su animación (la del virote); rotate: se acuesta la pala
          // girándola -90° sobre el eje del cuerpo, para que se lea como ballesta y no como arco
          { model: 'assets/Portafolio/ForMyPawty/Modelos/ballesta_1k.glb',        name: 'Ballesta', animation: true, rotate: [-90, 0, 0] },
          { model: 'assets/Portafolio/ForMyPawty/Modelos/botes-de-basura_1k.glb', name: 'Botes de basura' },
          { model: 'assets/Portafolio/ForMyPawty/Modelos/cerca-de-metal_1k.glb',  name: 'Cerca de metal' },
          { model: 'assets/Portafolio/ForMyPawty/Modelos/poste-de-luz_1k.glb',    name: 'Poste de luz' }
        ] },
      { title: 'Recorrido', layout: 'grande',
        // recorrido-web.mp4: la grabación ya acelerada al doble, a 1280 px (12 MB; el original
        // "Screen Recording 2026-12-08 205344.mp4" pesa 90 MB y se queda como respaldo)
        media: [{ src: 'assets/Portafolio/ForMyPawty/Renders/recorrido-web.mp4',
                  poster: 'assets/img/formypawty/recorrido-portada.jpg' }] }
    ]
  },

  /* ---------------- Modelado 3D personal ---------------- */
  {
    title: 'Picozapato',
    category: 'personales',
    year: '',
    description:
      'Soy un amante de la naturaleza, y por eso, en mis ratos libres, me puse a practicar mi esculpido high poly haciendo un picozapato, además de ambientar la escena para lograr buenos renders realistas.',
    software: ['Blender'],
    // renders de Portafolio/Picozapato/Renders, optimizados para web
    thumb: 'assets/img/picozapato/picozapato-01.jpg',              // miniatura de la cuadrícula: render de noche
    coverFocus: '85% 50%',                                         // el ave está a la derecha: se encuadra ahí en la miniatura
    cover: 'assets/img/picozapato/picozapato-contrapicado.jpg',   // portada del pop-up: Renders/picozapatoContrapicado.png (cuadrada)
    // texto final, después de la última lámina
    closing: 'Me gusta mucho salirme de lo cotidiano, y en este proyecto queda claro al usar tantas técnicas de modelado diferentes. Mi objetivo con este proyecto fue solo experimentar para obtener buenos renders, sin la restricción de exportarlo a otro software.',
    sections: [
      { title: 'Renders', layout: 'collage',
        media: ['assets/img/picozapato/picozapato-01.jpg', 'assets/img/picozapato/picozapato-02.jpg'] },
      { title: 'Animación', layout: 'grande',
        media: [{ src: 'assets/Portafolio/Picozapato/Renders/0000-0250.mkv', bg: '#000000' }] },   // video vertical: barras negras como su fondo
      // capturas de Blender (Renders/Screenshot 2026-12-09 *.png): cuerpo, patas, ojo, pluma, hair cards
      { title: 'Creación en Blender', layout: 'collage',
        text: 'Aquí hice uso de distintas técnicas: las patas y el pico del ave fueron esculpidos en alto poligonaje, y las plumas se hicieron con hair cards, además de un sistema de partículas para dar un poco más de realismo.',
        media: ['01', '02', '03', '04', '05'].map((n) => `assets/img/picozapato/picozapato-blender-${n}.jpg`) }
    ]
  }
];
