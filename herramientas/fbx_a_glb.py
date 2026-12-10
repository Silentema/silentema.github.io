r"""
Convierte un modelo FBX (de Mixamo) a GLB con texturas WebP, para que el sitio cargue más rápido.

Uso (desde la carpeta del proyecto):
  "C:\Program Files\Blender Foundation\Blender 5.0\blender.exe" -b --factory-startup --python herramientas/fbx_a_glb.py -- assets/models/Nuevo/nuevoTpose_2k.fbx assets/models/Nuevo/nuevo.glb

- El FBX original no se toca.
- Sólo convierte el modelo: las animaciones de Mixamo (idle, walk, ...) se quedan en FBX.
- El último número opcional es la calidad WebP (90 por defecto).
"""
import bpy, sys
args = sys.argv[sys.argv.index('--')+1:]
src, dst = args[0], args[1]
quality = int(args[2]) if len(args) > 2 else 90
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src)

# sin la animación de T-pose que trae el modelo (las animaciones vienen en archivos aparte)
for o in bpy.data.objects:
    if o.animation_data:
        o.animation_data.action = None
for a in list(bpy.data.actions):
    bpy.data.actions.remove(a)

# el FBX de Mixamo entra con la armadura girada 90° en X; se aplica ese giro para que
# el hueso Hips quede igual que en el FBX (sin giro) y las animaciones de Mixamo le queden
arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
if arm is None:
    print('ARM none (objeto sin esqueleto)')
else:
    print('ARM rot before', tuple(round(v, 4) for v in arm.rotation_euler), 'scale', tuple(round(v, 4) for v in arm.scale))
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    print('ARM rot after', tuple(round(v, 4) for v in arm.rotation_euler))

for img in bpy.data.images:
    print('IMG', img.name, tuple(img.size))

bpy.ops.export_scene.gltf(
    filepath=dst, export_format='GLB',
    export_image_format='WEBP', export_image_quality=quality,
    export_animations=False, export_skins=True, export_morph=False,
    export_vertex_color='NONE', export_cameras=False, export_lights=False,
)
print('EXPORTED', dst)
