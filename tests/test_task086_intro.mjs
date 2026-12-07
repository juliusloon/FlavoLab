// TASK-086: the componentized intro scene (portal IntroPage.vue) must match the
// legacy /lab/ entry under the same fresh seed and journey (#/intro/1 -> 2 -> 3 -> stage).
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {freshState, STORAGE_KEY} from '../portal/legacy/student/lab-state.js';
import {assertIndependentLegacyPage, checkIndependentLegacyBaseline, legacyParityOutput, requireIndependentLegacyUrl} from './legacy-parity-baseline.mjs';

const url = process.env.FRONTEND_URL || 'http://127.0.0.1:8789/';
const legacy = requireIndependentLegacyUrl('TASK-086 intro parity');
const out = await legacyParityOutput('task086-intro');
const browser = await chromium.launch({headless: true, ...(process.env.CHROMIUM_EXECUTABLE ? {executablePath: process.env.CHROMIUM_EXECUTABLE} : {})});
const checks = [], errors = [];
const ok = (name, v) => { assert.ok(v, name); checks.push(name); };
const normalize = html => html
  .replace(/>\s+</g, '><')
  .replace(/class="icon "/g, 'class="icon"')
  .replace(/<!---->/g, '')
  .replace(/<option selected="" value="([^"]*)"/g, '<option value="$1" selected=""')
  .trim();

async function openFresh(target) {
  const ctx = await browser.newContext({viewport: {width: 1536, height: 960}, reducedMotion: 'reduce'});
  const p = await ctx.newPage();
  p.setDefaultTimeout(30000);
  p.on('pageerror', e => errors.push(`${target}: ${e.message}`));
  await p.route('**/api/health', r => r.fulfill({json: {configured: false}}));
  await p.addInitScript(({key, value}) => localStorage.setItem(key, JSON.stringify(value)), {key: STORAGE_KEY, value: freshState()});
  await p.goto(new URL('#/intro/1', target).href, {waitUntil: 'networkidle'});
  if (target === legacy) await assertIndependentLegacyPage(p, 'TASK-086 intro parity');
  return {ctx, p};
}

const dom = p => p.evaluate(() => document.querySelector('#main-content').innerHTML);

async function waitMolecule(p) {
  await p.locator('.intro-act[data-act="1"]').waitFor();
  await p.waitForFunction(() => !!document.querySelector('.molecule-stage details.structure-source'), null, {timeout: 30000});
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(400);
}

async function waitImages(p) {
  await p.waitForFunction(() => [...document.images].every(img => img.complete && img.naturalWidth > 0), null, {timeout: 30000});
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(250);
}

async function waitAct3Ready(p) {
  await p.locator('.intro-act[data-act="3"]').waitFor();
  await p.waitForFunction(() => document.querySelector('[data-intro-assembly]')?.dataset.ready === 'true', null, {timeout: 30000});
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(250);
}

async function compareSides(name, fresh, old, {maskCanvas = false} = {}) {
  const a = normalize(await dom(fresh.p)), b = normalize(await dom(old.p));
  if (a !== b) {
    await fs.writeFile(`${out}/${name}.vue.html`, a);
    await fs.writeFile(`${out}/${name}.legacy.html`, b);
  }
  ok(`${name} DOM parity`, a === b);
  if (maskCanvas) {
    for (const side of [fresh, old]) {
      await side.p.evaluate(() => { for (const c of document.querySelectorAll('#main-content canvas')) c.style.visibility = 'hidden'; });
    }
  }
  const shotNew = await fresh.p.screenshot({fullPage: true});
  const shotOld = await old.p.screenshot({fullPage: true});
  if (!shotNew.equals(shotOld)) {
    await fs.writeFile(`${out}/${name}.vue.png`, shotNew);
    await fs.writeFile(`${out}/${name}.legacy.png`, shotOld);
  }
  ok(`${name} screenshot pixel-identical${maskCanvas ? ' (WebGL canvas masked on both sides)' : ''}`, shotNew.equals(shotOld));
}

try {
  await checkIndependentLegacyBaseline(browser, legacy, 'TASK-086 intro parity');
  const fresh = await openFresh(url);
  const old = await openFresh(legacy);

  // Act 1: narrative + molecule stage + rail.
  await Promise.all([waitMolecule(fresh.p), waitMolecule(old.p)]);
  ok('act1 exploration scene is Vue-rendered', await fresh.p.evaluate(() => {
    const main = document.querySelector('#main-content');
    return main.firstElementChild?.classList.contains('exploration-scene') && !!main.querySelector('.intro-rail');
  }));
  await compareSides('intro-act1', fresh, old, {maskCanvas: true});

  // Interaction smoke: advance to act 2 (synthesis figures).
  for (const side of [fresh, old]) await side.p.locator('[data-action="intro-next"]').click();
  await Promise.all([waitImages(fresh.p), waitImages(old.p)]);
  await compareSides('intro-act2', fresh, old);

  // Advance to act 3; the engine drives the dock assembly animation to ready.
  for (const side of [fresh, old]) await side.p.locator('[data-action="intro-next"]').click();
  await Promise.all([waitAct3Ready(fresh.p), waitAct3Ready(old.p)]);
  ok('act3 assembly markers kept', await fresh.p.evaluate(() => {
    const assembly = document.querySelector('[data-intro-assembly]');
    return !!assembly && assembly.dataset.ready === 'true' && !!document.querySelector('[data-intro-status]');
  }));
  ok('act3 dock controls unlocked on both sides',
    await fresh.p.locator('[data-action="intro-enter"]').isEnabled());
  await compareSides('intro-act3-ready', fresh, old);

  // Enter the platform: both sides must leave the intro through the same legacy path.
  for (const side of [fresh, old]) await side.p.locator('[data-action="intro-enter"]').click();
  await fresh.p.locator('.first-experiment-guide').waitFor();
  await old.p.locator('.first-experiment-guide').waitFor();
  ok('intro-enter navigates to #/stage/1 on both sides', fresh.p.url().endsWith('#/stage/1') && old.p.url().endsWith('#/stage/1'));
  await compareSides('intro-enter-stage1', fresh, old);

  await fresh.ctx.close();
  await old.ctx.close();
  ok('no page errors', errors.length === 0);
  await fs.writeFile(out + '/checks.json', JSON.stringify({checks, errors}, null, 2));
  console.log(JSON.stringify({checks: checks.length, errors, out}));
} finally {
  await browser.close();
}
