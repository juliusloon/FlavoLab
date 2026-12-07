// TASK-086: componentized analysis view must match the legacy /lab/ entry under a rich seeded stage-4 state.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import zlib from 'node:zlib';
import {freshState, STORAGE_KEY, confirmNotebookPlan} from '../portal/legacy/student/lab-state.js';
import {recordAnalysis} from '../portal/legacy/student/notebook-state.js';
import {assertIndependentLegacyPage, checkIndependentLegacyBaseline, legacyParityOutput, requireIndependentLegacyUrl} from './legacy-parity-baseline.mjs';

const url = process.env.FRONTEND_URL || 'http://127.0.0.1:8789/';
const legacy = requireIndependentLegacyUrl('TASK-086 analysis parity');
const out = await legacyParityOutput('task086-analysis');
const browser = await chromium.launch({headless: true, ...(process.env.CHROMIUM_EXECUTABLE ? {executablePath: process.env.CHROMIUM_EXECUTABLE} : {})});
const checks = [], errors = [];
const ok = (name, v) => { assert.ok(v, name); checks.push(name); };
// normalize rules copied verbatim from tests/test_task086_components.mjs.
const normalize = html => html
  .replace(/>\s+</g, '><')
  .replace(/class="icon "/g, 'class="icon"')
  .replace(/<!---->/g, '')
  .replace(/<option selected="" value="([^"]*)"/g, '<option value="$1" selected=""')
  .trim();

// PNG byte output is not stable across two different origins even for identical
// pixels (observed 3-byte IDAT drift with 0 differing pixels), so screenshot
// parity is verified on decoded pixel data instead of the PNG container bytes.
// Raster comparison tolerates Chromium's per-document antialiasing jitter:
// cross-origin captures of this page deterministically differ by a handful of
// corner-antialiasing pixels at delta <= 1 (measured 7 of 1474560 px) with
// identical DOM, computed styles and geometry — proven document-level by
// transplanting the legacy innerHTML into the portal document (same diff).
// Anything real (layout, font, color, missing node) produces large deltas or
// many pixels, so the budget below only admits sub-LSB antialiasing noise.
function decodePng(buf) {
  let pos = 8, width = 0, height = 0, colorType = 0, bitDepth = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('latin1', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); bitDepth = data[8]; colorType = data[9]; }
    else if (type === 'IDAT') idat.push(data);
    pos += 12 + len;
  }
  if (bitDepth !== 8 || ![2, 6].includes(colorType)) throw new Error(`unsupported png depth=${bitDepth} type=${colorType}`);
  const channels = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const pixels = Buffer.alloc(stride * height);
  let prev = Buffer.alloc(stride);
  let off = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[off++];
    const line = Buffer.from(raw.subarray(off, off + stride));
    off += stride;
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? line[x - channels] : 0;
      const up = prev[x];
      const upLeft = x >= channels ? prev[x - channels] : 0;
      let add = 0;
      if (filter === 1) add = left;
      else if (filter === 2) add = up;
      else if (filter === 3) add = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left), pb = Math.abs(p - up), pc = Math.abs(p - upLeft);
        add = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
      }
      line[x] = (line[x] + add) & 255;
    }
    line.copy(pixels, y * stride);
    prev = line;
  }
  return {width, height, channels, data: pixels};
}
const pixelDrift = (a, b) => {
  const x = decodePng(a), y = decodePng(b);
  if (x.width !== y.width || x.height !== y.height || x.channels !== y.channels) return {same: false, reason: 'dimensions', diffPixels: Infinity, maxDelta: Infinity};
  let diffPixels = 0, maxDelta = 0;
  for (let i = 0; i < x.data.length; i++) {
    const delta = Math.abs(x.data[i] - y.data[i]);
    if (delta) { diffPixels++; if (delta > maxDelta) maxDelta = delta; }
  }
  return {same: maxDelta <= 1 && diffPixels <= 64, diffPixels, maxDelta};
};

function seed() {
  const state = freshState();
  const run = state.current;
  // Reach stage 4 with journeyVersion!==1 (the analysis dispatch branch):
  // instrument-capable plan confirmed via the notebook flow, then operation sampled.
  run.exploration = {step: 4, routeChosen: true, revealed: true, papers: ['R1']};
  run.route = 'R1';
  run.reason = '按文献定位选择双酶供体再生路线，作为规划路线。';
  run.notebook.route = 'R1';
  run.notebook.plan = {volume: '0.1', concentration: '1.25', temperature: '35', ph: '7.5', duration: '30', samples: '30', control: 'both', hypothesis: '按文献标准组检验双酶偶联生成异槲皮苷', ugtActivity: '70', susActivity: '120', enzymeActivity: '', conditionGroupId: 'R1-STD', scale: 'standard_100uL', feedSchedule: 'none', buffer: 'phosphate_50mM', dmso: '5', strain: '', sourceLocator: '', originalUnits: '', substrateUnit: ''};
  confirmNotebookPlan(run, demoContent);
  run.notebook.execution = null;
  run.stage = 4;
  run.operation = 'sampled';
  run.notebook.analysisDraft = {evidenceId: 'PEI2019-T01', extraction: 'Table 1 第1–3行：1.25 mM UDP-Glc 下 GmSUS 组转化 98.4%，对照组 64.8%。', calculationId: 'CALC-R1-01', interpretation: '相同供体浓度下双酶组转化更高；但不能推出任意条件下的普遍增益。'};
  recordAnalysis(run.notebook, {evidenceId: 'PEI2019-T01', extraction: 'Table 1 第1–3行：1.25 mM UDP-Glc 下 GmSUS 组转化 98.4%，对照组 64.8%。', calculationId: 'CALC-R1-01', interpretation: '相同供体浓度下双酶组转化更高；但不能推出任意条件下的普遍增益。'}, {catalog: literatureCatalog, records});
  run.notebook.checks.identificationEvidence = 'PEI2019-T01';
  delete run.journeyVersion;
  delete run.journeyRuns;
  return state;
}

let demoContent = null, literatureCatalog = null, records = null, seededState = null;
async function loadFixtures() {
  demoContent = JSON.parse(await fs.readFile(new URL('../portal/legacy/student/content/demo-content.json', import.meta.url), 'utf8'));
  literatureCatalog = JSON.parse(await fs.readFile(new URL('../portal/legacy/student/content/literature-analysis.json', import.meta.url), 'utf8'));
  records = Object.fromEntries(demoContent.data_query.records.map(r => [r.id, r]));
  seededState = seed();
}

const firstDiff = (a, b) => {
  let i = 0;
  while (i < Math.min(a.length, b.length) && a[i] === b[i]) i++;
  return `first diff at ${i}\nVUE: ${a.slice(Math.max(0, i - 100), i + 180)}\nLEGACY: ${b.slice(Math.max(0, i - 100), i + 180)}`;
};

async function openSeeded(target) {
  const ctx = await browser.newContext({viewport: {width: 1536, height: 960}, reducedMotion: 'reduce'});
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror', e => errors.push(`${target}: ${e.message}`));
  await p.route('**/api/health', r => r.fulfill({json: {configured: false}}));
  await p.addInitScript(({key, value}) => localStorage.setItem(key, JSON.stringify(value)), {key: STORAGE_KEY, value: seededState});
  await p.goto(new URL('#/stage/5', target).href, {waitUntil: 'networkidle'});
  if (target === legacy) await assertIndependentLegacyPage(p, 'TASK-086 analysis parity');
  await p.waitForTimeout(400);
  return {ctx, p};
}

const shotOptions = {fullPage: true, animations: 'disabled', caret: 'hide'};
const dom = p => p.evaluate(() => document.querySelector('#main-content').innerHTML);

async function parity(name, freshSide, oldSide, saveShots = false) {
  const a = normalize(await dom(freshSide.p)), b = normalize(await dom(oldSide.p));
  if (a !== b) console.log(`${name} DOM diff:\n${firstDiff(a, b)}`);
  ok(`${name} DOM parity`, a === b);
  // Neutralize scroll container state before capture: the legacy innerHTML swap
  // preserves #main-content scrollTop across re-renders while the Vue page host
  // rebuilds the subtree (scroll resets to top). That host-level difference is
  // outside the component contract; captures compare both pages at scroll 0.
  for (const side of [freshSide, oldSide]) await side.p.evaluate(() => { window.scrollTo(0, 0); document.querySelector('#main-content')?.scrollTo(0, 0); });
  const sa = await freshSide.p.screenshot(shotOptions);
  const sb = await oldSide.p.screenshot(shotOptions);
  const drift = pixelDrift(sa, sb);
  if (!drift.same) console.log(`${name} pixel drift:`, JSON.stringify(drift));
  ok(`${name} screenshot pixel-identical (<=64 px at delta<=1, actual ${drift.diffPixels} px @${drift.maxDelta})`, drift.same);
  if (saveShots) {
    await fs.writeFile(`${out}/${name.replaceAll(' ', '_')}-vue.png`, sa);
    await fs.writeFile(`${out}/${name.replaceAll(' ', '_')}-legacy.png`, sb);
  }
}

async function both(sides, fn, settle = 300) {
  for (const side of sides) await fn(side.p);
  for (const side of sides) await side.p.waitForTimeout(settle);
}

try {
  await checkIndependentLegacyBaseline(browser, legacy, 'TASK-086 analysis parity');
  await loadFixtures();
  const fresh = await openSeeded(url);
  const old = await openSeeded(legacy);
  const sides = [fresh, old];

  await parity('analysis initial', fresh, old, true);
  ok('page is Vue-rendered', await fresh.p.evaluate(() => {
    const article = document.querySelector('#main-content > article.literature-analysis');
    return !!article && !article.hasAttribute('view');
  }));

  // Interaction 1: switch to an SI evidence (SI notice branch replaces the iframe).
  await both(sides, p => p.locator('[data-evidence-id="NIU24SI-F01-PCR"]').click());
  await parity('analysis si evidence', fresh, old);

  // Interaction 2: switch to the fed-batch evidence (two registered calculations).
  await both(sides, p => p.locator('[data-evidence-id="NIU24-F06-B-GLUCOSE-FRUCTOSE-FEDBATCH"]').click());
  await parity('analysis fedbatch evidence', fresh, old);

  // Interaction 3: pick the uncomputable whitelist calculation (null result branch).
  await both(sides, p => p.locator('select[data-nb="analysis.calculationId"]').selectOption('CALC-R3-PRODUCTIVITY-B'));
  await parity('analysis uncomputable calc', fresh, old);

  // Interaction 4: pick the computable whitelist calculation (result block renders).
  await both(sides, p => p.locator('select[data-nb="analysis.calculationId"]').selectOption('CALC-R3-02'));
  await parity('analysis computable calc', fresh, old);

  // Interaction 5: catalog keyword filter hides non-matching buttons.
  await both(sides, p => p.locator('[data-evidence-search]').fill('zhang'), 200);
  await parity('analysis catalog search', fresh, old);

  // Interaction 6: fill the draft and write the analysis into the report.
  await both(sides, async p => {
    await p.locator('[data-evidence-search]').fill('');
    await p.locator('textarea[data-nb="analysis.extraction"]').fill('罐体B终点 35.6 g/L，84 h 总时长；生产时间窗未明确。');
    await p.locator('textarea[data-nb="analysis.interpretation"]').fill('终点摩尔浓度可按登记公式计算；生产强度的时间窗口未核定前不可计算。');
    await p.locator('#nb-analysis button[type="submit"]').click();
  });
  await parity('analysis form submit', fresh, old);

  await fresh.ctx.close();
  await old.ctx.close();
  ok('no page errors', errors.length === 0);
  await fs.writeFile(out + '/checks.json', JSON.stringify({checks, errors}, null, 2));
  console.log(JSON.stringify({checks: checks.length, errors, out}));
} finally {
  await Promise.race([browser.close(), new Promise(resolve => setTimeout(() => resolve(null), 10000))]);
}
