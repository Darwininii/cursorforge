"""Shared browser regression checks, DOM and downloads only."""

from pathlib import Path
from playwright.sync_api import expect


def check_editor(page, root: Path, web: bool):
    p = page

    def click(name):
        p.get_by_text(name, exact=True).first.click()

    def selected(name):
        p.get_by_role("heading", name=name, exact=True).wait_for(timeout=50000)

    def edit(name):
        p.get_by_title("Editar " + name, exact=True).click()
        p.locator(".frames button").first.wait_for()

    def images():
        return p.locator(".frames img").evaluate_all("images=>images.map(i=>i.src)")

    def capture(name):
        p.screenshot(
            path=str(
                root / "build" / "screenshots" / (("web-" if web else "linux-") + name)
            )
        )

    selected("Retro")
    click("Guante")
    selected("Guante")
    edit("Puntero")
    p.get_by_label("Reemplazar Blanco").fill("#13ce9b")
    click("Aplicar colores")
    p.get_by_label("Reemplazar #13ce9b").wait_for()
    p.get_by_label("Todo el tema").check()
    apply = p.get_by_role("button", name="Aplicar a todos", exact=True)
    expect(apply).to_be_enabled()
    apply.click()
    expect(apply).to_be_disabled(timeout=15000)
    p.keyboard.press("Control+z")
    expect(apply).to_be_enabled()
    p.keyboard.press("Control+y")
    expect(apply).to_be_disabled()
    p.locator(".rolePicker>button").click()
    p.get_by_role("option", name="Cargando", exact=True).click()
    p.get_by_label("Reemplazar #13ce9b").wait_for()
    p.get_by_title("Fotograma 3", exact=True).click()
    original = images()
    assert len(original) == 8

    def replace(f):
        before = images()[2]
        with p.expect_file_chooser() as event:
            p.get_by_role("button", name="Reemplazar imagen", exact=True).click()
        event.value.set_files(f)
        p.wait_for_function(
            "prev=>document.querySelectorAll('.frames img')[2].src!==prev", arg=before
        )
        after = images()
        assert original[:2] + original[3:] == after[:2] + after[3:]
        assert p.get_by_label("Milisegundos").input_value() == "100"

    replace(root / "assets/vectors/tool_bow.svg")
    p.keyboard.press("Control+z")
    expect(p.locator(".frames img").nth(2)).to_have_attribute("src", original[2])
    replace(root / "web/public/lago.png")
    for ext in ("jpeg", "webp"):
        import base64

        data = p.evaluate(
            """ext=>{const c=document.createElement('canvas');c.width=100;c.height=100;const d=c.getContext('2d');d.fillStyle=ext==='jpeg'?'blue':'red';d.fillRect(0,0,100,100);return c.toDataURL('image/'+ext).split(',')[1]}""",
            ext,
        )
        replace(
            dict(
                name="frame." + ext,
                mimeType="image/" + ext,
                buffer=base64.b64decode(data),
            )
        )
    replace(root / "assets/vectors/tool_bow.svg")
    before = images()
    p.locator('input[aria-label="Reemplazar imagen"]').set_input_files(
        dict(name="invalid.png", mimeType="image/png", buffer=b"invalid")
    )
    p.get_by_role("status").wait_for()
    assert before == images()
    click("Guardar tema")
    p.locator("dialog input.field").fill("Prueba de reemplazo")
    p.locator('dialog button[type="submit"]').click()
    selected("Prueba de reemplazo")
    if not web:
        click("Instalar y usar")
        p.get_by_text("En uso", exact=True).wait_for()
    edit("Cargando")
    p.get_by_title("Fotograma 3", exact=True).click()
    replace(root / "assets/vectors/cursor_cogs.svg")
    p.wait_for_timeout(300)
    capture("frames.png")
    click("Guardar tema")
    expect(p.get_by_text("Confirmar reemplazo", exact=True)).to_be_visible()
    capture("save.png")
    click("Confirmar reemplazo")
    selected("Prueba de reemplazo")
    assert p.locator(".theme").count() == 11
    p.reload()
    p.locator(".tile").first.wait_for()
    click("Míos")
    expect(p.locator(".theme")).to_have_count(1)
    click("Prueba de reemplazo")
    selected("Prueba de reemplazo")
    if not web:
        expect(p.get_by_text("En uso", exact=True)).to_be_visible()
    with p.expect_download(timeout=30000) as download:
        if web:
            p.get_by_text("Descargar tema", exact=False).first.click()
        else:
            p.get_by_title("Exportar tema guardado").click()
    download.value.save_as(root / "build" / ("web.tar.gz" if web else "linux.tar.gz"))
    edit("Cargando")
    assert len(images()) == 8 and images()[2] != before[2]
    p.get_by_title("Duplicar").click()
    click("Guardar tema")
    p.locator(".saveModes").get_by_text("Guardar copia", exact=True).click()
    p.locator("dialog input.field").fill("Copia alternativa")
    p.locator('dialog button[type="submit"]').click()
    selected("Copia alternativa")
    expect(p.locator(".theme")).to_have_count(12)
    p.set_viewport_size({"width": 390, "height": 844})
    edit("Puntero")
    capture("mobile.png")
    assert p.evaluate("document.body.scrollWidth") <= 390
