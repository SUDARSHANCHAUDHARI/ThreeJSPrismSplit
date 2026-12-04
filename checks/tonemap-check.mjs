// Known-answer check for index.html: no material here may carry toneMapped: false, because it cannot
// do anything, and a flag that looks like it is working is worse than no flag.
//
// r170 applies a material's own tone mapping only when it is drawing to the canvas. From
// WebGLPrograms.getParameters:
//
//     if ( material.toneMapped ) {
//         if ( currentRenderTarget === null || currentRenderTarget.isXRRenderTarget === true ) {
//             toneMapping = renderer.toneMapping;
//
// Every pass of an EffectComposer draws into a render target, so for this page that branch is never
// taken and no material is tone mapped at that stage, whatever its flag says. OutputPass tone maps the
// finished image for everything at once.
//
//  1. r170 still gates material tone mapping on the render target being null.
//  2. The page still composes through an EffectComposer with an OutputPass, so that gate always closes.
//  3. No material in the page sets toneMapped: false.
//
// Usage, from checks/: node tonemap-check.mjs [../index.html] [--control]
// --control puts a toneMapped: false back and must fail.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? new URL('../index.html', import.meta.url);
let src = readFileSync(page, 'utf8');
if (process.argv.includes('--control')) {
  src = src.replace('  depthTest: false,\n  // No toneMapped: false; see the note on the beam material above.', '  depthTest: false,\n  toneMapped: false,');
}
const three = readFileSync(new URL('./vendor/three.module.js', import.meta.url), 'utf8');

// 1
assert.ok(
  /if \( material\.toneMapped \) \{\s*if \( currentRenderTarget === null \|\| currentRenderTarget\.isXRRenderTarget === true \) \{\s*toneMapping = renderer\.toneMapping;/.test(three),
  'r170 no longer gates material tone mapping on the render target; re-derive whether toneMapped matters here',
);
console.log('r170 ok: a material is tone mapped only when the render target is null');

// 2
assert.ok(/new EffectComposer\(/.test(src), 'the page no longer uses an EffectComposer, so material tone mapping would apply again');
assert.ok(/composer\.addPass\(new OutputPass\(\)\)/.test(src), 'the page no longer ends with an OutputPass, which is what tone maps the composed image');
assert.ok(/renderer\.toneMapping = THREE\.ACESFilmicToneMapping/.test(src), 'the renderer no longer sets a tone mapping for OutputPass to read');
// Nothing may render straight to the canvas, or the gate would open for that pass.
const direct = [...src.matchAll(/renderer\.render\(/g)].length;
assert.equal(direct, 0, `the page calls renderer.render ${direct} times; anything drawn straight to the canvas would be tone mapped per material`);
console.log('page ok: everything composes through EffectComposer into a target, then one OutputPass');

// 3
/* Count only real code. The comments that replaced these flags name them, so counting the raw file
   finds its own explanation and reports the fault it documents -- which is exactly what happened the
   first time this check ran. */
const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
const flags = [...code.matchAll(/toneMapped:\s*false/g)].length;
assert.equal(flags, 0, `${flags} material(s) still set toneMapped: false, which does nothing under the composer and reads as though it works`);
console.log('materials ok: no toneMapped: false anywhere');
console.log('prismsplit tonemap-check: all passed');
