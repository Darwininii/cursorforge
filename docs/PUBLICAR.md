# Construir y publicar CursorForge

## Compilar localmente

Desde la raíz de la copia extraída, en Linux x86-64 con Node 24, python3, curl, dpkg, squashfs-tools con zstd, desktop-file-utils y sha256sum disponibles:

```bash
npm ci
npm run check
npm run build
npm test
desktop-file-validate packaging/cursorforge.desktop
bash scripts/package.sh
(cd release && sha256sum -c SHA256SUMS)
```

El script crea el archivo DEB, la AppImage x86-64 y las sumas SHA-256 en `release/`. El paquete Debian toma la versión del proyecto y cambia el guion por una tilde para ordenar la beta antes de la versión estable. Antes de distribuirlo, comprueba el contacto de mantenimiento en `scripts/package.sh`.

La primera compilación obtiene el runtime oficial de AppImage y verifica su SHA-256 con `packaging/runtime.sha256`. Si cambia la publicación continua de AppImage, la construcción se detiene. Revisa los datos y la firma de la [versión oficial](https://github.com/AppImage/type2-runtime/releases/tag/continuous) antes de actualizar la huella. Si ya tienes el binario verificado, colócalo en `build/runtime-x86_64`. Los archivos generados no están firmados. Las sumas permiten verificar que la descarga corresponde a la compilación.

## Verificar la edición web

Desde la raíz del repositorio, ejecuta también la compilación de la edición de Vercel.

```bash
(cd cursorforge-web && npm ci && npm run build)
```

Con ambas ediciones compiladas, puedes ejecutar las pruebas de interfaz en Linux con Playwright para Python, Chromium y glib-compile-schemas disponibles. Si usas una instalación externa de Chromium, define CHROMIUM_BIN con la ruta de su ejecutable.

```bash
python3 tests/browser.py
python3 tests/browser_replace.py
```

Si el proyecto ya está conectado a Vercel, comprueba el despliegue del mismo commit en el proyecto existente. La carpeta raíz es `cursorforge-web`, la salida es `dist` y el comando de compilación es `npm run build`.

## Primer envío a GitHub

Revisa el nombre del proyecto y la licencia MIT antes de publicar. Crea un repositorio vacío desde GitHub, sin generar README ni licencia. En la carpeta que contiene este README y el directorio oculto .github, inicializa el repositorio. Sustituye TU_USUARIO y cursorforge si elegiste otro nombre. Conserva el directorio oculto .github para que funcione Actions.

```bash
git init -b main
git add .
git status --short
git commit -m "CursorForge 3.0.0-beta.3"
git remote add origin https://github.com/TU_USUARIO/cursorforge.git
git push -u origin main
```

GitHub Actions compila y prueba cada cambio de main y cada solicitud de incorporación. También puedes iniciar el flujo manualmente. El trabajo de publicación tiene permiso de escritura únicamente al enviar una etiqueta de versión. La política de GitHub Actions del repositorio debe permitir ese permiso.

## Preparar la beta

Cuando haya terminado la compilación de main, crea y sube la etiqueta de la versión.

```bash
git tag -a v3.0.0-beta.3 -m "CursorForge 3.0.0-beta.3"
git push origin v3.0.0-beta.3
```

En GitHub, revisa **Actions** y luego **Releases**. El flujo crea un borrador de prepublicación con los dos paquetes y SHA256SUMS. Descarga, prueba y publica el borrador cuando hayas validado los binarios. Las sumas de una nueva compilación pueden cambiar. Usa las del mismo lote.

Para la siguiente versión, actualiza la versión en `cursorforge/__init__.py`, `package.json` y `package-lock.json`, incluyendo ambos manifiestos de `cursorforge-web` y la etiqueta de versión de su interfaz. Revisa los ejemplos del README y crea una etiqueta nueva. La etiqueta debe ser la versión precedida de v.

## Regenerar los once cursores vectoriales

Los binarios terminados ya están en `assets/xcursors`. Para volver a generar solo los once que tienen un original en `assets/vectors`, instala Sharp localmente y ejecuta el conversor desde la raíz del proyecto.

```bash
npm install --no-save --package-lock=false sharp@0.35.6
node scripts/vectors.cjs
npm test
```

`assets/legacy.json` contiene las huellas SHA-256 de los binarios anteriores para reconocer las instalaciones de la beta 1. Consérvalas al regenerar los cursores.
