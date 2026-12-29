import base64, io, json, os, stat, tempfile, threading, unittest, urllib.request, zipfile
from pathlib import Path
from unittest.mock import patch
from cursorforge import archives, codec
from cursorforge.desktop import Desktop
from cursorforge.library import CAT, Library, read_asset
from cursorforge.__main__ import Server


class FakeDesktop:
    name = "Cinnamon"

    def __init__(self):
        self.selection = ["Kenney-Retro", 24]

    def read(self):
        return self.selection

    def apply(self, name, size):
        self.selection = [name, size]


class Tests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.lib = Library(Path(self.temp.name))
        self.lib.desktop = FakeDesktop()

    def test_xcursor(self):
        checked = set()
        self.assertEqual(len(CAT), 10)
        for name, keys in CAT.items():
            self.assertEqual(len(self.lib.detail(name)["mapping"]), 45)
            self.assertEqual(len(codec.samples(read_asset(keys["wait"]))), 8)
            for asset in keys.values():
                if asset in checked:
                    continue
                checked.add(asset)
                data = read_asset(asset)
                frames = codec.parse(data)
                self.assertEqual(codec.encode(frames), data)
                self.assertEqual(sorted(set(f.size for f in frames)), list(codec.SIZES))

    def test_vector_upgrade(self):
        from cursorforge.library import LEGACY
        import hashlib

        self.lib.install("Guante")
        root = self.lib.destination("Guante")
        warning = root / "cursors/warning"
        placeholder = b"previous build"
        warning.write_bytes(placeholder)
        with patch.dict(LEGACY, {"alerta": hashlib.sha256(placeholder).hexdigest()}):
            self.assertTrue(self.lib.outdated("Guante"))
            extra = root / "personal.txt"
            extra.write_text("mine")
            with self.assertRaises(ValueError):
                self.lib.install("Guante")
            self.assertEqual(extra.read_text(), "mine")
            extra.unlink()
            self.lib.install("Guante")
            self.assertFalse(self.lib.outdated("Guante"))
            self.assertEqual(warning.read_bytes(), read_asset("alerta"))

    def test_new_vectors(self):
        from cursorforge.library import LEGACY
        import hashlib

        self.assertEqual(len(LEGACY), 11)
        for asset, previous in LEGACY.items():
            self.assertNotEqual(hashlib.sha256(read_asset(asset)).hexdigest(), previous)
        for asset in ("alerta", "arco", "config", "pico"):
            for f in codec.parse(read_asset(asset)):
                self.assertGreater(f.pixels[(f.y * f.w + f.x) * 4 + 3], 127)
        for f in codec.parse(read_asset("alerta")):
            self.assertFalse(
                any(
                    f.pixels[i * 4 + 3] > 10
                    for i in range(f.w * f.h)
                    if i % f.w < f.w // 8
                )
            )

    def test_edit_preserves_other_roles(self):
        frame = dict(
            x=17,
            y=23,
            ms=150,
            rgba=base64.b64encode(bytes([128, 64, 0, 128]) * 4096).decode(),
        )
        key = self.lib.modify(
            "Mano", "Prueba", {"pointer": [frame, {**frame, "ms": 250}]}
        )
        items = self.lib.theme(key)
        self.assertEqual(items["pointer"], items["hand2"])
        self.assertEqual(items["left_ptr"], self.lib.theme("Mano")["left_ptr"])
        f = codec.samples(items["pointer"])
        self.assertEqual([a["ms"] for a in f], [150, 250])
        self.assertEqual(f[0]["x"], 17)
        self.assertEqual(base64.b64decode(f[0]["raw"])[:4], bytes([0, 32, 64, 128]))
        self.lib.install(key)
        with self.assertRaises(ValueError):
            self.lib.forget(key)
        self.lib.uninstall(key)
        self.lib.forget(key)
        self.assertFalse(self.lib.entry(key).exists())

    def test_restore_and_uninstall(self):
        for name in CAT:
            self.lib.apply(name, 36)
            self.assertTrue(self.lib.installed(name))
            with self.assertRaises(ValueError):
                self.lib.uninstall(name)
        self.lib.restore()
        self.assertEqual(self.lib.desktop.read(), ["Kenney-Retro", 24])
        for name in CAT:
            self.lib.uninstall(name)

    def test_preserve_user_files(self):
        d = self.lib.destination("Retro")
        d.mkdir(parents=True)
        with self.assertRaises(ValueError):
            self.lib.install("Retro")
        d.rmdir()
        self.lib.install("Retro")
        (d / "extra.txt").write_text("datos")
        with self.assertRaises(ValueError):
            self.lib.uninstall("Retro")
        self.assertEqual((d / "extra.txt").read_text(), "datos")

    def test_export(self):
        theme = self.lib.theme("Espada")
        self.assertEqual(archives.read_theme(archives.export("CF", theme)), theme)

    def test_zip(self):
        raw = io.BytesIO()
        with zipfile.ZipFile(raw, "w") as z:
            z.writestr("MiTema/cursors/left_ptr", read_asset("pointer_e"))
            z.writestr("MiTema/autorun.sh", "ignored")
        self.assertEqual(
            archives.read_theme(raw.getvalue())["default"], read_asset("pointer_e")
        )

    def test_reject_unsafe_input(self):
        for path, link in [
            ("../cursors/default", None),
            ("cursors/default", "../../secret"),
            ("cursors/default", "default"),
            ("cursors/default", None),
        ]:
            raw = io.BytesIO()
            with zipfile.ZipFile(raw, "w") as z:
                f = zipfile.ZipInfo(path)
                if link:
                    f.external_attr = (stat.S_IFLNK | 0o777) << 16
                z.writestr(f, link or b"Xcur")
            with self.assertRaises(ValueError):
                archives.read_theme(raw.getvalue())
        with self.assertRaises(ValueError):
            self.lib.install("../outside")

    def test_desktop_detection(self):
        for name in ["Cinnamon", "MATE", "GNOME", "Xfce", "KDE"]:
            with patch.dict(os.environ, XDG_CURRENT_DESKTOP="X-" + name):
                d = Desktop()
                self.assertEqual(d.name, name)
                if name == "KDE":
                    self.assertIsNone(d.read())
                else:
                    with patch(
                        "cursorforge.desktop.run",
                        side_effect=["Retro" if name == "Xfce" else "'Retro'", "24"],
                    ):
                        self.assertEqual(d.read(), ["Retro", 24])

    def test_reject_foreign_sites(self):
        with Server(self.lib) as server:
            t = threading.Thread(target=server.handle_request)
            t.start()
            request = urllib.request.Request(
                server.origin + "/api",
                data=b"{}",
                headers={
                    "Origin": "https://example.org",
                    "X-CursorForge": server.secret,
                },
            )
            with self.assertRaises(urllib.error.HTTPError) as e:
                urllib.request.urlopen(request)
            self.assertEqual(e.exception.code, 403)
            t.join()


if __name__ == "__main__":
    unittest.main()
