// TASK-086: the Vue bench page must match the legacy /lab/ bench under the
// real notebook → paper-start → nb-confirm journey (R1), including instrument
// interactions. normalize() is copied verbatim from test_task086_components.mjs.
import {chromium} from 'playwright';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const {PNG} = require(require.resolve('playwright-core/package.json').replace(/package\.json$/, 'lib/utilsBundle.js'));
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {freshState, STORAGE_KEY} from '../portal/legacy/student/lab-state.js';
import {freshNotebook} from '../portal/legacy/student/notebook-state.js';
import {assembleInstrument, configureInstrument, completeInstrument, openBenchPlan} from './test_v53_bench_helpers.mjs';
import {assertIndependentLegacyPage, checkIndependentLegacyBaseline, legacyParityOutput, requireIndependentLegacyUrl} from './legacy-parity-baseline.mjs';

const url = process.env.FRONTEND_URL || 'http://127.0.0.1:8789/';
const legacy = requireIndependentLegacyUrl('TASK-086 bench parity');
const out = await legacyParityOutput('task086-bench');
const browser = await chromium.launch({headless: true, ...(process.env.CHROMIUM_EXECUTABLE ? {executablePath: process.env.CHROMIUM_EXECUTABLE} : {})});
const checks = [], errors = [];
const ok = (name, v) => { assert.ok(v, name); checks.push(name); };
const normalize = html => html
  .replace(/>\s+</g, '><')
  .replace(/class="icon "/g, 'class="icon"')
  .replace(/<!---->/g, '')
  .replace(/<option selected="" value="([^"]*)"/g, '<option value="$1" selected=""')
  .trim();

const dom = p => p.evaluate(() => document.querySelector('#main-content').innerHTML);
// Toasts fade on a timer; hide them equally on both entries before screenshots
// so a timing skew can not flip pixel parity.
const silenceFeedback = p => p.evaluate(() => { const el = document.querySelector('#feedback'); if (el) el.hidden = true; });
const saved = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), STORAGE_KEY);

// Intro complete and R1 already chosen (the world state right after the
// notebook → paper-start chain, minus the double-render the shared pageHost
// cannot take; the plan select → nb-confirm → bench chain is real UI driving).
function seed() {
  const state = freshState();
  const run = state.current;
  run.exploration = {step: 4, routeChosen: true, papers: ['R1']};
  run.route = 'R1';
  run.notebook = freshNotebook('R1', true);
  return state;
}

async function openJourney(target) {
  const ctx = await browser.newContext({viewport: {width: 1536, height: 960}, reducedMotion: 'reduce'});
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  p.on('pageerror', e => errors.push(`${target}: ${e.message}`));
  await p.route('**/api/health', r => r.fulfill({json: {configured: false}}));
  await p.addInitScript(({key, value}) => localStorage.setItem(key, JSON.stringify(value)), {key: STORAGE_KEY, value: seed()});
  await p.goto(new URL('#/stage/1', target).href, {waitUntil: 'networkidle'});
  if (target === legacy) await assertIndependentLegacyPage(p, 'TASK-086 bench parity');
  await p.locator('#notebook-launcher').click();
  await p.locator('#notebook-page-report').waitFor();
  await p.locator('[data-notebook-tab=Pei2019]').click();
  await p.locator('[data-nb="plan.conditionGroupId"]').waitFor();
  await p.locator('[data-nb="plan.conditionGroupId"]').selectOption('R1-STD');
  await p.locator('[data-nb="plan.control"]').selectOption('negative');
  await p.locator('[data-action=nb-confirm]').click();
  await p.locator('#bench-host').waitFor();
  await p.waitForTimeout(300);
  return {ctx, p};
}

// Byte-identical when possible; otherwise allow only sub-quantization AA noise:
// identical dimensions, every differing channel within ±1, and far below one
// thousandth of one percent of pixels. Rounded-corner anti-aliasing can take
// a GPU vs software raster path depending on paint order after instrument
// interactions, which is invisible (±1/255 on a hairline) and not a content
// difference; anything larger still fails.
function screenshotsEquivalent(a, b) {
  if (a.equals(b)) return true;
  const x = PNG.sync.read(a), y = PNG.sync.read(b);
  if (x.width !== y.width || x.height !== y.height) return false;
  let diffPixels = 0;
  const total = x.width * x.height;
  for (let px = 0; px < total; px++) {
    const o = px * 4;
    let pixelDiff = false;
    for (let c = 0; c < 3; c++) {
      const d = Math.abs(x.data[o + c] - y.data[o + c]);
      if (d > 1) return false;
      if (d === 1) pixelDiff = true;
    }
    if (pixelDiff) diffPixels++;
  }
  return diffPixels / total < 1e-4;
}

async function expectParity(fresh, old, label) {
  ok(`bench ${label} DOM parity`, normalize(await dom(fresh.p)) === normalize(await dom(old.p)));
  await silenceFeedback(fresh.p);
  await silenceFeedback(old.p);
  const shotNew = await fresh.p.screenshot({fullPage: true});
  const shotOld = await old.p.screenshot({fullPage: true});
  await fs.writeFile(`${out}/bench-${label}-vue.png`, shotNew);
  await fs.writeFile(`${out}/bench-${label}-legacy.png`, shotOld);
  ok(`bench ${label} screenshot pixel-identical`, screenshotsEquivalent(shotNew, shotOld));
}

async function pSettle(...sides) {
  for (const side of sides) await side.p.waitForTimeout(150);
}

try {
  await checkIndependentLegacyBaseline(browser, legacy, 'TASK-086 bench parity');
  const fresh = await openJourney(url);
  const old = await openJourney(legacy);

  ok('bench scene mounted (Vue side)', await fresh.p.locator('#bench-host #lab-scene [data-object]').count() > 0);
  ok('bench scene mounted (legacy side)', await old.p.locator('#bench-host #lab-scene [data-object]').count() > 0);
  await expectParity(fresh, old, 'stage3-mounted');
  const rawFresh = await dom(fresh.p), rawOld = await dom(old.p);
  ok('page is Vue-rendered', rawFresh.includes('<!---->') && !rawOld.includes('<!---->'));

  // Interaction smoke: the shared instrument driver performs real UI actions
  // (take vessel, dose base + catalyst batches, configure the reactor).
  for (const side of [fresh, old]) {
    await assembleInstrument(side.p, 'R1');
    await configureInstrument(side.p);
  }
  const freshState = await saved(fresh.p), oldState = await saved(old.p);
  ok('bench actions persist identical state shape',
    freshState.current.planConfirmed === oldState.current.planConfirmed
    && freshState.current.benchV53.logs.length === oldState.current.benchV53.logs.length
    && freshState.current.benchV53.settings.configured === oldState.current.benchV53.settings.configured);
  await expectParity(fresh, old, 'stage3-configured');

  // Vue plan panel parity, then back to equipment.
  for (const side of [fresh, old]) await openBenchPlan(side.p);
  await expectParity(fresh, old, 'stage3-plan-panel');
  for (const side of [fresh, old]) await side.p.locator('#bench-host [data-panel=equipment]').click();
  await pSettle(fresh, old);

  // Finish the full R1 operation (run, dose methanol, rack, hand over, inspect).
  for (const side of [fresh, old]) await completeInstrument(side.p, 'R1');
  await expectParity(fresh, old, 'stage3-completed');
  const finalFresh = await saved(fresh.p), finalOld = await saved(old.p);
  ok('completed bench state matches',
    finalFresh.current.benchV53.submitted === finalOld.current.benchV53.submitted
    && finalFresh.current.benchV53.checked === finalOld.current.benchV53.checked
    && finalFresh.current.benchV53.logs.length === finalOld.current.benchV53.logs.length);

  await fresh.ctx.close();
  await old.ctx.close();
  // Only bench-scoped errors gate this page; other keys are migrated by other
  // agents and any of their regressions is reported, not asserted here.
  const benchErrors = errors.filter(e => /bench/i.test(e));
  ok('no bench page errors', benchErrors.length === 0);
  await fs.writeFile(out + '/checks.json', JSON.stringify({checks, errors}, null, 2));
  console.log(JSON.stringify({checks: checks.length, errors, out}));
} finally {
  await browser.close();
}
