"""
Reemplaza una textura incrustada en un FBX binario (p. ej. la normal)
por una imagen nueva, SIN reexportar el modelo: la malla, el esqueleto y
los pesos quedan exactamente iguales, así que las animaciones siguen funcionando.

La imagen nueva se reduce al mismo tamaño que tenía la textura original
(por defecto, la del FBX "_2k" queda en 2048), así que no pesa de más.

Uso (desde la carpeta del proyecto):
    python herramientas/reemplazar_textura.py assets/models/Kim-Juan/kim-JuanTpose_2k.fbx normal assets/models/Kim-Juan/NuevaNormalKimJuan.png

    "normal" es el nombre de la textura dentro del FBX (Mixamo usa "color" y "normal").
    Si no sabes el nombre, pon cualquiera y el script te muestra cuáles hay.

Por defecto sobrescribe el FBX y guarda una copia del anterior como "<nombre>_respaldo.fbx".
Usa --salida otro.fbx para escribir en otro archivo.
Requiere Pillow:  pip install pillow
"""
import argparse
import io
import os
import shutil
import struct
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from reducir_texturas import load_fbx, save_fbx, _video_name, mb  # noqa: E402


def find_videos(nodes, found):
    for node in nodes:
        if node.name == b"Video":
            for child in node.children:
                if child.name == b"Content" and child.props and child.props[0][0] == ord("R") \
                        and len(child.props[0][1]) > 5:
                    found.append((_video_name(node), child))
        find_videos(node.children, found)
    return found


def encode_like(old_raw, new_path):
    """Convierte la imagen nueva al formato y tamaño de la textura que reemplaza."""
    old = Image.open(io.BytesIO(old_raw))
    fmt = (old.format or "PNG").upper()
    img = Image.open(new_path)
    if img.size != old.size:
        img = img.resize(old.size, Image.LANCZOS)
    # el alpha de una normal no se usa; quitarlo si es todo opaco ahorra peso
    if img.mode == "RGBA" and img.getchannel("A").getextrema() == (255, 255):
        img = img.convert("RGB")
    out = io.BytesIO()
    if fmt in ("JPEG", "JPG"):
        img.convert("RGB").save(out, "JPEG", quality=92, optimize=True)
    else:
        img.save(out, fmt, optimize=True)
    return out.getvalue(), old.size, fmt


def main():
    ap = argparse.ArgumentParser(description="Reemplaza una textura incrustada de un FBX binario.")
    ap.add_argument("fbx")
    ap.add_argument("textura", help='nombre de la textura en el FBX (p. ej. "normal" o "color")')
    ap.add_argument("imagen", help="imagen nueva (PNG, JPG…)")
    ap.add_argument("--salida", help="archivo de salida (por defecto sobrescribe el FBX, con respaldo)")
    args = ap.parse_args()

    fbx = load_fbx(args.fbx)
    videos = find_videos(fbx["nodes"], [])
    matches = [(name, node) for name, node in videos if name.lower() == args.textura.lower()]
    if not matches:
        names = ", ".join(sorted({n for n, _ in videos})) or "(ninguna)"
        sys.exit(f'No hay una textura "{args.textura}" en el FBX. Texturas encontradas: {names}')

    for name, node in matches:
        old_raw = node.props[0][1][5:]
        new, size, fmt = encode_like(old_raw, args.imagen)
        node.props[0] = (ord("R"), b"R" + struct.pack("<I", len(new)) + new)
        print(f"  {name}: reemplazada por {os.path.basename(args.imagen)} "
              f"→ {size[0]}x{size[1]} {fmt}  ({mb(len(old_raw))} → {mb(len(new))})")

    out = args.salida or args.fbx
    if out == args.fbx:
        backup = os.path.splitext(args.fbx)[0] + "_respaldo.fbx"
        if not os.path.exists(backup):
            shutil.copy2(args.fbx, backup)
            print(f"Respaldo del original: {backup}")
    buf = save_fbx(fbx, out)
    print(f"Archivo: {mb(len(fbx['data']))} → {mb(len(buf))}")
    print(f"Guardado en: {out}")


if __name__ == "__main__":
    main()
