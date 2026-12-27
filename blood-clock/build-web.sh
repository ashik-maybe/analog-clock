#!/usr/bin/env bash
# Build the Blood analog-clock static site into dist/.
# Runs INSIDE the blood toolchain container (blood:0.0.23).
#
# Usage (from repo root, repo mounted at /work):
#   podman run --rm --entrypoint bash \
#     -v "$PWD":/work:z \
#     -w /work blood:0.0.23 blood-clock/build-web.sh
# (The image ENTRYPOINT is `blood`, so override with --entrypoint bash.)
#
# Gates (run inside same container, workdir /work/blood-clock):
#   blood test
#   blood check
#   blood lint
#
# The Blood wasm (dist/surface.wasm) exports the clock core from clock.blood
# (civil time, hand angles, cumulative second stepping, theme resolution);
# web/clock.js is a thin DOM shell that calls those exports per tick.
# No package dependencies, so no pkg fetch / git / network is needed.
set -euo pipefail

export PATH="/opt/blood/bin:$PATH"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

if ! command -v blood >/dev/null 2>&1; then
  echo "error: blood not found on PATH" >&2
  exit 1
fi

echo "==> blood version"
blood --version

echo "==> clean dist/"
rm -rf dist
mkdir -p dist/icons

echo "==> build wasm (cdylib, wasm32-unknown-unknown)"
blood build analogclock --cdylib --target wasm32-unknown-unknown -o dist/surface.wasm

echo "==> copy web shell assets"
cp web/index.html dist/index.html
cp web/style.css dist/style.css
cp web/clock.js dist/clock.js
cp web/manifest.webmanifest dist/manifest.webmanifest
cp -r web/icons/. dist/icons/

echo "==> generate service worker precache (dist/sw.js)"
( cd dist && find . -type f ! -name 'sw.js' -print | sed 's|^\./|/analog-clock/|' ; printf '/analog-clock/\n/analog-clock/index.html\n' ) | sort -u > /tmp/precache.txt
arr="["
sep=""
while IFS= read -r u; do
  [ -z "$u" ] && continue
  arr="${arr}${sep}\"${u}\""
  sep=","
done < /tmp/precache.txt
arr="${arr}]"
sed "s|__PRECACHE_URLS__|${arr}|" web/sw.js > dist/sw.js
echo "precache entries: $(wc -l < /tmp/precache.txt)"
cat /tmp/precache.txt | sed 's/^/  /'

echo "==> artifact sizes"
ls -lh dist/surface.wasm dist/index.html dist/style.css dist/clock.js dist/sw.js
echo "==> dist total"
du -sh dist
