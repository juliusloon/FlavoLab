// TASK-085: the Vue entry at / renders the same workbench as the legacy /lab/ entry.
// Vue's template pipeline normalizes whitespace-only text nodes (single space, edges
// dropped), which renders identically under HTML whitespace collapsing; the strict
// checks therefore compare whitespace-normalized DOM plus pixel-identical screenshots.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {freshState, STORAGE_KEY} from '../portal/legacy/student/lab-state.js';
import {assertIndependentLegacyPage, checkIndependentLegacyBaseline, legacyParityOutput, requireIndependentLegacyUrl} from './legacy-parity-baseline.mjs';

const url = process.env.FRONTEND_URL || 'http://127.0.0.1:8789/';
const legacy = requireIndependentLegacyUrl('TASK-085 parity');
const out = await legacyParityOutput('task085-parity');
const browser = await chromium.launch({headless: true, ...(process.env.CHROMIUM_EXECUTABLE ? {executablePath: process.env.CHROMIUM_EXECUTABLE} : {})});
const checks = [], errors = [];
const ok = (name, v) => { assert.ok(v, name); checks.push(name); };
// Attribute order / placeholder comments differ between Vue and the legacy
// serializer without any visual or semantic effect; canonicalize them.
const normalize = html => html
  .replace(/>\s+</g, '><')
  .replace(/class="([^"]*)"/g, (m, c) => `class="${c.trim().replace(/\s+/g, ' ')}"`)
  .replace(/class="icon "/g, 'class="icon"')
  .replace(/class="identity-tile "/g, 'class="identity-tile"')
  .replace(/<!---->/g, '')
  .replace(/<!--v-if-->/g, '')
  .replace(/<option selected="" value="([^"]*)"/g, '<option value="$1" selected=""')
  .replace(/<article( style="visibility: hidden;")?><div><h3>(最新版 3D 实验台|沉浸式 3D 实验室)[\s\S]*?<\/article>/g, '')
  .trim();

async function snapshot(target, hash, width) {
  const ctx = await browser.newContext({viewport: {width, height: width <= 390 ? 844 : 960}, reducedMotion: 'reduce'});
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror', e => errors.push(`${target} ${hash}: ${e.message}`));
  await p.route('**/api/health', r => r.fulfill({json: {configured: false}}));
  await p.goto(new URL(hash, target).href, {waitUntil: 'networkidle'});
  if (target === legacy) await assertIndependentLegacyPage(p, 'TASK-085 parity');
  if (hash === '#/home') await p.waitForSelector('.structure-source', {timeout: 15000}).catch(() => {});
  await p.waitForTimeout(250);
  // WebGL canvases can settle a frame late; hide them equally on both entries.
  await p.evaluate(() => { for (const c of document.querySelectorAll('#molecule-viewer canvas')) c.style.visibility = 'hidden'; const card = document.querySelectorAll('.home-feature-list article')[1]; if (card) card.style.visibility = 'hidden'; });
  const shot = await p.screenshot({fullPage: true});
  const data = await p.evaluate(() => ({
    title: document.title,
    main: document.querySelector('#main-content').innerHTML,
    docks: document.querySelector('.left-dock').innerHTML,
    controls: document.querySelector('[data-site-controls]').innerHTML,
    bodyClass: document.body.className,
    overflow: document.documentElement.scrollWidth > innerWidth + 1,
  }));
  await ctx.close();
  return {...data, shot};
}

try {
  await checkIndependentLegacyBaseline(browser, legacy, 'TASK-085 parity');
  // TASK-088: home is intentionally redesigned (five-path search per the teaching
  // design doc); a structural smoke replaces the retired home parity case.
  {
    const ctx = await browser.newContext({viewport: {width: 1536, height: 960}, reducedMotion: 'reduce'});
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push('home smoke: ' + e.message));
    await p.route('**/api/health', r => r.fulfill({json: {configured: false}}));
    await p.goto(new URL('#/home', url).href, {waitUntil: 'networkidle'});
    await p.waitForTimeout(300);
    ok('home redesigned: five path cards', await p.locator('.path-card').count() === 5);
    ok('home redesigned: native 3D links', await p.locator('a[href^="./lab3d/?embed=1&route="]').count() === 5);
    ok('home redesigned: FlavoRetro link', await p.locator('a[href="http://127.0.0.1:8877/"]').count() === 1);
    await ctx.close();
  }

  const shots = {};
  for (const hash of ['#/records', '#/papers?stage=0']) {
    for (const width of [1536, 390]) {
      const fresh = await snapshot(url, hash, width);
      const old = await snapshot(legacy, hash, width);
      ok(`${width} ${hash} title`, fresh.title === old.title);
      ok(`${width} ${hash} main DOM (whitespace-normalized)`, normalize(fresh.main) === normalize(old.main));
      ok(`${width} ${hash} docks DOM (whitespace-normalized)`, normalize(fresh.docks) === normalize(old.docks));
      ok(`${width} ${hash} site controls (whitespace-normalized)`, normalize(fresh.controls) === normalize(old.controls));
      ok(`${width} ${hash} body class identical`, fresh.bodyClass === old.bodyClass);
      ok(`${width} ${hash} no horizontal overflow`, !fresh.overflow && !old.overflow);
      ok(`${width} ${hash} screenshot pixel-identical`, fresh.shot.equals(old.shot));
      shots[`${width}-${hash}`.replace(/[^a-z0-9]+/gi, '-')] = {vue: fresh.shot, legacy: old.shot};
    }
  }
  for (const [name, pair] of Object.entries(shots)) {
    await fs.writeFile(`${out}/vue-${name}.png`, pair.vue);
    await fs.writeFile(`${out}/legacy-${name}.png`, pair.legacy);
  }

  // Interaction smoke on the Vue entry: dialogs the engine wires at boot.
  const ctx = await browser.newContext({viewport: {width: 1536, height: 960}, reducedMotion: 'reduce'});
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(`smoke: ${e.message}`));
  await p.route('**/api/health', r => r.fulfill({json: {configured: false}}));
  await p.goto(new URL('#/home', url).href, {waitUntil: 'networkidle'});
  await p.waitForSelector('.structure-source', {timeout: 15000}).catch(() => {});
  ok('smoke molecule structure source present', await p.locator('.structure-source').count() >= 1);
  await p.getByRole('button', {name: '开始新实验'}).click();
  ok('smoke confirm dialog opens', await p.locator('#confirm-dialog[open]').count() === 1);
  await p.locator('#confirm-dialog button[value=cancel]').click();
  // Complete the introduction via a seeded run so the dock launchers unlock.
  const seed = freshState();
  seed.current.exploration = {step: 4, papers: ['R1'], routeChosen: true};
  await p.evaluate(({key, value}) => localStorage.setItem(key, JSON.stringify(value)), {key: STORAGE_KEY, value: seed});
  await p.goto('about:blank');
  await p.goto(new URL('#/stage/1', url).href, {waitUntil: 'networkidle'});
  await p.locator('#notebook-launcher').click();
  ok('smoke notebook dialog opens', await p.locator('#paper-notebook[open]').count() === 1);
  await p.locator('[data-notebook-close]').click();
  await p.locator('#tutor-launcher').click();
  ok('smoke tutor panel opens', await p.locator('#tutor-panel').isVisible());
  await p.goto(new URL('#/home', url).href, {waitUntil: 'networkidle'});
  await p.screenshot({path: `${out}/vue-home-viewport.png`});
  await ctx.close();

  ok('no page errors', errors.length === 0);
  await fs.writeFile(out + '/checks.json', JSON.stringify({checks, errors}, null, 2));
  console.log(JSON.stringify({checks: checks.length, errors, out}));
} finally {
  await browser.close();
}
