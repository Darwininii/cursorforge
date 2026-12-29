#!/bin/bash
# Linux x86_64. Run from the source tree after building the web interface.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(python3 -m cursorforge --version)
test "$version" = "$(node -p "require('./package.json').version")"
test -f dist/index.html
debian_version=$(echo "$version" | sed 's/-/~/')
mkdir -p build release
temp=$(mktemp -d "$PWD/build/stage.XXXXXXXX")
trap 'rm -rf -- "$temp"' EXIT
deb="$temp/debian"
app="$temp/AppDir"
dest="$deb/usr/share/cursorforge"
mkdir -p "$dest/cursorforge" "$deb/usr/bin" "$deb/DEBIAN" "$deb/usr/share/doc/cursorforge"
cp cursorforge/*.py "$dest/cursorforge"
cp launcher.py LICENSE THIRD_PARTY.md "$dest/"
cp -R assets dist "$dest/"
cp LICENSE "$deb/usr/share/doc/cursorforge/copyright"
cat THIRD_PARTY.md >> "$deb/usr/share/doc/cursorforge/copyright"
install -Dm644 packaging/cursorforge.desktop "$deb/usr/share/applications/cursorforge.desktop"
install -Dm644 web/public/icon.svg "$deb/usr/share/icons/hicolor/scalable/apps/cursorforge.svg"
cat > "$deb/usr/bin/cursorforge" <<'LAUNCH'
#!/bin/sh
here="$(dirname "$(readlink -f "$0")")"
exec /usr/bin/python3 -I -B "$here/../share/cursorforge/launcher.py" "$@"
LAUNCH
chmod 755 "$deb/usr/bin/cursorforge"
cat > "$deb/DEBIAN/control" <<DEB
Package: cursorforge
Version: $debian_version
Section: x11
Priority: optional
Architecture: all
Maintainer: CursorForge contributors <cursorforge@example.invalid>
Depends: python3 (>= 3.10), xdg-utils
Recommends: libglib2.0-bin
Suggests: xfconf
Installed-Size: $(du -sk "$deb/usr" | cut -f1)
Description: Local editor and manager for Linux Xcursor themes
 Preview, import and edit cursor animations in a local web interface.
 Supports Cinnamon, GNOME, MATE and Xfce sessions.
DEB
pkg="cursorforge_$version"'_all.deb'
img="CursorForge-$version-x86_64.AppImage"
dpkg-deb --root-owner-group -Zxz -z6 --build "$deb" "release/$pkg"
mkdir -p "$app"
cp -r "$deb/usr" "$app/"
cp packaging/LICENSE-AppImage-runtime "$app/usr/share/cursorforge/"
cp web/public/icon.svg "$app/cursorforge.svg"
cp packaging/cursorforge.desktop "$app/"
ln -s cursorforge.svg "$app/.DirIcon"
cat > "$app/AppRun" <<'RUN'
#!/bin/sh
base="$(dirname "$(readlink -f "$0")")"
exec "$base/usr/bin/cursorforge" "$@"
RUN
chmod +x "$app/AppRun"
runtime="$PWD/build/runtime-x86_64"
if ! [ -f "$runtime" ]; then
    curl -fLsS --retry 2 https://github.com/AppImage/type2-runtime/releases/download/continuous/runtime-x86_64 -o "$temp/runtime"
    mv "$temp/runtime" "$runtime"
fi
(cd build && sha256sum -c ../packaging/runtime.sha256)
mksquashfs "$app" "$temp/app.squashfs" -noappend -all-root -comp zstd -processors 2 -no-progress
cat "$runtime" "$temp/app.squashfs" >"release/$img"
chmod +x "release/$img"
dpkg-deb -x "release/$pkg" "$temp/run"
test "$("$temp/run/usr/bin/cursorforge" --version)" = "$version"
test "$("release/$img" --appimage-extract-and-run --version)" = "$version"
(cd release && sha256sum "$pkg" "$img" >SHA256SUMS)

