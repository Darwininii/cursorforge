import os
import ast
import subprocess

SCHEMAS = {
    "Cinnamon": "org.cinnamon.desktop.interface",
    "GNOME": "org.gnome.desktop.interface",
    "MATE": "org.mate.peripherals-mouse",
}


def run(*args):
    proc = subprocess.run(
        args,
        capture_output=True,
        text=True,
        timeout=5,
        env={**os.environ, "LC_ALL": "C.UTF-8"},
    )
    if proc.returncode:
        raise ValueError(
            "El escritorio rechazó el ajuste. Revisa la sesión o usa la selección manual."
        )
    return proc.stdout.rstrip("\n")


class Desktop:
    def __init__(self):
        env = os.environ.get("XDG_CURRENT_DESKTOP") or os.environ.get(
            "DESKTOP_SESSION", ""
        )
        self.name = next(
            (
                s
                for s in ("Cinnamon", "Xfce", "MATE", "GNOME", "KDE")
                if s.lower() in env.lower()
            ),
            "Manual",
        )
        self.schema = SCHEMAS.get(self.name)
        self.xfce = ("xfconf-query", "-c", "xsettings", "-p")
        self.fields = ["/Gtk/CursorThemeName", "/Gtk/CursorThemeSize"]

    def read(self):
        try:
            if self.schema:
                theme = ast.literal_eval(
                    run("gsettings", "get", self.schema, "cursor-theme")
                )
                return [theme, int(run("gsettings", "get", self.schema, "cursor-size"))]
            if self.name == "Xfce":
                return [
                    run(*self.xfce, self.fields[0]),
                    int(run(*self.xfce, self.fields[1])),
                ]
        except (ValueError, SyntaxError, OSError, subprocess.TimeoutExpired):
            pass
        return None

    def _set(self, theme, size):
        if self.schema:
            for k, v in [("cursor-size", str(size)), ("cursor-theme", repr(theme))]:
                run("gsettings", "set", self.schema, k, v)
        elif self.name == "Xfce":
            run(*self.xfce, self.fields[1], "-s", str(size))
            run(*self.xfce, self.fields[0], "-s", theme)
        else:
            raise ValueError("Selecciona el tema manualmente en tu escritorio.")

    def apply(self, theme, size):
        old = self.read()
        if old is None:
            raise ValueError("No hay una sesión compatible. Usa la instalación manual.")
        if self.schema and not all(
            run("gsettings", "writable", self.schema, k) == "true"
            for k in ["cursor-size", "cursor-theme"]
        ):
            raise ValueError("La sesión no permite cambiar estos ajustes.")
        try:
            self._set(theme, size)
            if self.read() != [theme, size]:
                raise ValueError("No se confirmó la selección.")
        except Exception:
            self._set(*old)
            raise
