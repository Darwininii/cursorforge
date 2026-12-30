import argparse
import json
import mimetypes
import os
import secrets
import sys
import threading
import time
import webbrowser
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from . import __version__, archives
from .library import Library, ROOT, system_name

WEB = ROOT / "dist"


class Server(ThreadingHTTPServer):
    daemon_threads = False

    def __init__(self, lib):
        super().__init__(("127.0.0.1", 0), Request)
        self.origin = f"http://127.0.0.1:{self.server_port}"
        self.secret = secrets.token_urlsafe(32)
        self.lib = lib
        self.lock = threading.Lock()
        self.done = False
        self.timeout = 1
        self.last = time.monotonic()
        self.static = {
            "/" + p.relative_to(WEB).as_posix(): p
            for p in WEB.rglob("*")
            if p.is_file() and not p.is_symlink()
        }
        self.static["/"] = WEB / "index.html"


class Request(BaseHTTPRequestHandler):
    timeout = 6

    def log_message(self, *args):
        pass

    def valid(self):
        return "http://" + self.headers.get("Host", "") == self.server.origin

    def reply(self, body, kind="application/json", status=200):
        if not isinstance(body, bytes):
            body = json.dumps(body).encode()
        self.send_response(status)
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'",
        )
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        p = self.server.static.get(self.path)
        if not self.valid() or not p:
            return self.send_error(404)
        self.reply(
            p.read_bytes(),
            mimetypes.guess_type(p.name)[0] or "application/octet-stream",
        )

    def do_POST(self):
        s = self.server
        if (
            not self.valid()
            or self.headers.get("Origin") != s.origin
            or not secrets.compare_digest(
                self.headers.get("X-CursorForge", "").encode(), s.secret.encode()
            )
        ):
            return self.send_error(403)
        try:
            url = urllib.parse.urlsplit(self.path)
            n = int(self.headers["Content-Length"])
            if (
                not 0
                < n
                <= (archives.MAX_UPLOAD if url.path == "/import" else 4 * 1024**2)
            ):
                raise ValueError("Archivo o solicitud demasiado grande.")
            body = self.rfile.read(n)
            with s.lock:
                s.last = time.monotonic()
                lib = s.lib
                chosen = None
                if url.path == "/import":
                    name = urllib.parse.parse_qs(url.query)["name"][0]
                    chosen = lib.save(name, archives.read_theme(body), "Importado")
                elif self.path == "/api":
                    args = json.loads(body)
                    op = args["op"]
                    k = args.get("id", "")
                    if op == "detail":
                        return self.reply(lib.detail(k))
                    elif op == "export":
                        return self.reply(
                            archives.export(system_name(k), lib.theme(k)),
                            "application/gzip",
                        )
                    elif op == "save":
                        chosen = lib.modify(
                            k,
                            args["name"],
                            args["changes"],
                            replace=args.get("replace") is True,
                        )
                    elif op == "install":
                        lib.install(k)
                    elif op == "apply":
                        lib.apply(k, args["size"])
                    elif op == "restore":
                        lib.restore()
                    elif op == "uninstall":
                        lib.uninstall(k, args.get("manual") is True)
                    elif op == "forget":
                        lib.forget(k)
                    elif op == "quit":
                        s.done = True
                    elif op != "status":
                        raise ValueError("Operación inválida.")
                else:
                    return self.send_error(404)
                self.reply(dict(**lib.status(), chosen=chosen, version=__version__))
        except ValueError as e:
            self.reply({"error": str(e)[:220]}, status=400)
        except Exception as e:
            print("Operación rechazada:", type(e).__name__, file=sys.stderr)
            self.reply(
                {
                    "error": "No se completó la operación. Revisa el paquete, la sesión y tus permisos."
                },
                status=400,
            )


def main():
    cli = argparse.ArgumentParser(description="CursorForge · Gestor local de punteros")
    cli.add_argument("--sin-navegador", action="store_true")
    cli.add_argument("--version", action="version", version=__version__)
    args = cli.parse_args()
    if os.geteuid() == 0:
        sys.exit("Inicia CursorForge con tu usuario, sin sudo.")
    if not (WEB / "index.html").is_file():
        sys.exit("Ejecuta npm ci y npm run build antes del primer uso.")
    with Server(Library()) as srv:
        url = srv.origin + "/#" + srv.secret
        print(url, flush=True)
        if not args.sin_navegador:
            threading.Thread(target=webbrowser.open, args=(url,), daemon=True).start()
        try:
            while not srv.done and time.monotonic() - srv.last < 4 * 3600:
                srv.handle_request()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
