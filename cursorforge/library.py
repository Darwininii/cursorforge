from pathlib import Path
from contextlib import contextmanager
import functools
import hashlib
import json
import os
import re
import secrets
import shutil
import tempfile
from . import codec, archives
from .desktop import Desktop

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
CAT = json.loads((ASSETS / "catalog.json").read_text())["map"]
LEGACY = json.loads((ASSETS / "legacy.json").read_text())
LABELS = {"Clasico": "Clásico", "SciFi": "Sci-Fi", "Fina": "Mano fina"}
REFERENCE = CAT["Retro"]
GROUPS = {}
for alias, asset in REFERENCE.items():
    GROUPS.setdefault(asset, []).append(alias)
ALIASES = {g[0]: g for g in GROUPS.values()}
DEFAULT_ROLES = list(ALIASES)
DEFAULT_ROLES.remove("cross")
DEFAULT_ROLES.append("crosshair")
ALIASES["crosshair"] = ALIASES.pop("cross")
MARK = ".cursorforge"


def system_name(key):
    return "CursorForge-" + key


@functools.lru_cache(maxsize=100)
def read_asset(name):
    return (ASSETS / "xcursors" / name).read_bytes()


def title(text):
    if (
        not isinstance(text, str)
        or not re.fullmatch(r"[\w .()+-]{1,48}", text.strip())
        or not text.strip(". ")
    ):
        raise ValueError(
            "Nombre de 1 a 48 caracteres. Usa letras, números, espacios o guiones."
        )
    return text.strip()


def write_json(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", dir=path.parent, delete=False) as f:
        json.dump(obj, f)
    os.replace(f.name, path)


@contextmanager
def publish_directory(staged, dest):
    """Publish within one filesystem. Keep the old directory until both writes succeed."""
    backup = dest.with_name("." + dest.name + "-" + secrets.token_hex(8))
    existed = os.path.lexists(dest)
    if existed:
        dest.rename(backup)
    try:
        staged.rename(dest)
        try:
            yield
        except BaseException:
            dest.rename(staged)
            raise
    except BaseException:
        if existed:
            backup.rename(dest)
        raise
    if existed:
        shutil.rmtree(backup, ignore_errors=True)


class Library:
    def __init__(self, home=None):
        self.home = home or Path.home()
        self.icons = self.home / ".icons"
        self.base = self.home / ".local/share/cursorforge"
        self.themes = self.base / "themes"
        self.desktop = Desktop()
        self.prefs = self.base / ("previous-" + self.desktop.name + ".json")

    def entry(self, key):
        if not isinstance(key, str) or not re.fullmatch("p[0-9a-f]{16}", key):
            raise ValueError("Identificador de paquete inválido.")
        return self.themes / key

    def location(self, key):
        if key in CAT:
            return self.themes / ("custom-" + key)
        return self.entry(key)

    def theme(self, key):
        if key in CAT and not self.location(key).exists():
            return {k: read_asset(v) for k, v in CAT[key].items()}
        return archives.read_theme((self.location(key) / "theme.tar.gz").read_bytes())

    def destination(self, key):
        if key not in CAT:
            self.entry(key)
        return self.icons / system_name(key)

    def installed(self, key):
        d = self.destination(key)
        m = d / MARK
        return (
            not d.is_symlink()
            and not m.is_symlink()
            and m.is_file()
            and m.read_bytes() == b"CursorForge 3"
        )

    def outdated(self, key):
        if key not in CAT or self.location(key).exists() or not self.installed(key):
            return False
        cursors = self.destination(key) / "cursors"
        marker = cursors / "warning"
        if cursors.is_symlink() or not marker.is_file():
            return False
        return (
            marker.stat().st_size < 200000
            and hashlib.sha256(marker.read_bytes()).hexdigest() == LEGACY["alerta"]
        )

    def status(self):
        current = self.desktop.read()
        packages = []
        for key in CAT:
            custom = self.location(key).exists()
            icon = codec.samples(
                (
                    self.theme(key)["default"]
                    if custom
                    else read_asset(CAT[key]["default"])
                ),
                32,
                True,
            )[0]
            packages.append(
                dict(
                    id=key,
                    name=LABELS.get(key, key),
                    kind="Personal" if custom else "Kenney",
                    icon=icon,
                )
            )
        for path in sorted(self.themes.glob("p*/info.json"), reverse=True):
            if path.parent.is_symlink() or path.is_symlink():
                continue
            try:
                key = path.parent.name
                self.entry(key)
                meta = json.loads(path.read_text())
                packages.append(
                    dict(
                        id=key,
                        name=title(meta["name"]),
                        kind=meta["kind"],
                        icon=meta["icon"],
                    )
                )
            except (ValueError, KeyError, OSError):
                continue
        for t in packages:
            t["installed"] = self.installed(t["id"])
            t["update"] = self.outdated(t["id"])
            t["active"] = current is not None and current[0] == system_name(t["id"])
        return dict(
            themes=packages,
            sizes=codec.SIZES,
            desktop=self.desktop.name,
            current=current,
            restore=current is not None and self.prefs.is_file(),
        )

    def detail(self, key):
        items = self.theme(key)
        seen = {}
        data = []
        mapping = {}
        budget = 0
        for role, aliases in ALIASES.items():
            source = next((items[x] for x in aliases if x in items), None)
            if source is None:
                continue
            if source not in seen:
                frames = codec.samples(source)
                budget += sum(len(f["raw"]) for f in frames)
                if budget > 32 * 1024**2:
                    raise ValueError(
                        "El paquete es demasiado grande para la vista previa."
                    )
                seen[source] = len(data)
                data.append(frames)
            mapping[role] = seen[source]
        return dict(mapping=mapping, data=data)

    def save(self, name, items, kind):
        name = title(name)
        if any(
            t["name"].casefold() == name.casefold() for t in self.status()["themes"]
        ):
            raise ValueError("Ya existe un tema con ese nombre. Elige otro.")
        key = "p" + secrets.token_hex(8)
        blob = archives.export(system_name(key), items)
        archives.read_theme(blob)
        self.themes.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=self.themes) as tmp:
            folder = Path(tmp) / "new"
            folder.mkdir()
            (folder / "theme.tar.gz").write_bytes(blob)
            write_json(
                folder / "info.json",
                dict(
                    name=name,
                    kind=kind,
                    icon=codec.samples(items["default"], 32, True)[0],
                ),
            )
            folder.rename(self.entry(key))
        return key

    def _replace(self, key, items):
        dest = self.location(key)
        installed = self.installed(key)
        if os.path.lexists(self.destination(key)) and not installed:
            raise ValueError("La carpeta instalada no pertenece a CursorForge.")
        if installed:
            self._verify(key)
        if os.path.lexists(dest):
            names = {"info.json", "theme.tar.gz"}
            if (
                dest.is_symlink()
                or not dest.is_dir()
                or {p.name for p in dest.iterdir()} != names
                or any(p.is_symlink() or not p.is_file() for p in dest.iterdir())
            ):
                raise ValueError(
                    "La carpeta del tema contiene cambios externos. Se conservó."
                )
            meta = json.loads((dest / "info.json").read_text())
        elif key in CAT and installed:
            meta = {"name": LABELS.get(key, key), "kind": "Personal"}
        else:
            raise ValueError("Guarda una copia del tema original.")
        blob = archives.export(system_name(key), items)
        checked = archives.read_theme(blob)
        meta["icon"] = codec.samples(checked["default"], 32, True)[0]
        self.themes.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=self.themes) as tmp:
            staged = Path(tmp) / "library"
            staged.mkdir()
            (staged / "theme.tar.gz").write_bytes(blob)
            write_json(staged / "info.json", meta)
            if installed:
                with tempfile.TemporaryDirectory(dir=self.icons) as local:
                    new = Path(local) / "desktop"
                    self._write_install(new, key, checked)
                    with publish_directory(staged, dest), publish_directory(
                        new, self.destination(key)
                    ):
                        self._verify(key)
            else:
                with publish_directory(staged, dest):
                    pass
        return key

    def modify(self, key, name, changes, replace=False):
        if (
            not isinstance(changes, dict)
            or not changes
            or any(k not in ALIASES for k in changes)
        ):
            raise ValueError("No hay cambios válidos.")
        if sum(len(s) for s in changes.values()) > 96:
            raise ValueError("Máximo 96 fotogramas modificados por guardado.")
        items = self.theme(key)
        for role, seq in changes.items():
            cursor = codec.compile_frames(seq)
            for k in ALIASES[role]:
                items[k] = cursor
        if replace is True:
            return self._replace(key, items)
        return self.save(name, items, "Personal")

    def install(self, key):
        dest = self.destination(key)
        upgrading = self.outdated(key)
        if upgrading:
            self._verify(key)
        elif self.installed(key):
            return
        elif os.path.lexists(dest):
            raise ValueError("Se conservó una carpeta existente con el mismo nombre.")
        items = self.theme(key)
        self.icons.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=self.icons) as tmp:
            folder = Path(tmp) / "new"
            self._write_install(folder, key, items)
            with publish_directory(folder, dest):
                pass

    def _write_install(self, folder, key, items):
        (folder / "cursors").mkdir(parents=True)
        for rel, value in archives.files(system_name(key), items):
            if isinstance(value, str):
                (folder / rel).symlink_to(value)
            else:
                (folder / rel).write_bytes(value)
        (folder / MARK).write_bytes(b"CursorForge 3")

    def apply(self, key, size):
        if type(size) != int or size not in codec.SIZES:
            raise ValueError("Tamaño inválido.")
        prev = self.desktop.read()
        if prev is None:
            raise ValueError("Selecciona el tema desde los ajustes de tu escritorio.")
        self.install(key)
        if not prev[0].startswith("CursorForge-"):
            write_json(self.prefs, prev)
        self.desktop.apply(system_name(key), size)

    def restore(self):
        theme, size = json.loads(self.prefs.read_text())
        if not isinstance(theme, str) or type(size) != int:
            raise ValueError("Ajuste anterior inválido.")
        self.desktop.apply(theme, size)

    def uninstall(self, key, manual=False):
        dest = self.destination(key)
        old = self.desktop.read()
        if (
            not self.installed(key)
            or (old is None and not manual)
            or (old and old[0] == system_name(key))
        ):
            raise ValueError("Cambia de tema antes de desinstalarlo.")
        self._verify(key)
        shutil.rmtree(dest)

    def _verify(self, key):
        dest = self.destination(key)
        expected = dict(archives.files(system_name(key), self.theme(key)))
        expected[MARK] = b"CursorForge 3"
        error = "Hay archivos modificados en el tema. Se conservaron."
        if (dest / "cursors").is_symlink() or {
            p.relative_to(dest).as_posix() for p in dest.rglob("*")
        } != set(expected) | {"cursors"}:
            raise ValueError(error)
        for path, value in expected.items():
            f = dest / path
            if isinstance(value, str):
                if not f.is_symlink() or os.readlink(f) != value:
                    raise ValueError(error)
            elif f.is_symlink() or not f.is_file():
                raise ValueError(error)
            else:
                content = f.read_bytes()
                if content != value:
                    asset = CAT.get(key, {}).get(f.name)
                    if hashlib.sha256(content).hexdigest() != LEGACY.get(asset):
                        raise ValueError(error)

    def forget(self, key):
        d = self.location(key)
        if (
            d.is_symlink()
            or os.path.lexists(self.destination(key))
            or {p.name for p in d.iterdir()} != {"info.json", "theme.tar.gz"}
        ):
            raise ValueError(
                "Desinstala el tema o comprueba si tiene archivos adicionales."
            )
        for f in d.iterdir():
            if f.is_symlink() or not f.is_file():
                raise ValueError("Archivos inesperados.")
        shutil.rmtree(d)
