# ThreeJSPrismSplit

**Live demo:** https://prismsplit-three.sudarshantechlabs.com

![License: MIT](https://img.shields.io/badge/license-MIT-green) ![three.js r170](https://img.shields.io/badge/three.js-r170-black) ![WebGL](https://img.shields.io/badge/platform-WebGL-blue)

> A glass prism in a dark room splitting a white beam into a ray-traced rainbow, rendered live with three.js.

ThreeJSPrismSplit is a single-page WebGL piece. One beam of white light crosses a concrete bench in a dark studio, enters a glass prism and fans out into the spectrum. Move the pointer to change the beam's angle, drag to turn the prism, and widen the fan with the Spread control.

## Screenshots

![ThreeJSPrismSplit screenshot 1](screenshots/screenshot-1.jpg)
![ThreeJSPrismSplit screenshot 2](screenshots/screenshot-2.jpg)
![ThreeJSPrismSplit screenshot 3](screenshots/screenshot-3.jpg)

## Overview

Part of the ThreeJS series of glass studies (GlassGarden, TorusDrift, LiquidGlass, PrismSplit, IceStack, PaperLens). PrismSplit is the dark, physical one: the rainbow is not painted on. Every frame, 40 wavelengths from 400 to 700 nm are traced through the prism with Snell's law and a wavelength-dependent refractive index, including total internal reflection.

## Features

- Real 2D ray optics: Snell's law at each face, total internal reflection, and Cauchy's equation for the refractive index of crown glass.
- 40 wavelengths per frame, each drawn in its own colour; inside the prism they add back up to white.
- Beams drawn as glowing strips with drifting dust, a glow where each colour reaches the edge, and bloom post-processing.
- A beveled glass prism (`MeshPhysicalMaterial` with transmission and clear coat) with a faint edge line, standing on a photographed brushed-concrete bench seen from above.
- Lit by a real place: a 360° HDR photo of a small dark studio with one softbox, turned down so the beam stays the brightest thing. The prism's faces mirror the softbox and the black curtains.
- Where the beam grazes the bench, the rainbow lands on the concrete as a thin wash tinted by the concrete's own colour.
- Move the pointer to change the beam angle; drag to turn the prism; Spread exaggerates dispersion from 1× to 10×.
- A live readout of prism angle, beam angle and the index range.
- The prism rocks gently on its own after 5 seconds without input.
- Reduced-motion support: with `prefers-reduced-motion`, the dust, rocking and camera sway stop.
- A plain message instead of a blank screen when WebGL is not available.

## Usage

```sh
git clone https://github.com/SUDARSHANCHAUDHARI/ThreeJSPrismSplit.git
cd ThreeJSPrismSplit
python3 -m http.server 8080
# open http://localhost:8080
```

Requirements: a current browser with WebGL 2, an internet connection, and a static server such as the one above. The page fetches its HDR light from `textures/`, which browsers block for a file opened straight from disk. three.js and the fonts load from a CDN.

## How It Works

- **Optics.** A plain-JavaScript block (between the `optics:start` and `optics:end` markers) holds the triangle, edge hits, outward normals, refraction, reflection and the Cauchy index. The beam aims at the left face at about 21.7°, the minimum-deviation angle for this glass. Aiming at the prism's centre would send the light into the base, where it reflects and the colours cancel out.
- **Light.** Each traced segment becomes one instance of an `InstancedMesh` strip with additive blending; a second instanced mesh draws the glows. The same strips, laid on the bench and multiplied by the concrete photo, draw the wash.
- **Room.** `textures/studio_small_03_1k.hdr.b64.txt` is the Poly Haven "Studio Small 03" HDR, stored as base64 text. The page decodes it, hands it to `RGBELoader` as a blob URL and sets it as `scene.environment`. `scene.environmentRotation.x = π/2` tips the room so its ceiling faces the camera, which looks straight down; `scene.environmentIntensity` is 0.06.
- **Bench.** A plane with Poly Haven "Brushed Concrete" colour, normal (OpenGL) and roughness maps from `textures/`, repeated by `tileRepeat()` so one 2.5 m tile spans 8 units on any screen. It sits just behind the prism's back face and is opaque, so the prism refracts it.
- **Glow.** `EffectComposer` with `RenderPass`, `UnrealBloomPass` and `OutputPass`.

## References

- three.js example: [glTF dispersion](https://threejs.org/examples/#webgl_loader_gltf_dispersion)
- three.js example: [volume caustics (WebGPU)](https://threejs.org/examples/#webgpu_volume_caustics)
- Wavelength to RGB after Dan Bruton's approximation

## Tech Stack

- [three.js](https://threejs.org/) r170, loaded as ES modules from jsDelivr through an import map, with its post-processing add-ons
- GLSL (WebGL 2)
- HTML and CSS, no framework and no build step
- Fonts: IBM Plex Sans Condensed and IBM Plex Mono from Google Fonts
- HDRI and textures in `textures/`: [Studio Small 03](https://polyhaven.com/a/studio_small_03) and [Brushed Concrete](https://polyhaven.com/a/brushed_concrete) from [Poly Haven](https://polyhaven.com/) (CC0)
- Node checks in `checks/` run against three.js r170 (MIT), fetched into `checks/vendor/` and not committed

## Deployment

Served by the shared **threejs-sites** Cloudflare Worker at
**https://prismsplit-three.sudarshantechlabs.com**. A push to `main` does not deploy: after a change, redeploy from the `stl-edge` repo.

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Framework preset | None |
| Build command | (empty, there is no build) |
| Build output directory | `/` |

`_headers` adds the security headers. There is no `_redirects`: it is one page with no routes.

**Visit counter.** `functions/api/visits.js` is a Cloudflare Pages Function at `/api/visits` (GET reads, POST adds one). The page counts one visit per browser per day and shows the total in the top-right corner. The count is stored in the shared D1 database `sudarshantechlabs-visits`, bound to the Pages project as `DB`, in the row `prismsplit`; the table creates itself. Without the binding, or on a local server, the counter simply stays hidden.

## License

MIT © 2026 Sudarshan Kishor Chaudhari (SudarshanTechLabs) — see [LICENSE](LICENSE).

The HDRI and textures in `textures/` are from Poly Haven under CC0 (public domain). three.js is MIT-licensed © three.js authors.

---

## About

I'm Sudarshan Kishor Chaudhari, a Senior Quality Engineer, Test Automation specialist, and AI systems builder based in Bangkok, Thailand.

I have 13+ years of experience in software quality engineering, working across SaaS, fintech, gaming, web, mobile, cloud, and digital signage platforms. My background combines hands-on test automation with QA leadership, test strategy, CI/CD, release quality, production investigation, and cross-platform validation.

Alongside my professional QA career, I run [SudarshanTechLabs](https://sudarshantechlabs.com/), my independent engineering and product lab where I design, build, test, and ship software across Android, web, AI, cybersecurity, developer tooling, and cross-platform applications.

### What I work on

- ⚙️ **Quality Engineering & Test Automation** — Playwright, Selenium, Cypress, Appium, API testing, automation frameworks, end-to-end testing, CI/CD, release gates, GitHub Actions, risk-based testing, and production validation
- 🤖 **AI Systems & Automation** — AI agents, multi-agent orchestration, MCP servers, AI-assisted QA, prompt tooling, developer workflows, automation systems, and Claude Code plugins
- 📱 **Mobile & Cross-Platform Applications** — Android applications built with Kotlin and Jetpack Compose, Google Play releases, automated build and publishing pipelines, and cross-platform development spanning iOS, web, Windows, and macOS
- 🌐 **Web Applications & Platforms** — Full-stack applications using Next.js, TypeScript, Firebase, Cloudflare, REST APIs, and modern web infrastructure
- 🛠️ **Developer Tooling & CLI Engineering** — Rust, Python, TypeScript, CLI utilities, multi-repository tooling, build automation, release tooling, and engineering productivity systems
- 🛡️ **Cybersecurity & Observability** — Threat detection, log analysis, security auditing, vulnerability assessment, monitoring, and security-focused developer tools
- 📺 **Digital Signage & Device Platforms** — Content validation, playback testing, device compatibility, production investigation, monitoring, and QA across diverse hardware and operating-system environments

My work sits at the intersection of quality engineering, automation, AI, and software development. I approach products with a QA mindset from the beginning: understanding failure modes, designing for testability, automating repetitive work, and building release confidence into the engineering process.

Through SudarshanTechLabs, I also build products and tools from idea to production, covering architecture, development, testing, CI/CD, release automation, monitoring, and ongoing maintenance.

🌐 [sudarshantechlabs.com](https://sudarshantechlabs.com/) · 💼 [LinkedIn](https://linkedin.com/in/sudarshan-chaudhari) · 🐙 [GitHub](https://github.com/SUDARSHANCHAUDHARI) · ✉️ [sunny.sudarshan@gmail.com](mailto:sunny.sudarshan@gmail.com)
