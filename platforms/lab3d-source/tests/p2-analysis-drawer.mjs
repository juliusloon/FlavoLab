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

async function seed({ stage, sampled, resultsReview }) {
  await page.evaluate(async ({ stage, sampled, resultsReview }) => {
    const lab = await import('./lab-state.js');
    const content = await (await fetch('./content/demo-content.json')).json();
    const state = lab.freshState();
    const run = state.current;
    run.exploration = { step: 4, papers: ['R1', 'R2', 'R3'], revealed: true, routeChosen: true };
    lab.selectRoute(run, 'R1');
    const src = content.sources.find(s => s.source_id === 'Pei2019');
    for (const key of ['principle', 'scheme']) run.notebook.reading[key].review = { sourceId: src.source_id, sourceSha256: src.source_sha256, mode: 'skipped', at: new Date().toISOString() };
    if (resultsReview) run.notebook.reading.results.review = { sourceId: src.source_id, sourceSha256: src.source_sha256, mode: 'skipped', at: new Date().toISOString() };
    const group = content.notebook.condition_groups.find(g => g.route === 'R1' && g.id === 'R1-STD') || content.notebook.condition_groups.find(g => g.route === 'R1');
    Object.assign(run.notebook.plan, { volume: '0.1', concentration: '1.25', temperature: '35', ph: '7.5', duration: '30', samples: '30', control: 'both', hypothesis: '补料提高 UDP-葡萄糖再生效率，产物浓度随反应时间上升。', ugtActivity: '70', susActivity: '120', scale: 'standard_100uL', feedSchedule: 'none', buffer: 'phosphate_50mM', dmso: '8', conditionGroupId: group.id });
    lab.confirmNotebookPlan(run, content);
    run.notebook.execution = null;
    if (sampled) {
      run.operation = 'sampled';
      run.samples = [{ id: 'R1-30min', group: '实验组', plannedTime: 30, observation: null, quantitative_result: null, status: 'awaiting_evidence' }];
    }
    run.stage = stage;
    localStorage.setItem('flavoglycolab.workbench.v1', JSON.stringify(state));
    location.hash = `#/stage/${stage + 1}`;
  }, { stage, sampled, resultsReview });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.lab3d-topbar', { timeout: 20000 });
}

// 场景 A：操作中途点“分析区”→ 面板打开但保持锁定引导
await page.goto(BASE, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.workspace', { timeout: 20000 });
await seed({ stage: 3, sampled: false, resultsReview: false });
await page.waitForSelector('.lab3d-host.is-live', { timeout: 90000 });
await page.frameLocator('iframe.lab3d-frame').locator('#zones button[data-zone="analysis"]').click();
await page.waitForSelector('#analysis-drawer:not([hidden])', { timeout: 10000 });
check('A 分析区消息打开面板', true);
const lockText = await page.locator('#analysis-drawer .drawer-locked').first().textContent();
check('A 未取样时锁定引导', lockText.includes('操作与取样'), lockText.trim());
await page.locator('#analysis-drawer [data-analysis-close]').click();
check('A 关闭按钮生效', await page.locator('#analysis-drawer').isHidden());

// 场景 B：已取样 + 结果审查完成 → stage 4 仍为全屏操作台，完成卡换为分析入口
await seed({ stage: 4, sampled: true, resultsReview: true });
check('B stage 4 保持全屏操作台', await page.evaluate(() => document.body.classList.contains('fg-bench-mode')));
const cardText = await page.locator('.lab3d-complete-card').textContent();
check('B 完成卡换为分析入口', cardText.includes('整理结果与分析'), cardText.replace(/\s+/g, ' ').trim());
await page.locator('.lab3d-complete-card [data-action="open-analysis"]').click();
await page.waitForSelector('#analysis-drawer:not([hidden])', { timeout: 10000 });
const identItems = await page.locator('#analysis-drawer .ident-list > li').count();
check('B 鉴定证据清单（R1 两项）', identItems === 2, `count=${identItems}`);
check('B 定量表单渲染', await page.locator('#analysis-drawer #nb-analysis').count() === 1);
const gate0 = await page.locator('#analysis-drawer .drawer-gate').textContent();
check('B 门槛状态初始未完成', gate0.includes('鉴定证据 未写入') && gate0.includes('定量计算 未完成'), gate0.replace(/\s+/g, ' ').trim());
await page.screenshot({ path: '/tmp/p2-drawer.png' });

// 场景 C：面板内完成鉴定证据 + 定量计算两条写入，再 nb-to-final
await page.locator('#analysis-drawer [data-analysis-pick="PEI2019-F01B"]').click();
await page.waitForTimeout(300);
check('C 选鉴定证据后表单同步', await page.locator('#analysis-drawer select[data-paper-evidence]').inputValue().then(v => v === 'PEI2019-F01B'));
await page.locator('#analysis-drawer [data-paper-summarize]').click();
await page.waitForTimeout(300);
const extraction = await page.locator('#analysis-drawer [data-nb="analysis.extraction"]').inputValue();
check('C 整理已登记内容', extraction.includes('PEI2019-F01B'), extraction.slice(0, 60));
await page.locator('#analysis-drawer #nb-analysis button[type="submit"]').click();
await page.waitForTimeout(500);
const gate1 = await page.locator('#analysis-drawer .drawer-gate').textContent();
check('C 写入鉴定证据后门槛更新', gate1.includes('鉴定证据 ✓ 已写入'), gate1.replace(/\s+/g, ' ').trim());

const calcId = await page.evaluate(async () => {
  const { CALC_WHITELIST } = await import('./analysis-engine.js');
  return CALC_WHITELIST.find(x => x.evidenceIds.some(id => id.startsWith('PEI2019')))?.id || '';
});
check('C 找到可计算公式', !!calcId, calcId);
const calcEvidence = await page.evaluate(async id => {
  const { CALC_WHITELIST } = await import('./analysis-engine.js');
  return CALC_WHITELIST.find(x => x.id === id).evidenceIds.find(e => e.startsWith('PEI2019'));
}, calcId);
await page.locator('#analysis-drawer select[data-paper-evidence]').selectOption(calcEvidence);
await page.waitForTimeout(400);
await page.locator('#analysis-drawer [data-paper-summarize]').click();
await page.waitForTimeout(300);
await page.locator('#analysis-drawer select[data-nb="analysis.calculationId"]').selectOption(calcId);
await page.waitForTimeout(500);
await page.locator('#analysis-drawer #nb-analysis button[type="submit"]').click();
await page.waitForTimeout(500);
const gate2 = await page.locator('#analysis-drawer .drawer-gate').textContent();
check('C 写入计算后门槛全绿', gate2.includes('鉴定证据 ✓ 已写入') && gate2.includes('定量计算 ✓ 已完成'), gate2.replace(/\s+/g, ' ').trim());
await page.screenshot({ path: '/tmp/p2-drawer-filled.png' });

await page.locator('#analysis-drawer [data-action="nb-to-final"]').click();
await page.waitForTimeout(800);
const after = await page.evaluate(() => {
  const state = JSON.parse(localStorage.getItem('flavoglycolab.workbench.v1'));
  return { reviewed: state.current.analysisReviewed, stage: state.current.stage, entries: state.current.notebook.analysis.entries.length };
});
check('C 本篇完成（analysisReviewed）', after.reviewed === true && after.entries === 2, JSON.stringify(after));

await browser.close();
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} PASS`);
process.exit(failed.length ? 1 : 0);
