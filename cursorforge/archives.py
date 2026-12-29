"""Read archives as data, never unpack them onto disk."""

import io
import stat
import re
import lzma
import zlib
import bz2
import tarfile
import zipfile
from pathlib import PurePosixPath
from .codec import parse, encode, MAX_CURSOR

MAX_UPLOAD = 32 * 1024**2
LIMIT = 96 * 1024**2
SAFE = re.compile(r"[A-Za-z0-9_+.-]{1,120}")
BAD = "Usa un ZIP o TAR (.gz, .xz, .bz2) con un solo tema Xcursor."


def valid(key):
    return (
        bool(SAFE.fullmatch(key))
        and not key.startswith(".")
        and key not in ("__proto__", "constructor", "prototype")
    )


def unpack_tar(blob):
    if blob.startswith(b"\xfd7zXZ"):
        decoder = lzma.LZMADecompressor(memlimit=96 * 1024**2)
    elif blob.startswith(b"\x1f\x8b"):
        decoder = zlib.decompressobj(31)
    elif blob.startswith(b"BZh"):
        decoder = bz2.BZ2Decompressor()
    else:
        return blob
    out = decoder.decompress(blob, LIMIT + 1)
    if len(out) > LIMIT or not decoder.eof:
        raise ValueError("Archivo incompleto o demasiado grande.")
    return out


def entries(blob):
    if blob.startswith(b"PK"):
        with zipfile.ZipFile(io.BytesIO(blob)) as z:
            if len(z.filelist) > 2048 or sum(f.file_size for f in z.filelist) > LIMIT:
                raise ValueError("El ZIP tiene más de 2048 entradas o 96 MiB.")
            for f in z.filelist:
                if f.is_dir():
                    continue
                if (
                    f.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED)
                    or f.flag_bits & 1
                ):
                    raise ValueError(
                        "Usa un ZIP sin contraseña y con compresión estándar."
                    )
                yield f.filename, f.file_size, stat.S_ISLNK(
                    f.external_attr >> 16
                ), lambda: z.read(f)
    else:
        with tarfile.open(fileobj=io.BytesIO(unpack_tar(blob)), mode="r:") as tf:
            for i, f in enumerate(tf):
                if i >= 2048:
                    raise ValueError("Demasiadas entradas.")
                if f.issym() or f.islnk():
                    yield f.name, 0, True, lambda: f.linkname.encode()
                elif f.isfile() and not f.sparse:
                    yield f.name, f.size, False, lambda: tf.extractfile(f).read(
                        MAX_CURSOR + 1
                    )
                elif not f.isdir():
                    raise ValueError("Tipo de archivo no admitido.")


def read_theme(blob):
    if len(blob) > MAX_UPLOAD:
        raise ValueError("El archivo supera 32 MiB.")
    try:
        return _read(blob)
    except (
        OSError,
        EOFError,
        tarfile.TarError,
        zipfile.BadZipFile,
        lzma.LZMAError,
        zlib.error,
        RuntimeError,
        NotImplementedError,
    ) as exc:
        raise ValueError(BAD) from exc


def _read(blob):
    roots = set()
    items = {}
    aliases = {}
    verified = {}
    total = 0
    for path, length, link, read in entries(blob):
        p = PurePosixPath(path)
        if p.is_absolute() or ".." in p.parts or "\\" in path:
            raise ValueError("Hay una ruta insegura dentro del paquete.")
        if (
            p.parent.name != "cursors"
            or p.name.startswith(".")
            or "__MACOSX" in p.parts
        ):
            continue
        roots.add(p.parent)
        key = p.name
        if len(roots) > 1 or not valid(key) or key in items or key in aliases:
            raise ValueError(BAD)
        if length > MAX_CURSOR or length < 0:
            raise ValueError("Un cursor supera los 8 MiB.")
        raw = read()
        if link:
            target = PurePosixPath(raw.decode())
            if target.parent not in (PurePosixPath("."), p.parent) or not valid(
                target.name
            ):
                raise ValueError("Un enlace sale del directorio de cursores.")
            aliases[key] = target.name
        else:
            if raw not in verified:
                clean = encode(parse(raw))
                total += len(clean)
                if total > 28 * 1024**2:
                    raise ValueError("El tema supera 28 MiB de imágenes únicas.")
                verified[raw] = clean
            items[key] = verified[raw]
    for k, target in aliases.items():
        seen = set()
        while target in aliases:
            if target in seen:
                raise ValueError("Enlaces circulares.")
            seen.add(target)
            target = aliases[target]
        if target not in items:
            raise ValueError("Falta un cursor enlazado.")
        items[k] = items[target]
    main = next(
        (
            items[k]
            for k in ("default", "left_ptr", "arrow", "top_left_arrow")
            if k in items
        ),
        None,
    )
    if not main:
        raise ValueError("Falta cursors/left_ptr o cursors/default. " + BAD)
    for k in ("default", "left_ptr", "arrow"):
        items.setdefault(k, main)
    if len(items) > 512:
        raise ValueError("Demasiados nombres de cursor.")
    return items


def files(name, items):
    yield "index.theme", (
        "[Icon Theme]\nName=" + name + "\nComment=CursorForge\nInherits=Adwaita\n"
    ).encode()
    unique = {}
    for k, content in items.items():
        if not valid(k):
            raise ValueError("Nombre inválido.")
        yield "cursors/" + k, unique.get(content, content)
        unique.setdefault(content, k)


def export(name, items):
    out = io.BytesIO()
    with tarfile.open(fileobj=out, mode="w:gz") as tf:
        for path, value in files(name, items):
            info = tarfile.TarInfo(name + "/" + path)
            if isinstance(value, str):
                info.type = tarfile.SYMTYPE
                info.linkname = value
                tf.addfile(info)
            else:
                info.size = len(value)
                tf.addfile(info, io.BytesIO(value))
    return out.getvalue()
