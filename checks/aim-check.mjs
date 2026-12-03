// Behaviour check for the page's pointermove handler (between "aim:start" and "aim:end").
//
// The handler is the whole of the touch-aiming contract, and it is easy to break back to the
// version where `aimTarget` sat in an `else`: that reads fine, and is unreachable on a phone,
// because touch fires pointermove only between pointerdown and pointerup and pointerdown sets
// `dragging`. So this runs the real handler source against stub pointer events rather than
// asserting on its text.
//
//   node aim-check.mjs ../index.html             exit 0
//   node aim-check.mjs ../index.html --control   exit 1 (the old else-branch handler must fail)

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const [page, ...flags] = process.argv.slice(2);
const control = flags.includes('--control');
const html = readFileSync(page, 'utf8');

const m = html.match(/aim:start[^\n]*\n([\s\S]*?)\n\/\* aim:end/);
assert.ok(m, 'could not find the aim:start / aim:end block in the page');

// The old, broken shape, used only as the control.
const BROKEN = `
canvas.addEventListener('pointermove', (e) => {
  lastTouch = performance.now();
  if (dragging) {
    angleTarget += ((e.clientX - lastX) / window.innerWidth) * Math.PI * 1.4;
    lastX = e.clientX;
  } else {
    aimTarget = THREE.MathUtils.clamp(0.5 - e.clientY / window.innerHeight, -0.4, 0.4);
  }
});`;

const src = control ? BROKEN : m[1];

// Build the handler with just enough of the page's world around it. The page's variables
// (aimTarget, angleTarget, lastX, lastTouch, dragging) live on `box` and are reached through
// `with`, so the handler source runs unmodified and the test can read the results back.
// `src` is the repository's own index.html, not input from anywhere else.
function makeHandler() {
  const THREE = { MathUtils: { clamp: (v, lo, hi) => Math.min(hi, Math.max(lo, v)) } };
  const window = { innerWidth: 1000, innerHeight: 1000 };
  const performance = { now: () => 0 };
  let handler = null;
  const canvas = { addEventListener: (type, fn) => { if (type === 'pointermove') handler = fn; } };
  const box = { aimTarget: 0, angleTarget: 0, lastX: 0, lastTouch: 0, dragging: false };
  const register = new Function('canvas', 'THREE', 'window', 'performance', 'box', `with (box) { ${src} }`);
  register(canvas, THREE, window, performance, box);
  assert.ok(typeof handler === 'function', 'the block did not register a pointermove listener');
  return { handler, box };
}

function fire({ pointerType, clientY, clientX = 500, dragging, lastX = 500 }) {
  const { handler, box } = makeHandler();
  box.dragging = dragging;
  box.lastX = lastX;
  box.aimTarget = 0;
  box.angleTarget = 0;
  handler({ pointerType, clientX, clientY });
  return box;
}

// 1. Mouse hover (no button down) aims the beam. This always worked.
let r = fire({ pointerType: 'mouse', clientY: 200, dragging: false });
assert.ok(r.aimTarget > 0.29, `mouse hover should aim up, aimTarget ${r.aimTarget}`);

// 2. Mouse drag turns the prism and leaves the aim alone, so a sideways drag does not also
//    throw the beam up or down.
r = fire({ pointerType: 'mouse', clientY: 200, clientX: 600, dragging: true, lastX: 500 });
assert.ok(r.angleTarget > 0, `mouse drag should turn the prism, angleTarget ${r.angleTarget}`);
assert.equal(r.aimTarget, 0, `mouse drag must not move the aim, aimTarget ${r.aimTarget}`);

// 3. The defect: touch only ever moves while dragging, so a touch drag must aim as well as turn.
r = fire({ pointerType: 'touch', clientY: 200, clientX: 600, dragging: true, lastX: 500 });
assert.ok(r.aimTarget > 0.29, `touch drag must aim the beam, aimTarget ${r.aimTarget}`);
assert.ok(r.angleTarget > 0, `touch drag must still turn the prism, angleTarget ${r.angleTarget}`);

// 4. Pen behaves like touch: it has no hover state here either.
r = fire({ pointerType: 'pen', clientY: 800, clientX: 500, dragging: true, lastX: 500 });
assert.ok(r.aimTarget < -0.29, `pen drag must aim the beam down, aimTarget ${r.aimTarget}`);

// 5. The clamp still holds at the extremes.
r = fire({ pointerType: 'touch', clientY: -5000, dragging: true });
assert.equal(r.aimTarget, 0.4, `aim must clamp at +0.4, got ${r.aimTarget}`);
r = fire({ pointerType: 'touch', clientY: 5000, dragging: true });
assert.equal(r.aimTarget, -0.4, `aim must clamp at -0.4, got ${r.aimTarget}`);

console.log('aim: mouse hover aims, mouse drag turns only, touch and pen drag aim and turn, clamp holds: ok');
