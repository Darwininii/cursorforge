from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
import base64
from cursorforge.library import Library
from cursorforge import codec


class ReplaceTests(TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.lib = Library(Path(tmp.name))
        self.lib.desktop.read = lambda: ["CursorForge-Guante", 32]
        frame = dict(
            x=4,
            y=5,
            ms=120,
            rgba=base64.b64encode(bytes([60, 160, 120, 255]) * 4096).decode(),
        )
        self.changes = {"default": [frame]}

    def test_replace_installed_and_keep_other_names(self):
        name = "Guante"
        original = self.lib.theme(name)
        with self.assertRaises(ValueError):
            self.lib.modify(name, "Guante", self.changes, replace=True)
        self.lib.install(name)
        changed = self.lib.modify(name, "Guante", self.changes, replace=True)
        self.assertEqual(changed, name)
        self.assertEqual(len(self.lib.status()["themes"]), 10)
        self.assertEqual(self.lib.theme(name)["wait"], original["wait"])
        self.assertNotEqual(self.lib.theme(name)["default"], original["default"])
        self.assertEqual(
            (self.lib.destination(name) / "cursors/left_ptr").read_bytes(),
            self.lib.theme(name)["default"],
        )
        self.lib.desktop.read = lambda: ["Other", 32]
        self.lib.uninstall(name)
        self.lib.forget(name)
        self.assertEqual(self.lib.theme(name), original)

    def test_in_place_and_copy(self):
        key = self.lib.save("Un tema", self.lib.theme("Arco"), "Importado")
        self.lib.modify(key, "Ignorar", self.changes, replace=True)
        result = self.lib.status()["themes"]
        self.assertEqual(len(result), 11)
        self.assertEqual(result[-1]["id"], key)
        self.assertEqual(result[-1]["name"], "Un tema")
        self.assertEqual(codec.samples(self.lib.theme(key)["default"])[0]["x"], 4)
        copy = self.lib.modify(key, "Otro", self.changes)
        self.assertNotEqual(key, copy)
        self.assertEqual(len(self.lib.status()["themes"]), 12)

    def test_rollback(self):
        key = self.lib.save("Tema", self.lib.theme("Arco"), "Personal")
        self.lib.install(key)
        before = self.lib.theme(key)
        verify = self.lib._verify
        with patch.object(
            self.lib, "_verify", side_effect=[None, ValueError("simulated failure")]
        ):
            with self.assertRaises(ValueError):
                self.lib.modify(key, "Tema", self.changes, True)
        self.assertEqual(self.lib.theme(key), before)
        verify(key)
        extra = self.lib.destination(key) / "personal"
        extra.write_text("preserve")
        with self.assertRaises(ValueError):
            self.lib.modify(key, "Tema", self.changes, True)
        self.assertEqual(extra.read_text(), "preserve")
        self.assertEqual(self.lib.theme(key), before)
