#!/usr/bin/env bash
# Build the Blood ui.web analog clock prototype into dist-uiweb/.
# Runs INSIDE the blood toolchain container (blood:0.0.23).
#
# Usage (from repo root, repo mounted at /work):
#   podman run --rm --entrypoint bash \
#     -v "$PWD":/work:z \
#     -v /tmp/opencode/blood-cache:/root/.cache/blood:z \
#     -w /work blood:0.0.23 blood-clock/build-uiweb.sh
#
# Gates (inside same container, workdir /work/blood-clock/uiweb):
#   blood pkg fetch && blood test --engine vm && blood check && blood lint
set -euo pipefail

export PATH="/opt/blood/bin:$PATH"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR/uiweb"

if ! command -v blood >/dev/null 2>&1; then
  echo "error: blood not found on PATH" >&2
  exit 1
fi

if ! command -v git >/dev/null 2>&1; then
  echo "==> installing git (ephemeral, for blood pkg fetch)"
  apt-get update >/tmp/blood-apt.log
  apt-get install -y --no-install-recommends git ca-certificates >/tmp/blood-apt-install.log
  rm -rf /var/lib/apt/lists/*
fi

echo "==> blood version"
blood --version

echo "==> fetching deps"
blood pkg fetch

echo "==> clean dist-uiweb/"
rm -rf ../dist-uiweb
mkdir -p ../dist-uiweb/host ../dist-uiweb/icons

echo "==> build wasm (cdylib, wasm32-unknown-unknown)"
blood build analogclock_uiweb --cdylib --target wasm32-unknown-unknown -o ../dist-uiweb/surface.wasm

echo "==> copy web assets"
cp ../web-uiweb/index.html ../dist-uiweb/index.html
cp ../web-uiweb/host/abi.js ../web-uiweb/host/trap.js ../web-uiweb/host/host.js ../web-uiweb/host/window.js ../web-uiweb/host/render.js ../web-uiweb/host/editor.js ../dist-uiweb/host/
cp ../web-uiweb/ui.wgsl ../dist-uiweb/host/ui.wgsl
cp ../web-uiweb/ui.wgsl ../dist-uiweb/ui.wgsl

# keep icons/manifest for completeness
cp ../web/icons/icon.svg ../dist-uiweb/icons/icon.svg
cp ../web/icons/icon-192.png ../dist-uiweb/icons/icon-192.png
cp ../web/icons/icon-512.png ../dist-uiweb/icons/icon-512.png
cp ../web/icons/apple-touch-icon.png ../dist-uiweb/icons/apple-touch-icon.png
cp ../web/icons/maskable-192.png ../dist-uiweb/icons/maskable-192.png
cp ../web/icons/maskable-512.png ../dist-uiweb/icons/maskable-512.png
cp ../web/manifest.webmanifest ../dist-uiweb/manifest.webmanifest

echo "==> generate service worker precache (dist-uiweb/sw.js)"
( cd ../dist-uiweb && find . -type f ! -name 'sw.js' -print | sed 's|^\./|/analog-clock/|' ; printf '/analog-clock/\n/analog-clock/index.html\n' ) | sort -u > /tmp/precache.txt
arr="["
sep=""
while IFS= read -r u; do
  [ -z "$u" ] && continue
  arr="${arr}${sep}\"${u}\""
  sep=","
done < /tmp/precache.txt
arr="${arr}]"
sed "s|__PRECACHE_URLS__|${arr}|" ../web/sw.js > ../dist-uiweb/sw.js
echo "precache entries: $(wc -l < /tmp/precache.txt)"

echo "==> artifact sizes"
ls -lh ../dist-uiweb/surface.wasm ../dist-uiweb/index.html ../dist-uiweb/ui.wgsl
echo "==> dist total"
du -sh ../dist-uiweb
