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

// 场景 A：进行中的 3D 操作台（stage 3，设备设置）
await page.evaluate(async () => {
  const lab = await import('./lab-state.js');
  const content = await (await fetch('./content/demo-content.json')).json();
  const state = lab.freshState();
  const run = state.current;
  run.exploration = { step: 4, papers: ['R1', 'R2', 'R3'], revealed: true, routeChosen: true };
  lab.selectRoute(run, 'R1');
  const src = content.sources.find(s => s.source_id === 'Pei2019');
  for (const key of ['principle', 'scheme']) run.notebook.reading[key].review = { sourceId: src.source_id, sourceSha256: src.source_sha256, mode: 'skipped', at: new Date().toISOString() };
  const group = content.notebook.condition_groups.find(g => g.route === 'R1' && g.id === 'R1-STD') || content.notebook.condition_groups.find(g => g.route === 'R1');
  Object.assign(run.notebook.plan, { volume: '0.1', concentration: '1.25', temperature: '35', ph: '7.5', duration: '30', samples: '30', control: 'both', hypothesis: '补料提高 UDP-葡萄糖再生效率，产物浓度随反应时间上升。', ugtActivity: '70', susActivity: '120', scale: 'standard_100uL', feedSchedule: 'none', buffer: 'phosphate_50mM', dmso: '8', conditionGroupId: group.id });
  lab.confirmNotebookPlan(run, content);
  run.notebook.execution = null; // 与 nb-confirm 处理器一致：能力判定快照不落盘
  if (run.stage !== 3 || run.planCapability !== 'instrument') throw Error(`seed mismatch: stage=${run.stage} capability=${run.planCapability}`);
  run.lab3d = { stepIndex: 2, totalSteps: 17, stepTitle: '设定恒温水浴温度', stage: '设备设置', at: new Date().toISOString() };
  localStorage.setItem('flavoglycolab.workbench.v1', JSON.stringify(state));
  localStorage.setItem('flavoglycolab.last-page.v1', '/stage/4');
  location.hash = '#/stage/4';
});
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForSelector('.lab3d-topbar', { timeout: 20000 });

check('A 顶栏渲染', await page.locator('.lab3d-topbar').isVisible());
check('A body 全屏类', await page.evaluate(() => document.body.classList.contains('fg-bench-mode')));
check('A 左 dock 隐藏', await page.evaluate(() => document.querySelector('.left-dock').hidden));
check('A 悬浮钮隐藏', await page.evaluate(() => getComputedStyle(document.querySelector('#notebook-launcher')).display === 'none' && getComputedStyle(document.querySelector('#tutor-launcher')).display === 'none'));
const progressText = (await page.locator('.lab3d-topbar-progress').textContent()) || '';
check('A 顶栏进度文案', progressText.includes('设备设置') && progressText.includes('3 / 17'), progressText.trim());
check('A 路线徽章', await page.locator('.lab3d-topbar .bench-route-label').textContent().then(t => t.includes('R1')));

const frame = page.locator('iframe.lab3d-frame');
await frame.waitFor({ state: 'attached', timeout: 20000 });
check('A iframe 指向发布版本', await frame.getAttribute('src').then(s => s.includes('/lab3d/') && s.includes('route=R1') && s.includes('embed=1')));
await page.waitForSelector('.lab3d-host.is-live', { timeout: 90000 }).catch(() => { });
check('A 操作台就绪 fgl:ready', await page.locator('.lab3d-host.is-live').count() === 1);

const ratio = await page.evaluate(() => {
  const host = document.querySelector('.lab3d-host').getBoundingClientRect();
  return host.height / window.innerHeight;
});
check('A 操作台占视口高度 ≥85%', ratio >= 0.85, ratio.toFixed(3));
await page.screenshot({ path: '/tmp/p1-bench-full.png' });

// 场景 B：操作台已完成 → 悬浮完成卡
await page.evaluate(() => {
  const state = JSON.parse(localStorage.getItem('flavoglycolab.workbench.v1'));
  const run = state.current;
  run.operation = 'sampled';
  run.samples = [{ id: 'R1-30min', group: '实验组', plannedTime: 30, observation: null, quantitative_result: null, status: 'awaiting_evidence' }];
  delete run.lab3d;
  localStorage.setItem('flavoglycolab.workbench.v1', JSON.stringify(state));
});
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForSelector('.lab3d-complete-card', { timeout: 20000 });
check('B 完成悬浮卡渲染', await page.locator('.lab3d-complete-card').isVisible());
const doneText = (await page.locator('.lab3d-topbar-progress').textContent()) || '';
check('B 顶栏完成文案', doneText.includes('已完成'), doneText.trim());
await page.screenshot({ path: '/tmp/p1-bench-complete.png' });

// 场景 C：退出操作台恢复常规布局
await page.click('.lab3d-exit');
await page.waitForFunction(() => !document.body.classList.contains('fg-bench-mode'), null, { timeout: 10000 });
check('C 退出操作台恢复常规布局', true);
check('C 左 dock 恢复', await page.evaluate(() => !document.querySelector('.left-dock').hidden));
await page.screenshot({ path: '/tmp/p1-bench-exit.png' });

await browser.close();
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} PASS`);
process.exit(failed.length ? 1 : 0);
