# Vendored web host assets (Blood ui.web)

Pinned to Blood **v0.0.23** (tag `v0.0.23`, commit `f3fc22cb0beab5bef698feaf274a7d472deb61af`).
Source repo: `https://github.com/anomalyco/blood`.

These files are copied from the upstream release tag so the build is reproducible
without depending on a mutable hash-addressed Blood package cache path. PR3
`build-web.sh` copies them into `dist/` together with the built `surface.wasm`.

## Files

| Vendored file | Upstream source (v0.0.23) |
|---|---|
| `web/host/abi.js` | `pkg/ui/web/js/abi.js` |
| `web/host/trap.js` | `pkg/ui/web/js/trap.js` |
| `web/host/host.js` | `pkg/ui/web/js/host.js` |
| `web/host/window.js` | `pkg/ui/web/js/window.js` |
| `web/host/render.js` | `pkg/ui/web/js/render.js` |
| `web/host/editor.js` | `pkg/ui/web/js/editor.js` |
| `web/ui.wgsl` | `pkg/ui/linux/shaders.wgsl.inc` (verbatim; build copies it next to `host/render.js` as `dist/host/ui.wgsl` for `import.meta.url` resolution, and also to `dist/ui.wgsl`) |
| `web/index.html` | adapted from `tools/ui-preview/index.html` (structure/host contract only; see mods) |

## Local modifications (every change)

- `web/host/window.js`: added `setHost(epochMs, tzOffsetMin, storedCode, systemDark, use12h)` method that packs flags bit0=`systemDark`, bit1=`use12h` and calls `e.set_host(handle, BigInt(Math.trunc(Number(epochMs)||0)), tzOffsetMin|0, storedCode|0, flags|0)` guarded (returns false when dead/closed or export missing). Comment marked `PR3 (analog-clock)`.
- `web/host/host.js`: added PR3 host-state sync helpers (`readStoredThemeCode`, `readUse12h`, `readSystemDark`, `syncHost`, `scheduleMinuteResync`, `clearMinuteResync`). `syncHost()` pushes `Date.now()`, `-new Date().getTimezoneOffset()`, localStorage `clock-theme` mapped (`dark`->2, `light`->1, `null`/missing->0, other->99), `matchMedia('(prefers-color-scheme: dark)').matches`, and 12h preference from `Intl.DateTimeFormat().resolvedOptions().hourCycle` (`h11`/`h12` => true) via `ui.setHost(...)`. `syncHost()` is called before EVERY `ui.step()` in the send path (per-step timing design so the displayed time is always fresh when a frame is drawn), once on startup, on `visibilitychange` when visible, on `matchMedia` prefers-color-scheme change, and on a minute-aligned `setTimeout` (rescheduled each fire); the event/minute resyncs also request a redraw via `send()`. Minute timer is cleared in `teardown()`. Comments marked `PR3 (analog-clock)`.
- `web/host/abi.js`: no functional changes (verbatim copy).
- `web/host/trap.js`: no functional changes (verbatim copy).
- `web/host/render.js`: no functional changes (verbatim copy).
- `web/host/editor.js`: no functional changes (verbatim copy).
- `web/ui.wgsl`: no functional changes (verbatim copy of `pkg/ui/linux/shaders.wgsl.inc`).
- `web/index.html`: adapted from `tools/ui-preview/index.html`; kept DOM contract required by host.js (`#surface` with `data-height`, `#back`, `#labels`, `#access`, `#status`, `#counter`, `#stats`, `#error`), set title to "Local Time", removed sample-specific switches/inspect/keyboard copy and controls, used relative module path `./host/host.js`, minimal loading status text. No inline app logic.
