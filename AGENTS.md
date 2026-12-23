# ThreeJSPrismSplit Repository Instructions

## Scope

ThreeJSPrismSplit is a single static page, `index.html`, with no build step. Its runtime is three.js r170 with its post-processing add-ons (ES modules from jsDelivr through an import map, pinned to an exact version) and Google Fonts. Do not add a framework, bundler, backend or analytics unless the project owner explicitly asks.

## Behavior contracts

- The owner approved the current look on 2026-12-23. Change the look only when the project owner asks, one part at a time.
- The optics block between `optics:start` and `optics:end` stays plain JavaScript with no three.js, so it can be tested on its own.
- Snell's law: 30° incidence from air into n = 1.5 gives 19.47°. Inside n = 1.5 at 50°, refraction returns `null` (total internal reflection).
- At the default pose (prism 0°, beam 21.7°), violet leaves at a steeper angle than red, so there is a visible fan.
- The beam aims at the left face, not the prism's centre. Aiming at the centre hits the base, where the colours cancel out.
- Light comes from `textures/studio_small_03_1k.hdr.b64.txt` (Poly Haven, CC0): the page fetches the base64 text, decodes it, loads it with `RGBELoader` from a blob URL, and sets it as `scene.environment` with `EquirectangularReflectionMapping`. Do not go back to `RoomEnvironment`.
- `scene.environmentRotation.x = Math.PI / 2` puts the photo's ceiling toward the camera (+z), so the softbox sits above the bench. `scene.environmentIntensity` stays low (0.06) so the beam is the brightest thing.
- The bench uses `textures/brushed_concrete_diff_2k.jpg` (sRGB), `textures/brushed_concrete_nor_gl_1k.jpg` and `textures/brushed_concrete_rough_1k.jpg` (both linear). It sits at `benchZ(side)`, behind the prism's back face, and stays opaque. `textures/` holds exactly these four files.
- The bench and the beam wash map the photo with the same rule, `tileRepeat()` with `BENCH_TILE`, so the rainbow lands on the concrete where it is drawn.
- The prism's edge lines come from `EdgesGeometry` of its own mesh, so they lie exactly on its faces. `prismMat` therefore sets `polygonOffset` with a positive factor and units, pushing the faces back so the lines win the depth test. The offset must be on the faces: WebGL's polygon offset applies to filled triangles, so on a `LineSegments` material it would do nothing.
- The composer's buffer is supplied by the page, with `samples: COMPOSER_SAMPLES` (4) and `HalfFloatType`. Every pass draws into that buffer and never into the canvas, so the renderer's `antialias: true` does nothing for the scene; dropping the supplied buffer takes all antialiasing away. Keep `HalfFloatType` for the bloom pass's headroom.
- No material sets `toneMapped: false`. Under an `EffectComposer` it does nothing — r170 only applies a material's own tone mapping when the render target is `null` — and a flag that reads as though it works is worse than no flag. `OutputPass` tone maps the whole composed image.
- `resize()` sizes the composer and nothing else. `composer.setSize` already calls `setSize` on every pass with the device-pixel size, so a second `bloom.setSize(w, h)` in CSS pixels halves the bloom mips on any screen above pixel ratio 1.
- `prefers-reduced-motion` stops the dust, the idle rocking and the camera sway.
- When WebGL is unavailable, the page shows the `#nogl` message instead of a blank screen.
- This is one of six ThreeJS glass pieces. Keep its dark optics-bench look distinct from the others.

## Deployment and visit counter

The site is served by the shared `threejs-sites` Cloudflare Worker, deployed from the `stl-edge` repository. The Worker answers `/api/visits` and holds the D1 binding `DB` (database `sudarshantechlabs-visits`); this page counts in the row `prismsplit`. `functions/api/visits.js` is the older Cloudflare Pages version of the endpoint, kept but not deployed: changing it does not change the live site.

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
for n in EffectComposer Pass ShaderPass MaskPass; do
  curl -sSf "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/$n.js" \
    | sed -e "s|from 'three'|from './three.module.js'|" -e "s|from '../shaders/CopyShader.js'|from './CopyShader.js'|" > "checks/vendor/$n.js"
done
curl -sSfo checks/vendor/CopyShader.js https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/shaders/CopyShader.js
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
node render-check.mjs ../index.html                    # exit 0: edge lines coincide with the faces and the faces are offset; the composer buffer has 4x MSAA; resize leaves the bloom size alone
node render-check.mjs ../index.html --control          # control, exit 1: the polygon offset stripped, so the coincident lines fight the faces
node render-check.mjs ../index.html --control-samples  # control, exit 1: the supplied buffer stripped, falling back to r170's default with no MSAA
node tonemap-check.mjs            # exit 0: r170 still gates material tone mapping on the render target, everything composes into one, and no material sets toneMapped: false
node tonemap-check.mjs --control  # control, exit 1: a toneMapped: false put back
```

`render-check.mjs` builds the real `ExtrudeGeometry` and `EdgesGeometry` and the real `EffectComposer` — all CPU-side, no GPU needed — and runs the page's own optics block, prism section, composer section and `resize` body. Keep the `/* ---------- the prism:`, `/* ---------- light: additive`, `/* ---------- composer:` and `function resize() {` text it cuts on, and build the composer before adding any pass.

`aim-check.mjs` runs the page's own pointermove handler, taken from between the `aim:start` and
`aim:end` markers, against stub pointer events. Keep those two markers.

A shader error does not show up in these checks. It only appears in the browser console, so serve the folder (`python3 -m http.server -b 127.0.0.1`) and ask the owner to confirm the render. The bind address is not optional: `http.server` listens on every interface by default and serves dot-directories, so without it anyone on the same network can read the whole repository folder, generated local state and caches included. Do not use browser automation, screenshots, recordings or traces unless the project owner explicitly authorizes that exact action in the current request.

## Repository safety

- Use `SUDARSHANCHAUDHARI <sunny.sudarshan@gmail.com>` for Git operations.
- Stage files explicitly; do not use `git add .`.
- Never commit `.env*`, credentials, private keys, host-local state, or generated caches.
- This repository is **public**: the project owner approved public visibility on 2026-12-04. Everything committed here is world-readable, so never add anything that should not be.
- Do not add GitHub Actions workflows.

## Open code-review findings (2026-11-12)

Found by reading the code on 2026-11-12. All items are struck through: fixed on 2026-12-04, with the fixes confirmed still present in the code on 2026-12-23. None has been confirmed on screen by the owner. Fix only what he confirms on screen. "Verified" means checked in the code and r170 source; the rest are reviewer findings or suspicions not yet seen in a browser.

- ~~Medium (verified): aiming is impossible on touch. `aimTarget` only updates on pointermove when not dragging, and touch pointermove only follows pointerdown, which sets dragging.~~ **Fixed 2026-12-04.** A mouse keeps its two states (hover aims, drag turns); touch and pen aim and turn in one drag, because they have no hover. Covered by `checks/aim-check.mjs`, which runs the real handler.
- ~~Flicker (verified): EdgesGeometry lines sit exactly on the prism faces and fight it for depth; EffectComposer target has no MSAA, so `antialias:true` does nothing and edges crawl.~~ **Fixed 2026-12-04, still to be confirmed on screen.** Both halves measured first: all 54 edge-line vertices are at distance exactly 0 from the mesh faces, and `new EffectComposer(renderer)` gives both its buffers `samples 0`. The prism material now offsets its polygons so the lines win the depth test, and the page supplies the composer buffer with `samples: 4`. Covered by `checks/render-check.mjs`, with `--control` and `--control-samples`. Whether the crawl is gone **on screen** is not settled: no check here rasterises anything.
- ~~Low: extra `bloom.setSize(w, h)` halves bloom resolution on high-DPI~~ **Fixed 2026-12-04**, in the same PR, because it is one line inside the composer block that was being changed. `composer.setSize` already sizes every pass in device pixels. Covered by check 4 in `checks/render-check.mjs`.
- ~~Low: `toneMapped:false` on beams has no effect under OutputPass.~~ **Fixed 2026-12-04, confirmed in r170 first.** `WebGLPrograms.getParameters` reads `if (material.toneMapped) { if (currentRenderTarget === null || currentRenderTarget.isXRRenderTarget === true) toneMapping = renderer.toneMapping; }` (`three.module.js:20768`), and every pass of an `EffectComposer` draws into a render target — so no material on this page was tone mapped at that stage, whatever its flag said, and `OutputPass` tone maps the composed image for everything at once. The three dead flags are gone, each replaced by a comment. Keeping the beams out of tone mapping is **not possible** in this pipeline: it would mean drawing them after `OutputPass`, which also takes them out of the bloom they rely on. Covered by `checks/tonemap-check.mjs`, with `--control`.
- ~~Low: `RGBELoader().load` has no onError, so a failed HDR shows no message and the blob URL is never revoked.~~ **Fixed 2026-12-04.** The fetch's own `.catch` cannot see a loader failure, so a bad decode was silent and the blob URL leaked. The handler revokes the URL and says the prism will not reflect the room.
