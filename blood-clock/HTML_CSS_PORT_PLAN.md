# Plan: port the HTML/CSS shell to Blood

## Goal

Replace the current DOM/CSS-rendered clock with a Blood `ui.web` application,
while keeping the same clock, controls, accessibility, responsive behavior,
and visual design. This is a separate follow-up to the thin-glue migration.

`ui.web` v0.0.23 is a browser host for a Blood `ui.App`, with a canvas renderer
and an accessibility projection. Blood's `pkg/html` builds HTML strings; it
does not interpret or render CSS. The port therefore needs to recreate the
interface in Blood UI primitives instead of translating the stylesheet. The
existing app should remain the reference until all acceptance checks pass.

## Port map

| Existing feature | Blood implementation | Risk |
| --- | --- | --- |
| Full-page radial background and light/dark palettes | Full-window root scene, palette in Blood state, layered radial/solid fills | Exact radial gradients and crossfade may not map directly |
| Grain overlay | Small generated texture or shader/material layer | CSS SVG turbulence and blend mode may have no matching primitive |
| Theme button, keyboard shortcut, persistence | `ui.web` event/message handling plus browser host storage bridge | Storage and `matchMedia` remain browser services; JS host boundary may remain |
| Responsive clock size and safe-area insets | Surface dimensions, resize messages, explicit layout constraints | `cqw`, `vmin`, `svh`, and safe-area CSS behavior need explicit equivalents |
| Bezel, lip, dial, glass, shadows | Blood scene layers with circles, gradients, and shadow/effect primitives | Previous Canvas attempt had shadow clipping and a stepped ring |
| 60 ticks and 12 numerals | Blood-generated geometry and text nodes | Triangle markers and text metrics need visual tuning |
| Hands, cap, quartz movement | Existing Blood time core drives `ui.web` scene transforms | Preserve boot motion and +6° second stepping across minute boundaries |
| Title and screen-reader time | Blood model and `ui.web` accessibility projection | Confirm accessible names, live time announcement behavior, and date semantics |
| Offline install and icons | Keep manifest/icons and generated service-worker precache | Service worker still needs a browser-required JS entry point unless the host supplies one |

## Delivery stages

### 0. Freeze the reference and prove renderer primitives

- Pin the test toolchain to the repository's Blood v0.0.23 container.
- Capture stable light/dark screenshots at desktop and narrow mobile sizes from
  the current shell, with a fixed clock time and viewport.
- Build a small `ui.web` scene proving circle layering, gradients, triangle
  clipping, resize updates, text placement, and the supported shadow approach.
- Record unsupported CSS effects before porting the entire screen. Choose a
  close Blood-native treatment for grain and glass only after screenshot review.

**Gate:** the primitive proof renders at both viewport sizes without clipping;
light/dark palette state is visible in the scene; the renderer and browser host
can be rebuilt from the lean container.

### 1. Port the clock face

- Replace DOM clock furniture with Blood scene state and draw calls.
- Reuse the existing pure Blood clock calculations and tests.
- Implement bezel, lip, dial, hour/minute/second hands, cap, ticks, numerals,
  boot animation, quartz-step motion, and resync snap.
- Make the dial diameter a function of the live surface size and safe insets.

**Gate:** fixed-time reference comparisons show correct centering and scale at
desktop and mobile; 12 triangles and 60 ticks are in the intended positions;
hand angles match the reference; no shadow or ring clipping at the edges.

### 2. Port shell, theme, and accessibility

- Add the full-window background and theme palette transitions.
- Add the theme control and `T` shortcut as Blood messages.
- Keep saved preference, system theme detection, document title, and offline
  registration behind the smallest host interface needed by the browser.
- Give the clock a useful accessible time string and the theme control a
  stable accessible name and pressed state.

**Gate:** theme switching works by pointer and keyboard; stored preference
survives reload; system theme changes apply when no preference is stored; no
theme flash; keyboard focus and screen-reader state are usable.

### 3. Replace the production shell behind a reversible build switch

- Build the Blood UI app as a separate artifact and serve it at a temporary
  route or preview branch.
- Keep the current shell as the rollback path while testing install/offline,
  subpath routing, browser resizing, reduced motion, and theme persistence.
- Compare screenshots at fixed time for light/dark desktop and mobile, then
  inspect accessibility and console/network errors.

**Gate:** all parity and behavior checks pass in current Chromium plus one
mobile-sized browser profile; service-worker first-install precache works
offline; the Wasm/host files load from the `/analog-clock/` subpath.

### 4. Cut over and remove the old shell

- Switch the Pages build to the Blood UI artifact.
- Remove the old HTML/CSS clock implementation only after the live deployment
  has passed the same route, theme, resize, accessibility, and offline checks.
- Retain the original screenshot set and comparison notes as regression
  references.

## Known blockers from the earlier Canvas attempt

The first face implementation was not ready to replace the shell: dark mode
changed the page and control but left the dial light; mobile resizing clipped
the face; hour markers became lines instead of inward triangles; and the bezel
shadow/ring showed clipping or banding. Each item is a specific stage gate
above. Do not cut over based only on a successful Wasm build or a desktop
screenshot.

## Expected browser boundary

Blood should own application state, time formatting/clock logic, layout choices,
and scene drawing. A small browser host may still be needed for Wasm startup,
storage, system theme, service-worker registration, and browser APIs. This is
not a blocker for replacing the HTML/CSS UI; it is the host adapter required by
the browser target.
