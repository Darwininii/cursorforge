"""Xcursor 1.0. Only image chunks survive an import. Pixels are premultiplied BGRA."""

import base64
import struct
from typing import NamedTuple

IMAGE = 0xFFFD0002
SIZES = (16, 20, 22, 24, 28, 32, 36, 40, 48, 56, 64)
MAX_CURSOR = 8 * 1024**2


class Frame(NamedTuple):
    size: int
    w: int
    h: int
    x: int
    y: int
    delay: int
    pixels: bytes


def parse(blob):
    if len(blob) < 16 or len(blob) > MAX_CURSOR:
        raise ValueError("Tamaño de cursor no admitido.")
    magic, start, version, count = struct.unpack_from("<4s3I", blob)
    if (
        magic != b"Xcur"
        or version >> 16 > 1
        or not 16 <= start <= len(blob)
        or not 1 <= count <= 1024
        or start + count * 12 > len(blob)
    ):
        raise ValueError("La cabecera Xcursor es inválida.")
    out = []
    lengths = {}
    used = 0
    for i in range(count):
        t, size, pos = struct.unpack_from("<3I", blob, start + 12 * i)
        if t != IMAGE:
            continue
        if pos < start + count * 12 or pos + 36 > len(blob):
            raise ValueError("Tabla Xcursor inválida.")
        head, kind, n, ver, w, h, x, y, ms = struct.unpack_from("<9I", blob, pos)
        if (
            head < 36
            or kind != t
            or n != size
            or not 1 <= size <= 512
            or ver != 1
            or not 0 <= x < w <= 512
            or not 0 <= y < h <= 512
            or ms > 60000
        ):
            raise ValueError("Tamaño o punto activo fuera de los límites.")
        p = pos + head
        length = w * h * 4
        used += length + 48
        lengths[n] = lengths.get(n, 0) + 1
        if p + length > len(blob) or used + 16 > MAX_CURSOR or lengths[n] > 128:
            raise ValueError(
                "El cursor está incompleto o supera el límite de fotogramas."
            )
        out.append(Frame(n, w, h, x, y, ms, blob[p : p + length]))
    if not out:
        raise ValueError("El archivo no tiene imágenes Xcursor.")
    return out


def encode(frames):
    pos = 16 + 12 * len(frames)
    table = [struct.pack("<4s3I", b"Xcur", 16, 65536, len(frames))]
    chunks = []
    for f in frames:
        table.append(struct.pack("<3I", IMAGE, f.size, pos))
        chunks.extend((struct.pack("<9I", 36, IMAGE, f.size, 1, *f[1:6]), f.pixels))
        pos += 36 + len(f.pixels)
    return b"".join(table + chunks)


def samples(blob, size=64, first=False):
    frames = parse(blob)
    nearest = min((f.size for f in frames), key=lambda x: (abs(x - size), -x))
    result = []
    for f in frames:
        if f.size == nearest:
            result.append(
                dict(
                    w=f.w,
                    h=f.h,
                    x=f.x,
                    y=f.y,
                    ms=f.delay,
                    raw=base64.b64encode(f.pixels).decode(),
                )
            )
            if first:
                break
    return result


def compile_frames(seq):
    """The editor submits 64x64 straight RGBA. Scale with a box filter in premultiplied space."""
    if not isinstance(seq, list) or not 1 <= len(seq) <= 32:
        raise ValueError("Usa entre 1 y 32 fotogramas por cursor.")
    result = []
    for f in seq:
        x, y, delay = (f[k] for k in ("x", "y", "ms"))
        if not all(type(v) is int for v in [x, y, delay]) or not (
            0 <= x < 64 and 0 <= y < 64 and 20 <= delay <= 5000
        ):
            raise ValueError("Revisa el punto activo y la duración (20–5000 ms).")
        src = base64.b64decode(f["rgba"], validate=True)
        if len(src) != 64 * 64 * 4 or not any(src[3::4]):
            raise ValueError("Cada fotograma debe contener algún píxel visible.")
        bgra = bytearray()
        for r, g, b, a in struct.iter_unpack("4B", src):
            bgra.extend(
                ((b * a + 127) // 255, (g * a + 127) // 255, (r * a + 127) // 255, a)
            )
        for s in SIZES:
            if s == 64:
                buf = bytes(bgra)
            else:
                cuts = [round(i * 64 / s) for i in range(s + 1)]
                ranges = list(zip(cuts, cuts[1:]))
                buf = bytearray()
                for y0, y1 in ranges:
                    for x0, x1 in ranges:
                        v0 = v1 = v2 = v3 = 0
                        area = (x1 - x0) * (y1 - y0)
                        for j in range(y0, y1):
                            for p in range((j * 64 + x0) * 4, (j * 64 + x1) * 4, 4):
                                v0 += bgra[p]
                                v1 += bgra[p + 1]
                                v2 += bgra[p + 2]
                                v3 += bgra[p + 3]
                        buf.extend(
                            (
                                (v0 + area // 2) // area,
                                (v1 + area // 2) // area,
                                (v2 + area // 2) // area,
                                (v3 + area // 2) // area,
                            )
                        )
            result.append(
                Frame(
                    s,
                    s,
                    s,
                    int((x + 0.5) * s / 64),
                    int((y + 0.5) * s / 64),
                    delay if len(seq) > 1 else 0,
                    bytes(buf),
                )
            )
    return encode(sorted(result, key=lambda f: f.size))
