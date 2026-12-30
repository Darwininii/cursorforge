# CursorForge Web

Editor de temas Xcursor para el navegador. Incluye diez temas, 45 estados por tema y exportación de los once tamaños de la edición Linux. La aplicación usa React, TypeScript y Vite. El sitio es estático y funciona sin servidor Python, claves ni cuentas de usuario.

![Biblioteca de CursorForge Web](docs/web.png)

## Probar el editor

1. Elige un tema. Mueve el puntero por el paisaje y cambia el tamaño de la vista previa.
2. Pulsa el lápiz de la tarjeta que quieras personalizar. Selecciona un fotograma y pulsa **Reemplazar imagen** para cambiarlo conservando duración y punto de clic. **Añadir** agrega fotogramas. Se admiten SVG estáticos autónomos, PNG, JPEG y WebP de hasta 4 MiB. Si aplicaste un color a un cursor, marca **Todo el tema** y pulsa **Aplicar a todos** para extenderlo a los demás cursores con ese color.
3. Pulsa **Guardar tema**. En **Míos**, usa **Reemplazar** y confirma el nombre del tema, o elige **Guardar copia** para crear una variante. Los temas de fábrica se guardan primero como copia. Los temas guardados usan IndexedDB en el navegador y dominio actuales. Si el navegador bloquea el almacenamiento, la copia solo estará disponible durante la sesión.
4. Pulsa **Descargar tema** y conserva el archivo TAR.GZ. Puedes importarlo en [CursorForge para Linux](https://github.com/Darwininii/cursorforge/releases) para instalarlo y aplicarlo. Para los paquetes externos usa la aplicación de escritorio.

Las imágenes se procesan en el dispositivo. Borrar los datos del sitio puede eliminar los diseños guardados. Al cambiar de una URL de vista previa a la URL de producción, los diseños no se transfieren automáticamente.

## Probar en local

Desde esta carpeta, con Node.js 24 y npm, ejecuta lo siguiente.

```bash
npm ci
npm run dev
```

Abre la URL que muestra Vite. Para comprobar el resultado de producción utiliza `npm run build` y después `npm run preview`. Usa un navegador moderno con IndexedDB y Compression Streams. El archivo `web/public/pack.bin` es un catálogo JSON comprimido con gzip que contiene los Xcursor y su tabla de nombres.

## Desplegar en Vercel

Para conservar ambas ediciones en el mismo repositorio, añade solo la carpeta `cursorforge-web/` al directorio raíz de CursorForge. La aplicación de Linux usa los archivos originales de la raíz.

1. Sube la carpeta a la rama principal de tu repositorio de GitHub.
2. Abre [Vercel New Project](https://vercel.com/new) e importa el repositorio.
3. En **Root Directory** selecciona **cursorforge-web**. Si publicas esta carpeta en un repositorio independiente, deja la raíz de ese repositorio.
4. Elige **Vite**, usa **npm run build** como comando y **dist** como salida. El proyecto contiene `vercel.json` y `package-lock.json`. No requiere variables de entorno.
5. Pulsa **Deploy**. En la URL generada, verifica que se muestren diez temas y descarga uno. Para actualizaciones posteriores basta con subir los cambios a la rama conectada.

También puedes publicar desde esta carpeta con `npx vercel@latest --prod` e iniciar sesión en la cuenta de destino cuando se te solicite.

## Licencias

Código MIT. Los gráficos de Kenney y las adaptaciones Xcursor se ofrecen bajo CC0. Consulta [los créditos](THIRD_PARTY.md).
