# Analog Clock

A self-contained analog clock web app (PWA) deployed at
<https://ashik-maybe.github.io/analog-clock/>.

The clock logic is written in [Blood](https://github.com/anomalyco/blood) and
compiled to WebAssembly; a thin DOM shell renders it with the original
markup/CSS, unchanged.

## How it works

- `blood-clock/clock.blood` — pure clock logic: civil time from epoch-ms +
  timezone offset, hour/minute hand angles, cumulative second-hand stepping
  (no backwards spin at minute boundaries), theme resolution (stored choice >
  system, invalid stored values fall back to system), and time-text formatting.
- `blood-clock/frame.blood` — flat Wasm exports the shell calls per tick:
  `clock_hour_deg`, `clock_minute_deg`, `clock_step_open` / `clock_step` /
  `clock_was_snapped`, `clock_resolve_theme`. Zero imports, 14K module.
- `blood-clock/web/clock.js` — thin shell: loads `surface.wasm`, calls the
  Blood exports each tick, applies hand transforms, theme button/`T` key,
  `document.title` + screen-reader time text, and service-worker registration.
  A pure-JS fallback remains only if the wasm fails to load.
- `blood-clock/web/` — `index.html` / `style.css` (original app markup/CSS
  verbatim), `sw.js` template, manifest and icons.

## Build (containerized, no Blood on the host)

```sh
podman build -t blood:0.0.23 -f blood-clock/Containerfile blood-clock

podman run --rm --entrypoint bash \
  -v "$PWD":/work:z \
  -w /work \
  blood:0.0.23 blood-clock/build-web.sh
```

This emits the static site into `blood-clock/dist/` (including a generated
`sw.js` whose precache list is built from the actual dist files). Serve it
under `/analog-clock/` locally to mirror production asset paths.

## Checks

```sh
podman run --rm --entrypoint bash \
  -v "$PWD":/work:z \
  -w /work/blood-clock \
  blood:0.0.23 -c 'blood test && blood check && blood lint'
```

## Deployment

GitHub Actions (`.github/workflows/deploy-pages.yml`) builds the Blood
container image with Docker, runs the Blood gates, builds the site, and
deploys `blood-clock/dist/` to GitHub Pages on pushes to `main` (or manual
dispatch). HTTPS is required for the PWA/service worker.

Rollback is a single revert of the cutover commit.

## PWA notes

`blood-clock/web/sw.js` is a template: `build-web.sh` replaces
`__PRECACHE_URLS__` with the generated dist file list and writes
`dist/sw.js` (cache `cache-clock-blood-v1`). Bump the cache name in the
template whenever precached assets change. The service worker registers only
on non-localhost hosts, so local development is never served stale assets.
