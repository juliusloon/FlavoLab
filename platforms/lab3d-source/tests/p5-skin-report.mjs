import { chromium } from 'playwright';

const BASE = 'http://10.70.160.64:8767/';
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` · ${detail}` : ''}`);
};

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 950 } });
page.on('pageerror', e => console.log('pageerror:', String(e).slice(0, 300)));

await page.goto(BASE, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.workspace', { timeout: 20000 });

// 种子：R1 完成（含预习三问），当前 R1，进操作台看新皮肤
await page.evaluate(async () => {
  const lab = await import('./lab-state.js');
  const content = await (await fetch('./content/demo-content.json')).json();
  const state = lab.freshState();
  const run = state.current;
  run.exploration = { step: 4, papers: ['R1', 'R2', 'R3'], revealed: true, routeChosen: true };
  const src = content.sources.find(s => s.source_id === 'Pei2019');
  lab.selectRoute(run, 'R1');
  for (const key of ['principle', 'scheme']) run.notebook.reading[key].review = { sourceId: src.source_id, sourceSha256: src.source_sha256, mode: 'skipped', at: new Date().toISOString() };
  const group = content.notebook.condition_groups.find(g => g.id === 'R1-STD');
  Object.assign(run.notebook.plan, { volume: '0.1', concentration: '1.25', temperature: '35', ph: '7.5', duration: '30', samples: '30', control: 'both', hypothesis: '补料提高再生效率。', ugtActivity: '70', susActivity: '120', scale: 'standard_100uL', feedSchedule: 'none', buffer: 'phosphate_50mM', dmso: '8', conditionGroupId: group.id });
  lab.confirmNotebookPlan(run, content);
  run.notebook.execution = null;
  run.notebook.sections.principle = { text: '目的与原理预习要点。', sourceIds: [], updatedAt: null };
  run.notebook.sections.reactionSystem = { text: '路线与体系预习要点。', sourceIds: [], updatedAt: null };
  run.notebook.sections.procedure = { text: '设计与步骤预习要点。', sourceIds: [], updatedAt: null };
  run.stage = 3;
  localStorage.setItem('flavoglycolab.workbench.v1', JSON.stringify(state));
  location.hash = '#/stage/4';
});
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForSelector('.lab3d-host.is-live', { timeout: 90000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: '/tmp/p5-bench-skin.png' });
const skin = await page.evaluate(() => {
  const iframe = document.querySelector('iframe.lab3d-frame');
  const doc = iframe.contentDocument;
  const active = doc.querySelector('#lab-panels button.active');
  const logo = doc.querySelector('.brand-logo');
  return {
    activeBg: active ? getComputedStyle(active).backgroundColor : null,
    logoBg: logo ? getComputedStyle(logo).backgroundColor : null
  };
});
check('皮肤：台内 active 按钮为平台 teal', skin.activeBg === 'rgb(23, 107, 91)', JSON.stringify(skin));
check('皮肤：台内 logo 为平台 teal', skin.logoBg === 'rgb(23, 107, 91)', JSON.stringify(skin));

// 报告导出/打印路径（含预习要点）
const report = await page.evaluate(async () => {
  const nb = await import('./experiment-notebook.js');
  const lab = await import('./lab-state.js');
  const content = await (await fetch('./content/demo-content.json')).json();
  const state = lab.hydrate(localStorage.getItem('flavoglycolab.workbench.v1'));
  const md = nb.reportMarkdown(state.current, content);
  const print = nb.reportPrintView(state.current, content);
  return { mdLen: md.length, mdPreq: md.includes('预习要点 · 目的与原理'), printPreq: print.includes('report-preq-note'), printLen: print.length };
});
check('导出 Markdown 含预习要点', report.mdPreq && report.mdLen > 2000, `len=${report.mdLen}`);
check('打印视图含预习要点引用行', report.printPreq && report.printLen > 2000, `len=${report.printLen}`);

await browser.close();
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} PASS`);
process.exit(failed.length ? 1 : 0);
