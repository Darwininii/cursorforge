# CursorForge

**Diseña un puntero, anímalo y pruébalo en tu escritorio Linux.** CursorForge reúne un gestor local de temas Xcursor y un editor de píxeles. Incluye diez temas basados en los gráficos de Kenney. Puedes usar la biblioteca sin conexión.

![Biblioteca de CursorForge con el tema Retro sobre un paisaje nocturno](docs/biblioteca.png)

## Instalar en Linux Mint

La versión 3.0.0-beta.3 requiere Python 3.10 o posterior, un navegador gráfico y una sesión de escritorio. Usa uno de estos dos paquetes. En ambos casos, abre el gestor con tu usuario habitual.

### Debian, Ubuntu y Linux Mint

Abre el archivo `.deb` con el instalador de paquetes y busca **CursorForge** en el menú de aplicaciones. También puedes ejecutar lo siguiente desde la carpeta de descarga.

```bash
sudo apt install ./cursorforge_3.0.0-beta.3_all.deb
cursorforge
```

### AppImage para x86-64

```bash
chmod +x CursorForge-3.0.0-beta.3-x86_64.AppImage
./CursorForge-3.0.0-beta.3-x86_64.AppImage
```

Si el sistema impide el montaje mediante FUSE, añade `--appimage-extract-and-run` al comando de apertura. Este formato también usa el Python 3 del sistema.

El gestor abre una pestaña local. Si el navegador no se abre, añade `--sin-navegador` al comando y pega la dirección completa de la terminal en el navegador del mismo equipo. El botón de encendido en la esquina superior derecha cierra el servicio. Cerrar únicamente la pestaña lo deja abierto hasta cuatro horas de inactividad. Los temas instalados siguen disponibles.

## Actualizar desde una beta anterior

Guarda tus cambios y cierra el servicio con el botón de encendido. Instala el nuevo DEB o ejecuta la nueva AppImage. Selecciona un tema incluido que ya tenías instalado y pulsa **Actualizar y usar**. Si el programa detecta modificaciones manuales en su carpeta, conserva los archivos y cancela la sustitución. Algunas aplicaciones necesitan reiniciarse para recargar las imágenes. Los temas importados o personalizados siguen siendo copias independientes.

## Primer tema en un minuto

1. Selecciona **Retro** en la barra lateral. Pulsa **Cargando** y observa el indicador de ocho fotogramas.
2. Pasa el ratón sobre el paisaje para probar el tamaño real. Puedes cambiar el fondo y pausar la reproducción.
3. Pulsa **Instalar y usar**. El botón adyacente instala sin cambiar el puntero activo.
4. Para volver al tema y tamaño originales, pulsa **Restaurar anterior**. Cambia a otro tema antes de desinstalar el actual.

Los paquetes incluidos son Retro, Guante, Mano, Mano fina, Espada, Arco, Clásico, Cristal, Toon y Sci-Fi. Cada uno ofrece 45 estados y 11 tamaños entre 16 y 64 px. Los alias de Xcursor permiten que varias aplicaciones usen la misma imagen. Cada aplicación decide cuándo mostrar el cursor de arrastre, enlace o ayuda. Los juegos con punteros propios pueden ignorar el tema.

## Editor

![Editor con la paleta del guante y el selector de cursores](docs/editor.png)

- Pulsa el lápiz de la tarjeta. El selector del editor muestra el icono a la izquierda del nombre y reproduce sus animaciones. El lienzo mide 64 × 64. Usa el lápiz, el borrador y el selector de color. La cruz naranja marca el píxel que hace clic.
- En **Colores detectados**, selecciona uno o varios reemplazos. **Aplicar colores** modifica todos los fotogramas del cursor. Si ya lo aplicaste al cursor actual, marca **Todo el tema** y pulsa **Aplicar a todos** para sustituir los colores coincidentes en los demás estados de ese paquete. Se detectan hasta tres tonos principales por estado. La detección de sombras es aproximada en diseños complejos.
- **Ctrl+Z** deshace una operación, incluso el cambio de paleta global. **Ctrl+Y** o **Ctrl+Mayús+Z** la rehace. El historial de la sesión conserva hasta 50 pasos. **Restablecer** recupera solo el cursor seleccionado tal como estaba al abrir ese tema, con sus fotogramas, tiempos y puntos de clic.
- Selecciona una miniatura y pulsa **Reemplazar imagen**. Se conserva la posición en la animación, la duración y el punto de clic. Usa **Añadir** para incorporar más fotogramas. Se admiten SVG estáticos y autónomos, PNG, JPEG y WebP de hasta 4 MiB por archivo. El editor centra la imagen en 64 × 64 px conservando sus proporciones.
- Usa las flechas para reordenar los fotogramas. Ajusta la duración individual entre 20 y 5000 ms. El editor admite hasta 32 fotogramas por estado y 96 modificados por guardado. Las imágenes de mapa de bits pueden medir hasta 2048 × 2048 px.
- **Guardar tema** ofrece **Reemplazar** en los temas propios, importados o instalados por CursorForge. Revisa el nombre antes de confirmar. Si está instalado, se actualiza también en Linux. **Guardar copia** crea otra variante en **Míos**. Para un original sin instalar, empieza con una copia. Las copias anteriores se conservan. Los estados editados se regeneran en once tamaños.

## Intercambiar temas

**Importar tema** admite un tema Xcursor por archivo ZIP, TAR, TAR.GZ, TAR.XZ o TAR.BZ2 de hasta 32 MiB. Debe contener una carpeta `cursors/` con un puntero principal como `left_ptr` o `default`. El gestor valida las imágenes, admite alias internos y regenera el índice con Adwaita como respaldo. Ignora instaladores y metadatos de terceros. Los archivos de puntero de Windows no se admiten directamente.

El tema importado se selecciona automáticamente y aparece en **Todos** y **Míos**. Importar no lo publica en internet ni lo activa en el escritorio.

La exportación genera un TAR.GZ con una carpeta de tema, su archivo `index.theme` y los cursores. Conserva aparte los créditos y las licencias de los temas que importes.

## Escritorios y datos

| Escritorio | Integración |
| --- | --- |
| Cinnamon, GNOME, MATE | Aplicar y restaurar a través de GSettings |
| Xfce | Aplicar y restaurar con xfconf-query si las claves del ratón están disponibles |
| Otros escritorios con Xcursor | Instalar y seleccionar manualmente desde los ajustes del sistema |

Si el gestor no puede leer los ajustes de la sesión, permite instalar y muestra el nombre que debes buscar en las preferencias del escritorio. En algunos entornos, especialmente Wayland, el tema puede variar entre aplicaciones. Cierra y vuelve a abrir la aplicación que conserve el cursor anterior.

- `~/.icons/CursorForge-*/` contiene los temas instalados. Se mantienen separados de los antiguos Kenney V2.
- `~/.local/share/cursorforge/` contiene las copias editadas, las importaciones y el último tema externo recordado por escritorio.
- El servidor escucha en `127.0.0.1` con puerto dinámico y comprueba el origen y un identificador temporal de sesión. No compartas la dirección de la pestaña.
- Para quitar el programa instalado con el DEB, usa `sudo apt remove cursorforge`. Para la AppImage, cierra el programa y elimina su archivo. En ambos casos, primero retira desde la interfaz los temas que ya no quieras. Desinstalar el programa conserva tus diseños.

## Desarrollo

Usa Node.js 24, npm y Python 3.10 o superior. La interfaz está en React, TypeScript y Tailwind CSS. El servidor y el generador de Xcursor utilizan la biblioteca estándar de Python.

```bash
npm ci
npm run check
npm run build
npm test
npm start
```

Para modificar la interfaz, edita `web/src/`, ejecuta de nuevo `npm run build` y reinicia el gestor. La colección está en `assets/catalog.json` y `assets/xcursors/`. Los módulos de `cursorforge/` separan la lectura de archivos, la generación de imágenes, el catálogo, la integración con el escritorio y la API local.

Prueba opcional de navegador con una sesión de ajustes aislada. Requiere Playwright para Python, Chromium y glib-compile-schemas. Configura `CHROMIUM_BIN` si utilizas tu propio ejecutable de Chromium.

```bash
python3 -m venv .venv
.venv/bin/pip install playwright
.venv/bin/python -m playwright install chromium
.venv/bin/python tests/browser.py
```

Consulta [cómo construir y publicar los paquetes](docs/PUBLICAR.md). Esta versión beta se probó en Chromium y con ajustes aislados. La integración en escritorios reales requiere validación adicional.

## Licencias

El código de CursorForge usa [MIT](LICENSE). Los temas incluidos se basan en [Cursor Pack de Kenney](https://kenney.nl/assets/cursor-pack) con dedicación CC0. Este es un proyecto independiente desarrollado con asistencia de IA. Consulta [créditos y componentes de terceros](THIRD_PARTY.md).
