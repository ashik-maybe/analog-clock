#!/usr/bin/env bash
# PR3: build the Blood ui.web analog-clock skeleton into a static dist/.
# Runs INSIDE the blood toolchain container (blood:0.0.23).
#
# Usage (from repo root, repo mounted at /work):
#   podman run --rm --entrypoint bash \
#     -v "$PWD":/work:z \
#     -v /tmp/opencode/blood-cache:/root/.cache/blood:z \
#     -w /work blood:0.0.23 blood-clock/build-web.sh
# (The image ENTRYPOINT is `blood`, so override with --entrypoint bash.)
#
# Gates (run inside same container/workdir /work/blood-clock):
#   blood test --engine vm   # 17 tests pass. VM engine: native `blood test`
#                            # refuses all tests because the ui dep pulls in
#                            # Wayland/XCB FFI c_sources that the lean runtime
#                            # image cannot link natively; wasm is the shipping
#                            # target and VM execution covers the pure logic.
#   blood check
#   blood lint
#
# Re-runnable from a clean dist/ and clean blood cache.
# Caveat: `blood pkg fetch` needs git + network (Blood package registry uses git).
# This script installs git in the ephemeral container if missing (reproducible, no
# image change; image-size delta N/A because it is not baked into the Containerfile).
set -euo pipefail

export PATH="/opt/blood/bin:$PATH"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

if ! command -v blood >/dev/null 2>&1; then
  echo "error: blood not found on PATH" >&2
  exit 1
fi

# blood pkg fetch requires git. Install in this ephemeral container if absent.
if ! command -v git >/dev/null 2>&1; then
  echo "==> installing git (ephemeral, for blood pkg fetch)"
  apt-get update >/tmp/blood-apt.log
  apt-get install -y --no-install-recommends git ca-certificates >/tmp/blood-apt-install.log
  rm -rf /var/lib/apt/lists/*
fi

echo "==> blood version"
blood --version

echo "==> fetching deps (git+network; uses package.lock pins)"
blood pkg fetch

echo "==> clean dist/"
rm -rf dist
mkdir -p dist/host

echo "==> build wasm (cdylib, wasm32-unknown-unknown)"
# Output name is surface.wasm to match vendored host.js loader (see web/VENDORED.md).
blood build analogclock --cdylib --target wasm32-unknown-unknown -o dist/surface.wasm

echo "==> copy vendored web assets"
cp web/index.html dist/index.html
cp web/host/abi.js web/host/trap.js web/host/host.js web/host/window.js web/host/render.js web/host/editor.js dist/host/
# render.js resolves ui.wgsl relative to itself (import.meta.url), so place it next to host JS.
cp web/ui.wgsl dist/host/ui.wgsl
# Keep a root copy too (harmless; documents the asset).
cp web/ui.wgsl dist/ui.wgsl

echo "==> artifact sizes"
ls -lh dist/surface.wasm dist/index.html dist/ui.wgsl dist/host/host.js dist/host/window.js
echo "==> dist total"
du -sh dist
