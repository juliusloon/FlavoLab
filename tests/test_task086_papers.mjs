// TASK-086: papers view must match the legacy /lab/ entry under fresh and routeChosen seeds.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {freshState, STORAGE_KEY} from '../portal/legacy/student/lab-state.js';
import {assertIndependentLegacyPage, checkIndependentLegacyBaseline, legacyParityOutput, requireIndependentLegacyUrl} from './legacy-parity-baseline.mjs';

const url = process.env.FRONTEND_URL || 'http://127.0.0.1:8789/';
const legacy = requireIndependentLegacyUrl('TASK-086 papers parity');
const out = await legacyParityOutput('task086-papers');
const browser = await chromium.launch({headless: true, ...(process.env.CHROMIUM_EXECUTABLE ? {executablePath: process.env.CHROMIUM_EXECUTABLE} : {})});
const checks = [], errors = [];
const ok = (name, v) => { assert.ok(v, name); checks.push(name); };
const normalize = html => html
  .replace(/>\s+</g, '><')
  .replace(/class="icon "/g, 'class="icon"')
  .replace(/<!---->/g, '')
  .replace(/<option selected="" value="([^"]*)"/g, '<option value="$1" selected=""')
  .trim();

function seedFresh() {
  return freshState();
}

function seedRouteChosen() {
  const state = freshState();
  const run = state.current;
  run.route = 'R1';
  run.exploration = {step: 4, routeChosen: true, papers: ['R1']};
  run.reason = '双酶体系的供体再生证据最完整，选择它作为规划路线。';
  return state;
}

async function openSeeded(target, seed) {
  const ctx = await browser.newContext({viewport: {width: 1536, height: 960}, reducedMotion: 'reduce'});
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror', e => errors.push(`${target}: ${e.message}`));
  await p.route('**/api/health', r => r.fulfill({json: {configured: false}}));
  await p.addInitScript(({key, value}) => localStorage.setItem(key, JSON.stringify(value)), {key: STORAGE_KEY, value: seed});
  await p.goto(target, {waitUntil: 'networkidle'});
  if (target === legacy) await assertIndependentLegacyPage(p, 'TASK-086 papers parity');
  await p.waitForTimeout(250);
  return {ctx, p};
}

const dom = p => p.evaluate(() => document.querySelector('#main-content').innerHTML);

async function gotoHash(p, hash) {
  await p.evaluate(h => { location.hash = h; }, hash);
  await p.waitForTimeout(400);
}

const HASHES = ['#/papers', '#/papers?stage=2', '#/papers?stage=5', '#/papers?tab=analysis', '#/papers?stage=3&tab=analysis'];

try {
  await checkIndependentLegacyBaseline(browser, legacy, 'TASK-086 papers parity');
  for (const [seedName, seed] of [['fresh', seedFresh()], ['routeChosen', seedRouteChosen()]]) {
    const fresh = await openSeeded(url, seed);
    const old = await openSeeded(legacy, seed);
    for (const hash of HASHES) {
      await gotoHash(fresh.p, hash);
      await gotoHash(old.p, hash);
      ok(`papers DOM parity (${seedName}, ${hash})`, normalize(await dom(fresh.p)) === normalize(await dom(old.p)));
      const shotNew = await fresh.p.screenshot({fullPage: true});
      const shotOld = await old.p.screenshot({fullPage: true});
      ok(`papers screenshot pixel-identical (${seedName}, ${hash})`, shotNew.equals(shotOld));
      await fs.writeFile(`${out}/papers-${seedName}-${hash.replace(/[#/?&=]/g, '_')}-vue.png`, shotNew);
      await fs.writeFile(`${out}/papers-${seedName}-${hash.replace(/[#/?&=]/g, '_')}-legacy.png`, shotOld);
    }

    // Interaction parity: study tab switches re-render through the engine on both sides.
    await gotoHash(fresh.p, '#/papers?stage=2');
    await gotoHash(old.p, '#/papers?stage=2');
    for (const side of [fresh, old]) await side.p.locator('[data-compare-route="analysis"]').click();
    await fresh.p.waitForTimeout(400);
    await old.p.waitForTimeout(400);
    ok(`papers analysis tab interaction parity (${seedName})`, normalize(await dom(fresh.p)) === normalize(await dom(old.p)));
    ok(`papers analysis tab hash parity (${seedName})`, await fresh.p.evaluate(() => location.hash) === await old.p.evaluate(() => location.hash));

    for (const side of [fresh, old]) await side.p.locator('[data-compare-route="all"]').click();
    await fresh.p.waitForTimeout(400);
    await old.p.waitForTimeout(400);
    ok(`papers all tab interaction parity (${seedName})`, normalize(await dom(fresh.p)) === normalize(await dom(old.p)));

    // Interaction parity: paper PDF panel toggle is a pure DOM handoff to the engine on both sides.
    for (const side of [fresh, old]) await side.p.locator('[data-open-paper="Pei2019"]').click();
    await fresh.p.waitForTimeout(200);
    await old.p.waitForTimeout(200);
    ok(`papers open-paper toggle parity (${seedName})`, normalize(await dom(fresh.p)) === normalize(await dom(old.p)));
    const shotToggleNew = await fresh.p.screenshot({fullPage: true});
    const shotToggleOld = await old.p.screenshot({fullPage: true});
    ok(`papers open-paper screenshot identical (${seedName})`, shotToggleNew.equals(shotToggleOld));

    // Stage nav link re-renders the matrix for another stage identically.
    for (const side of [fresh, old]) await side.p.locator('.fg-local-nav a[href="#/papers?stage=4"]').click();
    await fresh.p.waitForTimeout(400);
    await old.p.waitForTimeout(400);
    ok(`papers stage nav interaction parity (${seedName})`, normalize(await dom(fresh.p)) === normalize(await dom(old.p)));

    await fresh.ctx.close();
    await old.ctx.close();
  }

  const probe = await openSeeded(url, seedRouteChosen());
  await gotoHash(probe.p, '#/papers');
  ok('page is Vue-rendered', await probe.p.evaluate(() => !!document.querySelector('#app') && !!document.querySelector('#main-content > .fg-return-row') && !!document.querySelector('#main-content > .fg-paper-page')));
  await probe.ctx.close();

  ok('no page errors', errors.length === 0);
  await fs.writeFile(out + '/checks.json', JSON.stringify({checks, errors}, null, 2));
  console.log(JSON.stringify({checks: checks.length, errors, out}));
} finally {
  await browser.close();
}
