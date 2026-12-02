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

// 种子：R1 全部完成（含预习三问），R2 原理+方案已审、未确认计划，当前路线 R2
await page.goto(BASE, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.workspace', { timeout: 20000 });
await page.evaluate(async () => {
  const lab = await import('./lab-state.js');
  const content = await (await fetch('./content/demo-content.json')).json();
  const state = lab.freshState();
  const run = state.current;
  run.exploration = { step: 4, papers: ['R1', 'R2', 'R3'], revealed: true, routeChosen: true };
  const src = id => content.sources.find(s => s.source_id === id);
  const review = id => ({ sourceId: src(id).source_id, sourceSha256: src(id).source_sha256, mode: 'skipped', at: new Date().toISOString() });

  lab.selectRoute(run, 'R1');
  for (const key of ['principle', 'scheme', 'results']) run.notebook.reading[key].review = review('Pei2019');
  const group = content.notebook.condition_groups.find(g => g.id === 'R1-STD');
  Object.assign(run.notebook.plan, { volume: '0.1', concentration: '1.25', temperature: '35', ph: '7.5', duration: '30', samples: '30', control: 'both', hypothesis: '补料提高 UDP-葡萄糖再生效率。', ugtActivity: '70', susActivity: '120', scale: 'standard_100uL', feedSchedule: 'none', buffer: 'phosphate_50mM', dmso: '8', conditionGroupId: group.id });
  lab.confirmNotebookPlan(run, content);
  run.notebook.execution = null;
  run.operation = 'sampled';
  run.samples = [{ id: 'R1-30min', group: '实验组', plannedTime: 30, observation: null, quantitative_result: null, status: 'awaiting_evidence' }];
  run.notebook.analysis.entries.push({ evidenceId: 'PEI2019-F03', sourceId: 'Pei2019', conditionGroupIds: [], formulaAvailable: false, calculationId: null, calculationVerified: false, calculationReceipt: null, calculationStatus: 'not_applicable', extraction: 'Pei 2019 Fig.3：补料分批 16 h 滴度 3830 mg/L，摩尔转化率 94.3%，RCmax 33。', interpretation: '供体再生解除 UDP 抑制；文献报告值，非本次观测。', at: new Date().toISOString() });
  run.analysisReviewed = true;
  run.notebook.sections.principle = { text: '目的：用 AtUGT78D2+GmSUS 双酶把槲皮素变为异槲皮苷；供体由蔗糖原位再生解决。', sourceIds: [], updatedAt: null };
  run.notebook.sections.reactionSystem = { text: '体系：槲皮素 1.25 mM、蔗糖 200 mM、UDP 0.25 mM、双酶、磷酸缓冲液 pH 7.5。', sourceIds: [], updatedAt: null };
  run.notebook.sections.procedure = { text: '步骤：配制→35 °C 反应 30 min→甲醇终止→HPLC 检测；预期 0.45 mM（文献口径）。', sourceIds: [], updatedAt: null };

  lab.selectRoute(run, 'R2');
  run.notebook.reading.principle.review = review('Zhang2015');
  run.notebook.reading.scheme.review = review('Zhang2015');
  run.stage = 0;
  localStorage.setItem('flavoglycolab.workbench.v1', JSON.stringify(state));
  location.hash = '#/stage/1';
});
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForSelector('.chapter-rail', { timeout: 20000 });

// A. 章节进度轨
const rail = await page.evaluate(() => {
  const chapters = [...document.querySelectorAll('.chapter-rail > .chapter')].map(ch => ({
    cls: ch.className, label: ch.querySelector('.chapter-label')?.textContent.trim(),
    name: ch.querySelector('.chapter-name')?.textContent.trim(),
    state: ch.querySelector('.chapter-state')?.textContent.trim(),
    beats: ch.querySelectorAll('.beat.done').length,
    disabled: ch.disabled,
    progress: ch.querySelector('.chapter-progress')?.textContent.trim() || ''
  }));
  return { chapters, stageButtons: document.querySelectorAll('.chapter-stages .stage').length };
});
check('A 章节轨四章（含终章）', rail.chapters.length === 4, JSON.stringify(rail.chapters.map(c => c.label)));
check('A 章一 R1 已完成四拍全绿', rail.chapters[0].cls.includes('done') && rail.chapters[0].beats === 4 && rail.chapters[0].state === '已完成', JSON.stringify(rail.chapters[0]));
check('A 章二 R2 进行中·仅读拍完成', rail.chapters[1].cls.includes('current') && rail.chapters[1].beats === 1 && rail.chapters[1].state === '进行中', JSON.stringify(rail.chapters[1]));
check('A 章三 R3 待开始', rail.chapters[2].state === '待开始' && rail.chapters[2].beats === 0, JSON.stringify(rail.chapters[2]));
check('A 终章锁定·进度 1/3', rail.chapters[3].disabled === true && rail.chapters[3].progress === '1 / 3 篇完成', JSON.stringify(rail.chapters[3]));
check('A 阶段导航折叠保留六阶段', rail.stageButtons === 6, `count=${rail.stageButtons}`);
await page.screenshot({ path: '/tmp/p4-chapter-rail.png' });

// B. 报告引用行（R1 三节预习要点）
await page.locator('[data-notebook="report"]').first().click();
await page.waitForSelector('#paper-notebook[open] .guided-report-block', { timeout: 15000 });
const notes = await page.locator('#paper-notebook .report-preq-note').allTextContents();
check('B 报告预习要点引用行（R1 共 3 条）', notes.length === 3, `count=${notes.length}`);
check('B 引用行含目的与原理', notes.some(t => t.includes('预习要点 · 目的与原理') && t.includes('AtUGT78D2')), notes[0]?.slice(0, 60));
await page.screenshot({ path: '/tmp/p4-report-preq.png' });
await page.locator('#paper-notebook [data-notebook-close]').click();
await page.waitForTimeout(400);

// C. R2 预习三问卡 + 教案带入
await page.locator('.chapter-rail [data-paper-start="R2"]').click();
await page.waitForSelector('.paper-preq', { timeout: 15000 });
const preq0 = await page.evaluate(() => ({
  counter: document.querySelector('.paper-preq .paper-task-head span')?.textContent.trim(),
  fields: document.querySelectorAll('.paper-preq textarea').length,
  head: document.querySelector('.paper-preq h4')?.textContent.trim()
}));
check('C 三问卡渲染（可选·0/3·三框）', preq0.fields === 3 && preq0.counter === '0 / 3' && preq0.head.includes('可选'), JSON.stringify(preq0));
await page.locator('[data-preq-fill="R2"]').click();
await page.waitForTimeout(600);
const preq1 = await page.evaluate(() => {
  const values = [...document.querySelectorAll('.paper-preq textarea')].map(t => t.value);
  const saved = JSON.parse(localStorage.getItem('flavoglycolab.workbench.v1'));
  const sections = saved.current.notebook.sections;
  return { values, saved: ['principle', 'reactionSystem', 'procedure'].map(k => sections[k].text.length) };
});
check('C 教案带入填满三框', preq1.values.every(v => v.length > 40), preq1.values.map(v => v.length).join(','));
check('C 带入内容含 R2 要点', preq1.values[0].includes('鼠李糖苷酶') || preq1.values[0].includes('芦丁'), preq1.values[0].slice(0, 60));
check('C 三问已写入存档 sections', preq1.saved.every(n => n > 40), preq1.saved.join(','));
await page.screenshot({ path: '/tmp/p4-preq-card.png' });
await page.locator('#paper-notebook [data-notebook-close]').click();
await page.waitForTimeout(400);

// D. 首页状态行
await page.evaluate(() => { location.hash = '#/home'; });
await page.waitForTimeout(800);
const status = await page.locator('.home-progress').textContent();
check('D 首页显示预习三问 3/3', status.includes('预习三问 3 / 3'), status.replace(/\s+/g, ' ').trim());

// E. 非 journey 存档不受影响（旧流程仍用阶段轨）
await page.evaluate(async () => {
  const lab = await import('./lab-state.js');
  const state = lab.freshState();
  const run = state.current;
  delete run.journeyVersion; delete run.journeyRuns;
  run.notebook.guidedReading = false;
  run.notebook.sections.purpose = { text: '旧流程已有内容，不触发空档迁移。', sourceIds: [], updatedAt: null };
  run.exploration = { step: 4, papers: ['R1'], revealed: true, routeChosen: true };
  localStorage.setItem('flavoglycolab.workbench.v1', JSON.stringify(state));
  location.hash = '#/stage/1';
});
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForSelector('.workflow', { timeout: 20000 });
const legacy = await page.evaluate(() => ({ rail: !!document.querySelector('.chapter-rail'), stages: document.querySelectorAll('#workflow-content > .stage, #workflow-content .stage').length }));
check('E 非 journey 存档仍为阶段轨', legacy.rail === false && legacy.stages === 6, JSON.stringify(legacy));

await browser.close();
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} PASS`);
process.exit(failed.length ? 1 : 0);
