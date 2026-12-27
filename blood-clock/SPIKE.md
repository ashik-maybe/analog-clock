# PR 1 spike: Blood web-host feasibility (v0.0.23)

Environment: Podman-built toolchain image `blood:0.0.23` from `blood-clock/Containerfile` (`debian:bookworm-slim`, `clang-16` + `lld-16`, Blood installed via official installer with SHA-256 verification). No Blood installed on host.

## Container/toolchain verification

- Image: `localhost/blood:0.0.23` `6a77b0a0e14f` (750 MB).
- `podman run --rm blood:0.0.23 --version` → `blood 0.0.23 (#304e45c1, store vintage #ce5d0f30)`
- `podman run --rm --entrypoint wasm-ld blood:0.0.23 --version` → `Debian LLD 16.0.6` (symlinked from `wasm-ld-16`; `lld-16` package).

## Wasm smoke (in-container, scratch /tmp only)

Scratch: `/tmp/opencode/blood-smoke` mounted at `/work` (`:z`).

1. Project creation:
   - `podman run --rm -v /tmp/opencode/blood-smoke:/work:z blood:0.0.23 new hello`
   - result: `created Blood package 'hello' in hello`
2. Tests:
   - `podman run --rm -v /tmp/opencode/blood-smoke:/work:z -w /work/hello blood:0.0.23 test`
   - result: `ok listed=0 picked=1 executed=1 passed=1 failed=0 skipped=0 refused=0`
3. wasm32 cdylib build (minimal exported fn; package declares `ffi.symbols` for the export):
   - files: `wasmhello/package.blood` (`Package { name: "wasmhello" entry: "wasmhello.main" ffi: Ffi { symbols: ["add"] } }`), `wasmhello/main.blood` (`namespace wasmhello` + `@export("add") pub fn add(a: u32, b: u32) -> u32 { a + b }`)
   - command: `podman run --rm -v /tmp/opencode/blood-smoke:/work:z -w /work/wasmhello blood:0.0.23 build wasmhello --cdylib --target wasm32-unknown-unknown -o /work/wasmhello/add.wasm`
   - result: `ok: built wasmhello -> /work/wasmhello/add.wasm`
   - evidence: `wasmhello/add.wasm` 2.5K, `file` reports `WebAssembly (wasm) binary module version 0x1 (MVP)`.

## Spike A — `ui.web` availability from the release toolchain

### Commands (in-container, scratch /tmp/opencode/blood-spike mounted at /work)

`blood pkg add` requires `git` (not present in the runtime image) and network. Probe installed git inside an ephemeral container (`apt-get install -y --no-install-recommends git ca-certificates`) before running pkg commands.

1. `blood pkg add ui.web` (fresh project, no ui dep yet):
   - error: `pkg: authority approval required (no files modified)` / transitive dep `ui` (via ui.web -> ui) requires `allow_ffi: true` (ffi (13 c_sources, 21 libs)), `allow_callbacks: ["blood_ui_live_relayout_cb"]`.
2. `blood pkg add ui --allow-ffi --allow-callback=blood_ui_live_relayout_cb`:
   - success: added `ui 0.1.0 (f3fc22cb0bea)` + transitive `abi`, `ui.authority`, `ui.doc`, `ui.handoff`, `ui.render_plan`, `ui.tokens`; wrote dep `Dep { name: "ui", source: .Blood, allow_ffi: true, allow_callbacks: ["blood_ui_live_relayout_cb"] }`.
3. `blood pkg add ui.web` (with ui already in manifest):
   - success: `pkg: added ui.web` / `+ ui.web 0.1.0 (f3fc22cb0bea)`.
4. `blood pkg fetch`:
   - `pkg: 8 verified dependencies` / `ui: ffi (13 c_sources, 21 libs)`.

### Lock / provenance (pinned)

`package.lock` (excerpt): `ui.web` and `ui` both resolve to `url: https://github.com/anomalyco/blood.git`, `version: 0.1.0`, `ref: "refs/tags/v0.0.23"`, `commit: f3fc22cb0beab5bef698feaf274a7d472deb61af`, `path: pkg/ui/web` (hash `blake3:d96a6ff794833c23795a8e05c53181f221e5b978ea70a3831af1686df15aa9a8`) and `path: pkg/ui` (hash `blake3:2d8c5fc9a8c72a319e504cd822a4dd6c45770d2f3694f727d7c91d4114fbfb63`) respectively.

### Where sources landed (exact in-container paths)

- Package cache root: `/root/.cache/blood/v1/pkgs/<blake3-hash>/` (`HOME=/root`, `BLOOD_HOME=/opt/blood`).
- `ui.web` (`d96a6ff794833c23795a8e05c53181f221e5b978ea70a3831af1686df15aa9a8`): contains `README.md`, `package.blood`, `surface.blood`, `surface_tests.blood`, `js/`.
- JS files present (all 6 required + extras):
  - `/root/.cache/blood/v1/pkgs/d96a6ff794833c23795a8e05c53181f221e5b978ea70a3831af1686df15aa9a8/js/abi.js`
  - `/root/.cache/blood/v1/pkgs/d96a6ff794833c23795a8e05c53181f221e5b978ea70a3831af1686df15aa9a8/js/abi_check.js`
  - `/root/.cache/blood/v1/pkgs/d96a6ff794833c23795a8e05c53181f221e5b978ea70a3831af1686df15aa9a8/js/editor.js`
  - `/root/.cache/blood/v1/pkgs/d96a6ff794833c23795a8e05c53181f221e5b978ea70a3831af1686df15aa9a8/js/host.js`
  - `/root/.cache/blood/v1/pkgs/d96a6ff794833c23795a8e05c53181f221e5b978ea70a3831af1686df15aa9a8/js/render.js`
  - `/root/.cache/blood/v1/pkgs/d96a6ff794833c23795a8e05c53181f221e5b978ea70a3831af1686df15aa9a8/js/trap.js`
  - `/root/.cache/blood/v1/pkgs/d96a6ff794833c23795a8e05c53181f221e5b978ea70a3831af1686df15aa9a8/js/window.js`
  - `/root/.cache/blood/v1/pkgs/d96a6ff794833c23795a8e05c53181f221e5b978ea70a3831af1686df15aa9a8/js/window_render_test.js`

### Verdict

`ui.web` is obtainable from the release toolchain via `blood pkg add` (pinned to v0.0.23 tag/commit in lock). The 6 required JS host files are present in the fetched package cache after `blood pkg add/fetch`. **Caveats that PR 3/5 must handle:** `blood pkg add/fetch` needs `git` (missing from this runtime image) and network; the cache path is hash-addressed under `$HOME/.cache/blood/v1/pkgs/`, not a stable `pkg/ui/web/js/` tree. PR 3 should therefore vendor the pinned JS/wasm-host assets into the repo (or copy them out of a one-shot fetch container) rather than depending on a mutable cache path at build time.

Fallback (not required, but verified available): fetch the 6 JS files from `https://raw.githubusercontent.com/anomalyco/blood/v0.0.23/pkg/ui/web/js/{abi,trap,host,window,render,editor}.js` (all HTTP 200, confirmed) and `tools/ui-preview/frame.blood` / `pkg/ui/linux/shaders.wgsl.inc` from the same tag. This is the simplest reproducible pin for a repo that vendors its web host.

## Spike B — epoch injection design (for the clock)

### Current wire (inspected v0.0.23)

- `frame.blood` (ui-preview shim): `open_surface(width: f32, height: f32, reduced: bool) -> u64` → `ui.web.Surface.open<Msg>(width, height, reduced)`; `step_surface(handle, now_ns: u64, kind: u32, mods: u32, a: i32, b: i32, mut header: [u32]) -> u32` → `s.surface.step_with(mut s.model, now_ns, kind, mods, a, b, draw, on)`.
- `pkg/ui/web/js/window.js`: `openWindow(...)` calls `e.open_surface(width, height, reduced ? 1 : 0)`; `step(now, kind=0, mods=0, a=0, b=0)` computes `nowNs = msToNs(perf-now-ms)` and calls `e.step_surface(handle, nowNs, kind, mods, a, b, headerPtr, HEADER_WORDS)`. `edit(...)` also passes a `nowNs`.
- `pkg/ui/web/js/host.js`: tick/send path uses `step(performance.now(), ev.tick, 0, 0, 0)` (tick carries `a=b=0`); pointer/keys carry coords/keycodes in `a/b`.
- `ui.web.Surface` keeps `now_ns` monotonic for animation/deadlines (`t_ns = if now_ns < prev_now_ns { prev_now_ns } else { now_ns }`); it has no wall-clock concept.

### Chosen design (minimal): new `set_epoch` export + JS sync, keep open/step unchanged

1. **frame.blood (app-owned shim, not ui.web package):** add
   - `@export("set_epoch") pub fn set_epoch(handle: u64, epoch_ms: u64, tz_offset_min: i32) -> bool` which takes the boxed `State`, sets `s.model.epoch_ms = epoch_ms; s.model.tz_offset_min = tz_offset_min` (or equivalent), puts state back, returns true.
   - Model gains `epoch_ms: u64 = 0u64` and `tz_offset_min: i32 = 0i32` (defaulted). `draw` computes local wall time from these (not from `now_ns`).
2. **window.js (vendored):** add `setEpoch(epochMs, tzOffsetMin)` method that returns `false` when dead/closed, else `guard(() => !!e.set_epoch(handle, BigInt(Math.trunc(epochMs)), tzOffsetMin | 0))`.
3. **host.js (vendored):** after successful open, call `win.setEpoch(Date.now(), -new Date().getTimezoneOffset())`. Re-call on `document.visibilitychange` when `document.visibilityState === 'visible'` and on a minute-aligned timer (schedule `setTimeout` to the next local minute boundary; reschedule after each fire). After each epoch refresh request a redraw (tick/step) so hands update immediately. Initial open already draws; visibility resume should force a frame.

Signature changes: **none** to `open_surface` / `step_surface` / `edit_surface` / `read_*`. One new export only.

### Why this one

- Keeps `now_ns` as the monotonic animation clock (required by ui.web deadlines/animation) and separates wall-clock epoch. No semantic overload of `a/b`.
- `a/b` packing is insufficient: two i32s can carry epoch ms (lo/hi) but not tz offset; also tick currently means a=b=0 and other events use a/b for coords/keys.
- Extra params on `open_surface` alone misses DST/travel/tab-sleep resume. A `set_epoch` export covers initial + ongoing sync with one mechanism.
- Touches only app-owned shim + vendored JS glue; `pkg/ui/web` package and its ABI/header layout stay untouched.

### DST / travel / timezone implications

- `Date.now()` is UTC epoch ms; `-new Date().getTimezoneOffset()` yields the host's current local offset in minutes east of UTC (JS `getTimezoneOffset()` is UTC-local, sign inverted), and it reflects the active DST rule for that instant.
- Updating on `visibilitychange -> visible` corrects sleep/wake and OS timezone/DST changes that happened while hidden (covers travel and DST fold/unfold across suspend). Minute-boundary timer corrects DST transitions while visible within <=1 minute.
- Because the clock is rendered from the current epoch on each draw (stateless wall-clock projection), missed intermediate updates self-correct on the next sync; no accumulated drift.
- Edge case: a JS timer can be throttled in background tabs; this is acceptable because visibilitychange resyncs on return and the clock is not visible while hidden.

## PR 3 concrete plan (web host)

### Files to vendor (pinned to v0.0.23)

Vendor into `blood-clock/web/` (or `blood-clock/host/` — name fixed in PR3) with a `VENDORED.md` recording tag+commit+source paths:

- From `pkg/ui/web/js/` @ `v0.0.23` (commit f3fc22cb0bea): `abi.js`, `trap.js`, `host.js`, `window.js`, `render.js`, `editor.js` (required). Optionally `abi_check.js` for drift checks. (Verified HTTP 200 at raw.githubusercontent.com/anomalyco/blood/v0.0.23/pkg/ui/web/js/<name>.)
- From `tools/ui-preview/`: `frame.blood` (adapted with `set_epoch` + clock model fields), `index.html` (adapted shell, no sample-specific markup), `build.sh` (adapted for this repo layout / container invocation).
- From `pkg/ui/linux/`: `shaders.wgsl.inc` copied as `ui.wgsl` (build.sh behavior).
- `dist/` layout (build output): `index.html`, `app.wasm` (or `surface.wasm`), `host.js`, `window.js`, `render.js`, `editor.js`, `abi.js`, `trap.js`, `ui.wgsl`, `view.txt` (source). Served over HTTPS or localhost.

Source options for vendoring: (A) `blood pkg fetch` in-container then copy from `/root/.cache/blood/v1/pkgs/<hash>/js/*` (authoritative, hash-locked) — needs git+network inside container; (B) fetch pinned raw URLs at v0.0.23 tag (simple, reproducible). Prefer (A) for the Blood-side `surface.blood` reference / abi_check parity, (B) acceptable for the 6 JS files given tag pin + commit recorded.

### Frame exports needed (PR3)

Keep existing: `open_surface`, `close_surface`, `step_surface`, `edit_surface`, `read_surface_{text,quads,tris,icons,runs,glyphs,strokes,images,clips,controls,names,surfaces}`. Add: `set_epoch(handle, epoch_ms, tz_offset_min) -> bool`. `package.blood` ffi symbols list must include `set_epoch`.

### Build commands (exact shape, to be confirmed in PR3)

Reference (ui-preview, inside Blood checkout): `BLOOD=/abs/path/to/blood tools/ui-preview/build.sh [view.blood] [outdir]` which stages into `.blood/ui-preview`, runs `blood --db db build preview --cdylib --target wasm32-unknown-unknown -o surface.wasm`, then copies JS+wasm+wgsl+html.

For this repo (containerized), PR3 should run build inside the toolchain container mounting the repo, e.g.:
- `podman build -t blood:0.0.23 -f blood-clock/Containerfile blood-clock` (or reuse image)
- `podman run --rm -v "$PWD":/work:z -w /work/blood-clock blood:0.0.23 build <entry> --cdylib --target wasm32-unknown-unknown -o /work/blood-clock/dist/app.wasm` (exact entry/name depends on package layout PR3 chooses; ui-preview uses a workspace+batches — PR3 to pick single-package vs workspace).
- copy vendored JS/wgsl/html into `dist/`.

PR3 must record the actual working command; the above is the expected shape per v0.0.23 docs/ui-preview.

### PR5 CI (ubuntu-latest) — how to get blood+clang+wasm-ld

Options (both viable on ubuntu-latest):
- **(Recommended) Docker/Podman build of `blood-clock/Containerfile`:** `docker build -t blood:0.0.23 -f blood-clock/Containerfile blood-clock` then `docker run --rm -v $PWD:/work -w /work/blood-clock blood:0.0.23 ...`. Reproducible, matches local; docker is preinstalled on GitHub ubuntu runners. Needs no host Blood install. Cost: image build minutes (apt + ~download) — cacheable via GHA layer cache.
- **Runner apt + official installer:** `apt-get install clang-16 lld-16` + symlink wasm-ld (same as Containerfile) + run official installer `--version 0.0.23 --root ...` (SHA-verified). Faster when cached, but duplicates Containerfile logic and installs on runner host.

Recommendation: use the Containerfile via `docker build` in CI (single source of truth), with GHA cache. Either way, pin 0.0.23 and verify `wasm-ld` is on PATH.

## Blockers / risks (blunt)

- **`blood pkg add/fetch` needs `git` in-image.** The runtime Containerfile does not include git (by design, lean). pkg fetch works but required `apt-get install git` in the probe. PR3/CI cannot rely on `blood pkg fetch` inside this image unless git is added (or fetch is done in a separate stage). Vendoring pinned JS/frame assets avoids this.
- **Package cache is hash-addressed, not a stable source path.** Usable for "fetch then copy", not for referencing at build time without knowing the hash. Lockfile records the hash, but copying is an extra step.
- **ui.web brings `ui` which declares FFI/c_sources/libs and a callback (`blood_ui_live_relayout_cb`)**; manifest must carry the allow flags (confirmed). This is expected for ui, but PR3's package.blood must include the correct grants.
- **No native Blood/Wasm GUI render test here** (only build smoke). Actual `ui.web` render/clock behavior is unverified until PR3; the wasm32 cdylib link works for a trivial export, which confirms toolchain+wasm-ld wiring only.
- **Pre-alpha API/ABI risk:** pinned to v0.0.23; upstream dev may drift (skill warns). All vendored sources must carry tag/commit provenance.
