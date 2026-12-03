# ThreeJSPrismSplit Repository Instructions

## Scope

ThreeJSPrismSplit is a single static page, `index.html`, with no build step. Its runtime is three.js r170 with its post-processing add-ons (ES modules from jsDelivr through an import map, pinned to an exact version) and Google Fonts. Do not add a framework, bundler, backend or analytics unless the project owner explicitly asks.

## Behavior contracts

- The optics block between `optics:start` and `optics:end` stays plain JavaScript with no three.js, so it can be tested on its own.
- Snell's law: 30° incidence from air into n = 1.5 gives 19.47°. Inside n = 1.5 at 50°, refraction returns `null` (total internal reflection).
- At the default pose (prism 0°, beam 21.7°), violet leaves at a steeper angle than red, so there is a visible fan.
- The beam aims at the left face, not the prism's centre. Aiming at the centre hits the base, where the colours cancel out.
- Light comes from `textures/studio_small_03_1k.hdr.b64.txt` (Poly Haven, CC0): the page fetches the base64 text, decodes it, loads it with `RGBELoader` from a blob URL, and sets it as `scene.environment` with `EquirectangularReflectionMapping`. Do not go back to `RoomEnvironment`.
- `scene.environmentRotation.x = Math.PI / 2` puts the photo's ceiling toward the camera (+z), so the softbox sits above the bench. `scene.environmentIntensity` stays low (0.06) so the beam is the brightest thing.
- The bench uses `textures/brushed_concrete_diff_2k.jpg` (sRGB), `textures/brushed_concrete_nor_gl_1k.jpg` and `textures/brushed_concrete_rough_1k.jpg` (both linear). It sits at `benchZ(side)`, behind the prism's back face, and stays opaque. `textures/` holds exactly these four files.
- The bench and the beam wash map the photo with the same rule, `tileRepeat()` with `BENCH_TILE`, so the rainbow lands on the concrete where it is drawn.
- `prefers-reduced-motion` stops the dust, the idle rocking and the camera sway.
- When WebGL is unavailable, the page shows the `#nogl` message instead of a blank screen.
- This is one of six ThreeJS glass pieces. Keep its dark optics-bench look distinct from the others.

## Verification

Syntax-check the module script before committing:

```sh
awk '/<script type="module">/{f=1;next}/<\/script>/{f=0}f' index.html > /tmp/prismsplit-check.mjs && node --check /tmp/prismsplit-check.mjs
```

Fetch the check dependencies into `checks/vendor/` (ignored by Git), from the repository root:

```sh
mkdir -p checks/vendor && curl -sSfo checks/vendor/three.module.js https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js
curl -sSf https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/RGBELoader.js | sed "s|from 'three'|from './three.module.js'|" > checks/vendor/RGBELoader.js
curl -sSfo checks/vendor/studio_small_03_1k.hdr https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/studio_small_03_1k.hdr
```

Then run each check and its control from `checks/`. `optics-check.mjs` runs the optics block against the known answers above, plus the bench and room-turn maths:

```sh
cd checks
node hdr-check.mjs ../textures/studio_small_03_1k.hdr.b64.txt vendor/studio_small_03_1k.hdr   # exit 0: byte-identical, softbox at -0.1165, 0.6626, -0.7399
node hdr-check.mjs ../textures/studio_small_03_1k.hdr.b64.txt ../textures/studio_small_03_1k.hdr.b64.txt   # control, exit 1: wrong original
node optics-check.mjs ../index.html             # exit 0
node optics-check.mjs ../index.html --control   # control, exit 1: Snell's law with the indices swapped
node aim-check.mjs ../index.html                # exit 0: mouse hover aims, mouse drag turns only, touch and pen drag do both, clamp holds
node aim-check.mjs ../index.html --control      # control, exit 1: the old else-branch handler cannot aim on touch
```

`aim-check.mjs` runs the page's own pointermove handler, taken from between the `aim:start` and
`aim:end` markers, against stub pointer events. Keep those two markers.

A shader error does not show up in these checks. It only appears in the browser console, so serve the folder (`python3 -m http.server`) and ask the owner to confirm the render. Do not use browser automation, screenshots, recordings or traces unless the project owner explicitly authorizes that exact action in the current request.

## Repository safety

- Use `SUDARSHANCHAUDHARI <sunny.sudarshan@gmail.com>` for Git operations.
- Stage files explicitly; do not use `git add .`.
- Never commit `.env*`, credentials, private keys, host-local state, or generated caches.
- This repository is **public**: the project owner approved public visibility on 2026-12-04. Everything committed here is world-readable, so never add anything that should not be.
- Do not add GitHub Actions workflows.

## Open code-review findings (2026-11-12)

Found by reading the code on 2026-11-12; nothing has been fixed. Parked until the owner finishes his manual test. Fix only what he confirms on screen. "Verified" means checked in the code and r170 source; the rest are reviewer findings or suspicions not yet seen in a browser.

- ~~Medium (verified): aiming is impossible on touch. `aimTarget` only updates on pointermove when not dragging, and touch pointermove only follows pointerdown, which sets dragging.~~ **Fixed 2026-12-04.** A mouse keeps its two states (hover aims, drag turns); touch and pen aim and turn in one drag, because they have no hover. Covered by `checks/aim-check.mjs`, which runs the real handler.
- Flicker (verified): EdgesGeometry lines sit exactly on the prism faces and fight it for depth; EffectComposer target has no MSAA, so `antialias:true` does nothing and edges crawl.
- Low: extra `bloom.setSize(w, h)` halves bloom resolution on high-DPI; `toneMapped:false` on beams has no effect under OutputPass.
- Low: `RGBELoader().load` has no onError, so a failed HDR shows no message and the blob URL is never revoked.
