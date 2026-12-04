// Known-answer checks for how index.html is put on screen, against real three.js r170. None of this
// needs a GPU: ExtrudeGeometry and EdgesGeometry are CPU geometry, and EffectComposer's constructor
// asks nothing of the renderer but getPixelRatio, getSize and some plain objects.
//
// 1. The prism's edge lines really do lie on its faces -- the premise of the depth fight, measured
//    from the real geometry rather than assumed -- and the prism's material therefore offsets its
//    polygons so the lines win the depth test.
// 2. r170's default composer buffer has samples 0, which is why the page supplies its own.
// 3. The page's composer gives both buffers MSAA and keeps it through a resize.
// 4. resize() leaves the bloom pass's size to composer.setSize, so its mips stay at device
//    resolution instead of being halved on a retina screen.
// --control         strips the polygon offset, which must fail check 1.
// --control-samples strips the supplied buffer, which must fail check 3.
//
// Like the other checks here, this runs slices of the page with `new Function`, so what is tested is
// the repository's own code and not a copy of it that can drift.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from './vendor/three.module.js';
import { EffectComposer } from './vendor/EffectComposer.js';

const CONTROL = process.argv.includes('--control');
const CONTROL_SAMPLES = process.argv.includes('--control-samples');
const page = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? new URL('../index.html', import.meta.url);
const src = readFileSync(page, 'utf8');

// cut: the text between two markers, not including either. section: the same but keeping the opening
// marker, for the `/* ---------- ... ---------- */` section comments, which are whole comments.
const cut = (from, to, what) => {
  const a = src.indexOf(from), b = src.indexOf(to, a + from.length);
  assert.ok(a >= 0 && b > a, `${what} not found in the page; keep the "${from}" marker`);
  return src.slice(a + from.length, b);
};
const section = (from, to, what) => {
  const a = src.indexOf(from), b = src.indexOf(to, a + from.length);
  assert.ok(a >= 0 && b > a, `${what} not found in the page; keep the "${from}" section comment`);
  return src.slice(a, b);
};

// 1. The edge lines sit on the faces, so the faces must be offset.
{
  // Same cut as optics-check.mjs: skip the rest of the marker's own comment line.
  const om = src.match(/optics:start[^\n]*\n([\s\S]*?)\n\/\* optics:end/);
  assert.ok(om, 'the optics block was not found in the page; keep the optics:start and optics:end markers');
  const { prismVerts } = new Function(`${om[1]}\nreturn { prismVerts };`)();
  let prismSrc = section('/* ---------- the prism:', '/* ---------- light: additive', 'the prism section');
  if (CONTROL) {
    const stripped = prismSrc.replace(/\n\s*polygonOffset: true, polygonOffsetFactor: [\d.]+, polygonOffsetUnits: [\d.]+,/, '');
    assert.notEqual(stripped, prismSrc, 'control: the polygon offset was not found in the page');
    prismSrc = stripped;
  }
  const scene = new THREE.Group();
  const { prismMat, edgeMat, buildPrism, prism } = new Function('THREE', 'prismVerts', 'scene',
    `${prismSrc}\nreturn { prismMat, edgeMat, buildPrism, prism };`)(THREE, prismVerts, scene);

  buildPrism(1);
  const mesh = prism.children.find((o) => o.isMesh);
  const lines = prism.children.find((o) => o.isLineSegments);
  assert.ok(mesh && lines, 'the prism no longer builds a mesh and a LineSegments');

  // Distance from each edge-line vertex to the nearest point of the mesh's surface. If the lines are
  // coincident with the faces this is 0 to floating point, and that is the depth fight.
  const tri = new THREE.Triangle(), closest = new THREE.Vector3(), v = new THREE.Vector3();
  const mp = mesh.geometry.attributes.position, mi = mesh.geometry.index;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const lp = lines.geometry.attributes.position;
  let worst = 0;
  for (let i = 0; i < lp.count; i++) {
    v.fromBufferAttribute(lp, i);
    let best = Infinity;
    const faces = mi ? mi.count / 3 : mp.count / 3;
    for (let f = 0; f < faces; f++) {
      const i0 = mi ? mi.getX(f * 3) : f * 3, i1 = mi ? mi.getX(f * 3 + 1) : f * 3 + 1, i2 = mi ? mi.getX(f * 3 + 2) : f * 3 + 2;
      tri.set(a.fromBufferAttribute(mp, i0), b.fromBufferAttribute(mp, i1), c.fromBufferAttribute(mp, i2));
      tri.closestPointToPoint(v, closest);
      best = Math.min(best, closest.distanceTo(v));
      if (best < 1e-12) break;
    }
    worst = Math.max(worst, best);
  }
  assert.ok(worst < 1e-6, `an edge vertex sits ${worst.toExponential(2)} off the prism's surface; this check assumes they are coincident`);

  // Coincident lines and faces fight for depth: a line and a triangle do not interpolate depth the
  // same way, and depthFunc is LessEqualDepth, so at equal depth the line wins in some pixels only.
  assert.equal(edgeMat.depthFunc, THREE.LessEqualDepth, 'the edge material no longer uses the default depthFunc; re-derive this check');
  assert.ok(prismMat.polygonOffset === true, 'the prism faces are not offset, so the coincident edge lines fight them for depth and crawl');
  assert.ok(prismMat.polygonOffsetFactor > 0 && prismMat.polygonOffsetUnits > 0,
    `polygon offset is ${prismMat.polygonOffsetFactor}/${prismMat.polygonOffsetUnits}; it must push the faces away from the camera, not toward it`);
  // The offset has to be on the faces. WebGL's polygon offset applies to filled triangles only, so
  // putting it on the line material would silently do nothing.
  assert.ok(edgeMat.polygonOffset !== true, 'polygon offset on a LineSegments material does nothing in WebGL; offset the faces instead');
  console.log(`edges ok: ${lp.count} edge vertices all within ${worst.toExponential(1)} of the faces, faces offset ${prismMat.polygonOffsetFactor}/${prismMat.polygonOffsetUnits} so the lines win`);
}

// A renderer stub. The page caps its pixel ratio at 2, so these are retina sizes.
const DPR = 2, CSS_W = 800, CSS_H = 600;
const renderer = {
  getPixelRatio: () => DPR,
  getSize: (v) => v.set(CSS_W, CSS_H),
  getDrawingBufferSize: (v) => v.set(CSS_W * DPR, CSS_H * DPR),
};

// 2. What r170's default costs.
{
  const bare = new EffectComposer(renderer);
  assert.equal(bare.renderTarget1.samples, 0, 'r170 EffectComposer now gives its default buffer MSAA; this check and the page comment are out of date');
  assert.equal(bare.renderTarget1.texture.type, THREE.HalfFloatType, 'the default buffer is no longer HalfFloat; check the bloom pass still has its headroom');
  console.log('default EffectComposer buffer: samples 0, HalfFloat - so the page must supply its own');
}

// 3. What the page does. The section is cut down to just before the first pass is added: the passes
//    play no part in this and dragging them in would mean vendoring three more modules.
{
  const a = src.indexOf('/* ---------- composer:');
  const b = src.indexOf('composer.addPass', a);
  assert.ok(a > 0 && b > a, 'the composer section was not found in the page; keep that section comment');
  let code = src.slice(a, b);
  if (CONTROL_SAMPLES) {
    code = code.replace(/const composer = new EffectComposer\([\s\S]*?\);/, 'const composer = new EffectComposer(renderer);');
    assert.ok(/new EffectComposer\(renderer\);/.test(code), 'control: could not strip the supplied buffer');
  }
  const composer = new Function('THREE', 'EffectComposer', 'renderer', `${code}; return composer;`)(THREE, EffectComposer, renderer);
  const s1 = composer.renderTarget1.samples, s2 = composer.renderTarget2.samples;
  assert.ok(s1 >= 4, `the composer's buffer has samples ${s1}: the prism edges get no antialiasing at all`);
  assert.equal(s2, s1, `the two buffers disagree: ${s1} and ${s2}. Passes alternate between them, so the picture would change on every pass`);
  assert.equal(composer.renderTarget1.texture.type, THREE.HalfFloatType, 'the supplied buffer is not HalfFloat; the bloom pass needs the headroom');
  composer.setSize(CSS_W, CSS_H);
  assert.equal(composer.renderTarget1.samples, s1, 'setSize dropped the MSAA');
  assert.equal(composer.renderTarget2.samples, s1, 'setSize dropped the MSAA on the second buffer');
  assert.equal(composer.renderTarget1.width, CSS_W * DPR, `buffer is ${composer.renderTarget1.width} wide, expected ${CSS_W * DPR} at pixel ratio ${DPR}`);
  console.log(`page composer ok: ${s1}x MSAA on both buffers, HalfFloat, kept through setSize at ${composer.renderTarget1.width}x${composer.renderTarget1.height}`);
}

// 4. resize() must not size the bloom pass itself. composer.setSize already calls setSize on every
//    pass with the device-pixel size; calling bloom.setSize again with CSS pixels halves its mips.
{
  const resize = cut('function resize() {', '\n}', 'the resize function');
  assert.ok(/composer\.setSize\(/.test(resize), 'resize no longer sizes the composer');
  assert.ok(!/bloom\.setSize\(/.test(resize),
    'resize calls bloom.setSize itself; composer.setSize has already done it in device pixels, so this halves the bloom mips on a retina screen');
  console.log('resize ok: the bloom pass is sized by composer.setSize alone, in device pixels');
}
