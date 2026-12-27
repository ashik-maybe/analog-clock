# Analog Clock

A self-contained analog clock web app.

## Blood rewrite (current)

The active implementation lives in `blood-clock/` and is built with [Blood](https://github.com/anomalyco/blood).

- **Architecture:** a Blood/Wasm core (`blood-clock/clock.blood`, `frame.blood`, `main.blood`) rendered through the `ui.web` host (`blood-clock/web/host/*` + `ui.wgsl`). The build produces a static site (`dist/`) served under `/analog-clock/` (GitHub Pages project path).
- **Build output:** `dist/surface.wasm` (Wasm cdylib) plus vendored host HTML/JS/WGSL assets.

### Local build (Podman container)

The toolchain is containerized; no Blood install is required on the host. From the repo root:

```sh
# Build the lean Blood toolchain image (Docker also works: docker build ...)
podman build -t blood:0.0.23 -f blood-clock/Containerfile blood-clock

# Build the static site into blood-clock/dist/
mkdir -p /tmp/opencode/blood-cache
podman run --rm --entrypoint bash \
  -v "$PWD":/work:z \
  -v /tmp/opencode/blood-cache:/root/.cache/blood:z \
  -w /work \
  blood:0.0.23 blood-clock/build-web.sh
```

`blood-clock/build-web.sh` runs inside the container, fetches pinned deps (`blood pkg fetch`), and emits `blood-clock/dist/`.

### Local checks (inside the container)

Run from the repo root with the same image/mounts (workdir `/work/blood-clock`):

```sh
podman run --rm --entrypoint bash \
  -v "$PWD":/work:z \
  -v /tmp/opencode/blood-cache:/root/.cache/blood:z \
  -w /work/blood-clock \
  blood:0.0.23 -lc 'blood test --engine vm && blood check && blood lint'
```

Notes: `blood test --engine vm` runs the pure logic tests under the VM engine. Native `blood test` is not used here because the `ui` dependency pulls FFI c_sources that the lean runtime image cannot link natively; the Wasm build is the shipping target.

## Deployment

GitHub Actions (`.github/workflows/deploy-pages.yml`) builds the Blood container image, runs `blood-clock/build-web.sh`, and deploys `blood-clock/dist/` to GitHub Pages on pushes to `main` (or manual dispatch). The site is served at `https://ashik-maybe.github.io/analog-clock/`.

## Legacy Vite/PWA app (fallback/reference)

The previous Vite + PWA implementation remains in the repo as fallback/reference (not deployed by the Pages workflow). Its source/assets include `index.html`, `src/`, `public/` (manifest, service worker, icons), and the Vite/Bun config.

```sh
bun install
bun run dev
bun run build
bun run preview
```

Bump `CACHE_VERSION` in `public/sw.js` whenever precached HTML/manifest/icons change. Service worker registers only in production builds.
