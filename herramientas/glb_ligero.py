r"""
Crea una versión ligera de un GLB para el visor 3D de los pop-ups:
texturas reducidas (1024 px por defecto) y guardadas en WebP, sin animaciones
(con --animaciones las conserva, p. ej. para la ballesta).
El GLB original no se toca; la copia se guarda junto a él como "<nombre>_1k.glb".

Uso (desde la carpeta del proyecto):
    "C:\Program Files\Blender Foundation\Blender 5.0\blender.exe" -b --factory-startup --python herramientas/glb_ligero.py -- "assets/ruta/Modelo.glb"
    ... --python herramientas/glb_ligero.py -- "Modelo.glb" --max 2048 --salida "otro.glb"
    ... --python herramientas/glb_ligero.py -- "Modelo.glb" --animaciones
"""
import argparse
import os
import sys

import bpy

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument('entrada')
ap.add_argument('--max', type=int, default=1024)
ap.add_argument('--salida')
ap.add_argument('--animaciones', action='store_true')
args = ap.parse_args(argv)

entrada = os.path.abspath(args.entrada)
base, _ = os.path.splitext(entrada)
salida = os.path.abspath(args.salida) if args.salida else f'{base}_{args.max // 1024}k.glb'

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=entrada)

for img in list(bpy.data.images):
    # Blender no sabe guardar en WebP las imágenes de un solo canal (escala de grises):
    # se copian a una imagen RGB normal antes de exportar
    if img.depth <= 16 and img.size[0] > 0:
        rgb = bpy.data.images.new(img.name + '_rgb', img.size[0], img.size[1], alpha=False)
        rgb.colorspace_settings.name = img.colorspace_settings.name
        rgb.pixels.foreach_set(list(img.pixels))
        rgb.pack()
        img.user_remap(rgb)
        print(f'  {img.name}: escala de grises -> RGB')
        img = rgb
    w, h = img.size
    if max(w, h) > args.max:
        k = args.max / max(w, h)
        img.scale(max(1, round(w * k)), max(1, round(h * k)))
        print(f'  {img.name}: {w}x{h} -> {img.size[0]}x{img.size[1]}')

bpy.ops.export_scene.gltf(
    filepath=salida,
    export_format='GLB',
    export_image_format='WEBP',
    export_image_quality=85,
    export_animations=args.animaciones,
    export_vertex_color='NONE',
)
print(f'listo: {salida} ({os.path.getsize(salida) // 1024} KB)')
