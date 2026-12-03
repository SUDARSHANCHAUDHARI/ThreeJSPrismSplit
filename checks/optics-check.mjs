// Known-answer check for index.html: runs the page's own optics block (between "optics:start" and
// "optics:end") against textbook answers, and checks the new bench and room-turn maths against three.js r170.
// Run from checks/: node optics-check.mjs ../index.html            (must pass)
//                   node optics-check.mjs ../index.html --control  (Snell's law with the indices swapped: must fail)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from './vendor/three.module.js';

const [page] = process.argv.slice(2);
const html = readFileSync(page, 'utf8');
const m = html.match(/optics:start[^\n]*\n([\s\S]*?)\n\/\* optics:end/);
assert.ok(m, 'optics block not found in the page');
let src = m[1];
if (process.argv.includes('--control')) {
  assert.ok(src.includes('const eta = n1 / n2'), 'control: expected Snell term not found');
  src = src.replace('const eta = n1 / n2', 'const eta = n2 / n1');
}
const O = new Function(`${src}\nreturn { prismVerts, hitEdges, outwardNormal, refract, iorFor, trace, toBox, benchZ, tileRepeat };`)();
const deg = (r) => (r * 180) / Math.PI;
const rad = (d) => (d * Math.PI) / 180;
const ang = (v) => Math.atan2(v.y, v.x);

// 1. Normal incidence passes straight through.
const s = O.refract({ x: 0, y: -1 }, { x: 0, y: 1 }, 1, 1.5);
assert.ok(Math.abs(s.x) < 1e-12 && Math.abs(s.y + 1) < 1e-12, 'normal incidence bent');

// 2. Snell at 30° into n = 1.5: sin(r) = sin(30°) / 1.5 = 1/3, r = 19.471°.
const d30 = { x: Math.sin(rad(30)), y: -Math.cos(rad(30)) };
const r30 = O.refract(d30, { x: 0, y: 1 }, 1, 1.5);
assert.ok(Math.abs(deg(Math.asin(r30.x)) - 19.4712) < 1e-3, `refraction angle ${deg(Math.asin(r30.x)).toFixed(4)}°, expected 19.4712°`);

// 3. Total internal reflection: glass to air past the critical angle asin(1/1.5) = 41.81° returns null.
const d45 = { x: Math.sin(rad(45)), y: Math.cos(rad(45)) };
assert.equal(O.refract(d45, { x: 0, y: 1 }, 1.5, 1), null, 'no total internal reflection at 45° in n = 1.5');
assert.notEqual(O.refract({ x: Math.sin(rad(40)), y: Math.cos(rad(40)) }, { x: 0, y: 1 }, 1.5, 1), null, 'TIR below the critical angle');

// 4. Minimum deviation of a 60° prism, n = 1.5: D = 2 asin(n sin 30°) - 60° = 37.181°, at incidence asin(0.75).
const v = O.prismVerts({ x: 0, y: 0 }, 2, 0);
const face = 0;   // edge v0 -> v1
const nOut = O.outwardNormal(v, face);
const mid = { x: (v[0].x + v[1].x) / 2, y: (v[0].y + v[1].y) / 2 };
const inc = Math.asin(0.75);
// Incoming direction makes angle `inc` with the inward normal, turned toward the prism's base.
const nIn = { x: -nOut.x, y: -nOut.y };
let best = null;
for (const sign of [1, -1]) {
  const a = ang(nIn) + sign * inc;
  const dir = { x: Math.cos(a), y: Math.sin(a) };
  const src0 = { x: mid.x - dir.x * 5, y: mid.y - dir.y * 5 };
  const res = O.trace(src0, dir, v, 1.5, { x0: -50, x1: 50, y0: -50, y1: 50 });
  if (res.miss || !res.exitDir) continue;
  let dev = Math.abs(deg(ang(res.exitDir) - a));
  if (dev > 180) dev = 360 - dev;
  if (!best || dev < best) best = dev;
}
assert.ok(best !== null, 'beam at minimum-deviation incidence did not get through the prism');
assert.ok(Math.abs(best - 37.181) < 0.01, `minimum deviation ${best.toFixed(3)}°, expected 37.181°`);

// 5. Dispersion: violet bends more than red; Cauchy n(400) > n(700) for every spread.
for (const k of [1, 4, 10]) assert.ok(O.iorFor(400, k) > O.iorFor(700, k), `no dispersion at spread ${k}`);

// 6. The page's own beam (aimed at 21.7° onto the left face): every colour leaves, violet deviated more than red.
{
  const vp = O.prismVerts({ x: -0.5, y: 0 }, 2.5, 0);
  const target = { x: vp[0].x + (vp[1].x - vp[0].x) * 0.55, y: vp[0].y + (vp[1].y - vp[0].y) * 0.55 };
  const a = rad(21.7), dir = { x: Math.cos(a), y: Math.sin(a) };
  const src0 = { x: target.x - dir.x * 6, y: target.y - dir.y * 6 };
  const box = { x0: -8, x1: 8, y0: -5, y1: 5 };
  const red = O.trace(src0, dir, vp, O.iorFor(700, 4), box), violet = O.trace(src0, dir, vp, O.iorFor(400, 4), box);
  assert.ok(red.exitDir && violet.exitDir, 'a colour is trapped in the prism');
  assert.ok(Math.abs(ang(violet.exitDir) - a) > Math.abs(ang(red.exitDir) - a), 'violet not deviated more than red');
}

// 7. Bench: the prism's back face (half the extrude depth 0.9 * side, plus bevel 0.02 * side) is in front of it.
for (const side of [0.8, 1.7, 2.9, 4]) assert.ok(O.benchZ(side) < -(side * 0.45 + side * 0.02), `prism cuts the bench at side ${side}`);
// Tile mapping: texture coordinate = world / tile + 0.5 at the bench's corners, for the bench and the wash alike.
for (const [w, h] of [[8, 13], [20, 9]]) {
  const r = O.tileRepeat(w, h, 8);
  const uAtRight = 1 * r.rx + r.ox;   // geometry u = 1 at x = +w/2
  assert.ok(Math.abs(uAtRight - (w / 2 / 8 + 0.5)) < 1e-12, `bench and wash photo mappings disagree at ${w} x ${h}`);
}

// 8. Room turn: with scene.environmentRotation.x as in the page, three.js looks up the room's ceiling (+y in the
//    photo) for the direction toward the camera (+z), so the bench is lit from above like a real table.
const turnSrc = html.match(/scene\.environmentRotation\.x = ([^;]+);/);
assert.ok(turnSrc, 'environmentRotation.x not found in the page');
const turn = new Function('Math', `return ${turnSrc[1]};`)(Math);
const e1 = new THREE.Euler(turn, 0, 0);
e1.x *= -1; e1.y *= -1; e1.z *= -1;   // as WebGLRenderer's refreshUniformsCommon does for a PMREM map
const up = new THREE.Vector3(0, 0, 1).applyMatrix3(new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(e1)));
assert.ok(up.y > 0.999, `toward-camera looks up ${up.x.toFixed(3)}, ${up.y.toFixed(3)}, ${up.z.toFixed(3)} in the photo, not its ceiling`);
const SOFTBOX = new THREE.Vector3(-0.1165, 0.6626, -0.7399);   // brightest 0.05% of studio_small_03_1k.hdr (hdr-check.mjs)
const inv = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(e1)).invert();
const box = SOFTBOX.clone().applyMatrix3(inv);
assert.ok(box.z > 0.5, 'softbox is not above the bench');

console.log(`optics ok: Snell 19.471°, TIR past 41.81°, minimum deviation ${best.toFixed(3)}° (37.181° expected), violet bends more than red; bench behind the prism; room ceiling toward the camera, softbox at ${box.x.toFixed(3)}, ${box.y.toFixed(3)}, ${box.z.toFixed(3)}`);
