import os, subprocess, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path.cwd() / "build" / "screenshots"
out.mkdir(parents=True, exist_ok=True)
root = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as td:
    subprocess.run(
        ["glib-compile-schemas", "--targetdir", td, str(root / "tests" / "fixtures")],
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
    app = subprocess.Popen(
        ["/usr/bin/python3", "-m", "cursorforge", "--sin-navegador"],
        cwd=root,
        stdout=subprocess.PIPE,
        text=True,
        env=env,
    )
    try:
        url = app.stdout.readline().strip()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path=os.environ.get("CHROMIUM_BIN"),
                args=[
                    "--disable-gpu",
                    "--disable-dev-shm-usage",
                    "--disable-extensions",
                ],
            )
            p = browser.new_page(viewport={"width": 1366, "height": 768})
            p.on("pageerror", lambda e: print(e, flush=True))
            p.on(
                "console", lambda e: print(e.text[:200]) if e.type == "error" else None
            )
            p.on("dialog", lambda d: d.accept())
            p.set_default_timeout(12000)
            p.goto(url)

            def click(x):
                p.get_by_text(x, exact=True).first.click()

            def shot(n):
                p.wait_for_timeout(410)
                p.screenshot(path=str(out / (n + ".png")))

            p.wait_for_selector(".tile")
            shot("biblioteca")
            click("Guante")
            p.get_by_title("Editar Puntero", exact=True).click()
            p.get_by_label("Reemplazar Sombra").wait_for()
            assert p.locator(".replace").count() == 3
            shot("editor")

            def canvas():
                return p.locator("canvas").evaluate("c=>c.toDataURL()")

            original = canvas()
            p.get_by_label("Reemplazar Blanco").fill("#efb455")
            p.get_by_label("Reemplazar Sombra").fill("#9b5221")
            p.get_by_label("Todo el tema").check()
            click("Aplicar colores")
            p.wait_for_function(
                "u=>document.querySelector('canvas').toDataURL()!==u", arg=original
            )
            updated = canvas()
            shot("palette")
            p.keyboard.press("Control+z")
            p.wait_for_function(
                "u=>document.querySelector('canvas').toDataURL()===u", arg=original
            )
            p.keyboard.press("Control+Shift+z")
            p.wait_for_function(
                "u=>document.querySelector('canvas').toDataURL()===u", arg=updated
            )
            click("Restablecer")
            p.wait_for_function(
                "u=>document.querySelector('canvas').toDataURL()===u", arg=original
            )
            p.locator(".rolePicker>button").click()
            option = p.get_by_role("option", name="Cargando", exact=True)
            assert p.locator(".roleList img").count() == 45
            frame = option.locator("img").get_attribute("src")
            p.wait_for_function(
                "u=>document.querySelectorAll('.roleList img')[4].src!==u", arg=frame
            )
            shot("menu")
            option.click()
            assert p.locator(".frames button").count() == 8
            assert p.get_by_text("Restablecer", exact=True).is_enabled()
            click("Guardar como tema")
            click("Guardar copia")
            p.wait_for_selector('h1:text("Guante copia")', timeout=45000)
            click("Espada")
            p.get_by_title("Editar Puntero", exact=True).click()
            p.get_by_label("Reemplazar Sombra").wait_for()
            click("Mano fina")
            p.wait_for_selector(".tile")
            p.get_by_title("Editar Arrastrar", exact=True).click()
            p.get_by_label("Reemplazar Blanco").wait_for()
            assert p.locator(".replace").count() == 2
            shot("mano")
            before_stroke = canvas()
            p.locator("canvas").click(position={"x": 30, "y": 30})
            p.wait_for_function(
                "u=>document.querySelector('canvas').toDataURL()!==u", arg=before_stroke
            )
            p.keyboard.press("Control+z")
            p.wait_for_function(
                "u=>document.querySelector('canvas').toDataURL()===u", arg=before_stroke
            )
            p.keyboard.press("Control+y")
            p.wait_for_function(
                "u=>document.querySelector('canvas').toDataURL()!==u", arg=before_stroke
            )
            p.get_by_title("Duplicar").click()
            click("Guardar como tema")
            click("Guardar copia")
            p.wait_for_selector('h1:text("Mano fina copia")')
            click("Instalar y usar")
            p.wait_for_selector('button:text("En uso")')
            with p.expect_download() as ev:
                p.get_by_title("Exportar tema guardado").click()
            ev.value.save_as(td + "/Copia.tar.gz")
            click("Restaurar anterior")
            p.wait_for_selector('button:text("Aplicar")')
            p.get_by_title("Desinstalar", exact=True).click()
            p.wait_for_selector('button:text("Instalar y usar")')
            click("Importar tema")
            p.locator("dialog input[type=file]").set_input_files(td + "/Copia.tar.gz")
            click("Añadir a mi biblioteca")
            p.wait_for_selector('h1:text-is("Copia")')
            click("Míos")
            assert p.locator(".theme").count() == 3
            assert p.locator(".tile").count() == 45
            p.get_by_title("Eliminar de la biblioteca").click()
            p.wait_for_selector('h1:text-is("Retro")')
            p.set_viewport_size({"width": 390, "height": 844})
            shot("phone")
            print("mobile overflow:", p.evaluate("document.body.scrollWidth"))
            p.set_viewport_size({"width": 1366, "height": 768})
            p.get_by_title("Cerrar CursorForge").click()
            p.get_by_text("CursorForge se cerró.", exact=False).wait_for()
            app.wait(timeout=4)
            print("PASS")
    except Exception:
        raise
    finally:
        app.terminate()
