import http.server, threading, json, sys, os, tempfile, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
from editor_flow import check_editor

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
from cursorforge import archives, codec
from cursorforge.library import Library

(root / "build/screenshots").mkdir(exist_ok=True, parents=True)
webdir = root / "cursorforge-web"


class Site(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(webdir / "dist"), **kw)

    def end_headers(self):
        for h in json.loads((webdir / "vercel.json").read_text())["headers"][0][
            "headers"
        ]:
            self.send_header(h["key"], h["value"])
        super().end_headers()

    def log_message(self, *a):
        pass


with sync_playwright() as pw, tempfile.TemporaryDirectory() as td:
    browser = pw.chromium.launch(
        executable_path=os.environ.get("CHROMIUM_BIN"),
        args=["--disable-gpu", "--disable-dev-shm-usage"],
    )
    subprocess.run(
        ["glib-compile-schemas", "--targetdir", td, str(root / "tests/fixtures")],
        check=True,
    )
    env = dict(
        os.environ,
        HOME=td,
        XDG_CONFIG_HOME=td + "/.config",
        GSETTINGS_BACKEND="keyfile",
        GSETTINGS_SCHEMA_DIR=td,
        XDG_CURRENT_DESKTOP="X-Cinnamon",
    )
    for web in [True, False]:
        if web:
            server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Site)
            threading.Thread(target=server.serve_forever, daemon=True).start()
            url = "http://127.0.0.1:" + str(server.server_port)
        else:
            app = subprocess.Popen(
                [sys.executable, "-m", "cursorforge", "--sin-navegador"],
                cwd=root,
                env=env,
                text=True,
                stdout=subprocess.PIPE,
            )
            url = app.stdout.readline().strip()
        try:
            p = browser.new_page(viewport={"width": 1366, "height": 768})
            errors = []
            p.on("pageerror", lambda e: errors.append(str(e)))
            p.set_default_timeout(15000)
            p.goto(url)
            check_editor(p, root, web)
            assert not errors, errors
            items = archives.read_theme(
                (
                    root / "build" / ("web.tar.gz" if web else "linux.tar.gz")
                ).read_bytes()
            )
            seq = codec.samples(items["wait"])
            assert len(seq) == 8 and seq[2]["ms"] == 100
            assert items["pointer"] != Library().theme("Guante")["pointer"]
            if not web:
                path = next(Path(td).glob(".icons/CursorForge-*/cursors/wait"))
                assert path.read_bytes() == items["wait"]
            print("PASS", "Web" if web else "Linux", flush=True)
        except Exception:
            p.screenshot(path=str(root / "build" / "error.png"))
            print(p.locator("body").inner_text()[-600:], errors)
            raise
        finally:
            p.close()
            if web:
                server.shutdown()
            else:
                app.terminate()
    browser.close()
