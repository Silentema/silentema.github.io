"""
Reduce las texturas incrustadas en un FBX binario (p. ej. de 4K a 2K)
SIN reexportar el modelo: la malla, el esqueleto y los pesos quedan
exactamente iguales, así que las animaciones de Mixamo siguen funcionando.

Uso (desde la carpeta del proyecto):
    python herramientas/reducir_texturas.py assets/models/Silentema/silentemaTposev2.fbx
    python herramientas/reducir_texturas.py modelo.fbx --max 1024
    python herramientas/reducir_texturas.py modelo.fbx --salida otro.fbx

Por defecto crea "<nombre>_2k.fbx" junto al original (el original no se toca).
Requiere Pillow:  pip install pillow
"""
import argparse
import io
import os
import struct
import sys
sys.stdout.reconfigure(encoding="utf-8")

from PIL import Image

HEADER_MAGIC = b"Kaydara FBX Binary  \x00\x1a\x00"
FOOTER_MAGIC = bytes([0xF8, 0x5A, 0x8C, 0x6A, 0xDE, 0xF5, 0xD9, 0x7E,
                      0xEC, 0xE9, 0x0C, 0xE3, 0x75, 0x8F, 0x29, 0x0B])

ARRAY_TYPES = b"fdlib"
FIXED_SIZES = {ord("Y"): 2, ord("C"): 1, ord("I"): 4, ord("F"): 4, ord("D"): 8, ord("L"): 8}


class Node:
    __slots__ = ("name", "props", "children", "has_null")

    def __init__(self, name, props, children, has_null):
        self.name = name          # bytes
        self.props = props        # lista de (tipo:int, bytes_crudos_completos)
        self.children = children  # lista de Node
        self.has_null = has_null  # si termina con registro nulo


# ---------------------------------------------------------------- lectura
def split_props(raw, count):
    props, off = [], 0
    for _ in range(count):
        t = raw[off]
        start = off
        off += 1
        if t in FIXED_SIZES:
            off += FIXED_SIZES[t]
        elif t in ARRAY_TYPES:
            _, _, comp_len = struct.unpack_from("<III", raw, off)
            off += 12 + comp_len
        elif t in (ord("S"), ord("R")):
            (length,) = struct.unpack_from("<I", raw, off)
            off += 4 + length
        else:
            raise ValueError(f"Tipo de propiedad FBX desconocido: {chr(t)!r}")
        props.append((t, bytes(raw[start:off])))
    if off != len(raw):
        raise ValueError("Longitud de propiedades inconsistente")
    return props


def read_node(data, off, wide):
    """Devuelve (Node | None si es registro nulo, nuevo_offset)."""
    if wide:
        end, nprops, plen = struct.unpack_from("<QQQ", data, off)
        off += 24
    else:
        end, nprops, plen = struct.unpack_from("<III", data, off)
        off += 12
    name_len = data[off]
    off += 1
    if end == 0:
        return None, off
    name = bytes(data[off:off + name_len])
    off += name_len
    props = split_props(data[off:off + plen], nprops)
    off += plen
    children, has_null = [], False
    while off < end:
        child, off = read_node(data, off, wide)
        if child is None:
            has_null = True
            break
        children.append(child)
    if off != end:
        raise ValueError(f"Nodo {name!r} mal formado")
    return Node(name, props, children, has_null), off


# --------------------------------------------------------------- escritura
def write_node(buf, node, wide):
    start = len(buf)
    hdr = 24 if wide else 12
    buf += b"\0" * hdr
    buf.append(len(node.name))
    buf += node.name
    props_blob = b"".join(raw for _, raw in node.props)
    buf += props_blob
    for child in node.children:
        write_node(buf, child, wide)
    if node.has_null or node.children:
        buf += b"\0" * (hdr + 1)
    end = len(buf)
    fmt = "<QQQ" if wide else "<III"
    struct.pack_into(fmt, buf, start, end, len(node.props), len(props_blob))


# ---------------------------------------------------------- texturas
def shrink_image(raw, max_side):
    img = Image.open(io.BytesIO(raw))
    fmt = (img.format or "PNG").upper()
    w, h = img.size
    if max(w, h) <= max_side:
        return None, (w, h), (w, h), fmt
    scale = max_side / max(w, h)
    new_size = (max(1, round(w * scale)), max(1, round(h * scale)))
    img = img.resize(new_size, Image.LANCZOS)
    out = io.BytesIO()
    if fmt in ("JPEG", "JPG"):
        img.convert("RGB").save(out, "JPEG", quality=90, optimize=True)
    else:
        img.save(out, fmt, optimize=True)
    return out.getvalue(), (w, h), new_size, fmt


def process(nodes, max_side, report):
    for node in nodes:
        if node.name == b"Video":
            for child in node.children:
                if child.name != b"Content" or not child.props:
                    continue
                t, raw = child.props[0]
                if t != ord("R"):
                    continue
                content = raw[5:]
                if not content:
                    continue
                try:
                    new, old_size, new_size, fmt = shrink_image(content, max_side)
                except Exception as e:  # imagen que Pillow no entiende: se deja igual
                    report.append(f"  (omitida: {e})")
                    continue
                label = _video_name(node)
                if new is None:
                    report.append(f"  {label}: {old_size[0]}x{old_size[1]} {fmt} — ya es pequeña, se deja igual")
                    continue
                child.props[0] = (t, b"R" + struct.pack("<I", len(new)) + new)
                report.append(
                    f"  {label}: {old_size[0]}x{old_size[1]} → {new_size[0]}x{new_size[1]} {fmt}  "
                    f"({mb(len(content))} → {mb(len(new))})"
                )
        process(node.children, max_side, report)


def _video_name(node):
    for t, raw in node.props:
        if t == ord("S"):
            return raw[5:].split(b"\x00")[0].decode("utf-8", "replace") or "textura"
    return "textura"


def mb(n):
    return f"{n / 1024 / 1024:.2f} MB"


# ------------------------------------------------------- abrir / guardar
def load_fbx(path):
    """Lee un FBX binario y devuelve sus nodos y datos del pie para volver a guardarlo."""
    data = open(path, "rb").read()
    if not data.startswith(HEADER_MAGIC):
        sys.exit("No es un FBX binario (si es FBX ASCII, reexpórtalo como binario).")
    (version,) = struct.unpack_from("<I", data, 23)
    wide = version >= 7500

    off, nodes = 27, []
    while True:
        node, off = read_node(data, off, wide)
        if node is None:
            break
        nodes.append(node)
    return {"data": data, "nodes": nodes, "version": version, "wide": wide, "end": off}


def save_fbx(fbx, out):
    """Escribe los nodos (posiblemente modificados) en un FBX binario válido. Devuelve los bytes."""
    data, wide, version, off = fbx["data"], fbx["wide"], fbx["version"], fbx["end"]
    footer_id = data[off:off + 16]
    # relleno original entre el id del pie y la versión (cada exportador usa su propia regla)
    orig_x = off + 16
    orig_pad = (len(data) - 140) - orig_x
    footer_ok = orig_pad >= 0 and data[-16:] == FOOTER_MAGIC

    buf = bytearray(data[:27])
    for n in fbx["nodes"]:
        write_node(buf, n, wide)
    buf += b"\0" * (25 if wide else 13)
    buf += footer_id
    if footer_ok and len(buf) == orig_x:
        pad = orig_pad                       # sin cambios: idéntico al original
    elif footer_ok:
        # misma alineación que el original, con el relleno más corto posible
        # (los lectores como el FBXLoader de three.js detectan el final por el tamaño del pie)
        pad = ((orig_x + orig_pad) - len(buf)) % 16
    else:
        pad = (((len(buf) + 15) & ~15) - len(buf)) or 16
    buf += b"\0" * pad
    buf += struct.pack("<I", version) + b"\0" * 120 + FOOTER_MAGIC

    with open(out, "wb") as f:
        f.write(buf)
    return buf


# ------------------------------------------------------------------ main
def main():
    ap = argparse.ArgumentParser(description="Reduce las texturas incrustadas de un FBX binario.")
    ap.add_argument("fbx")
    ap.add_argument("--max", type=int, default=2048, help="lado máximo en píxeles (por defecto 2048)")
    ap.add_argument("--salida", help="archivo de salida (por defecto <nombre>_2k.fbx)")
    args = ap.parse_args()

    fbx = load_fbx(args.fbx)
    nodes, data = fbx["nodes"], fbx["data"]

    report = []
    process(nodes, args.max, report)

    out = args.salida or os.path.splitext(args.fbx)[0] + f"_{args.max // 1024}k.fbx"
    buf = save_fbx(fbx, out)

    print(f"Texturas en {os.path.basename(args.fbx)}:")
    print("\n".join(report) if report else "  (no se encontraron texturas incrustadas)")
    print(f"\nArchivo: {mb(len(data))} → {mb(len(buf))}  ({100 - len(buf) * 100 // len(data)}% menos)")
    print(f"Guardado en: {out}")


if __name__ == "__main__":
    main()
