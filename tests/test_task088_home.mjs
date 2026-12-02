// TASK-088: home innovation acceptance (per 逆向分子设计平台教学流程与异槲皮素案例设计方案).
// The home page is intentionally redesigned, so this test replaces the retired
// home parity test with acceptance checks of the new content/interaction.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const url = process.env.FRONTEND_URL || 'http://127.0.0.1:8789/';
const out = process.env.QA_OUTPUT || '/tmp/flavoglycolab-task-088';
await fs.mkdir(out, {recursive: true});
const browser = await chromium.launch({headless: true, ...(process.env.CHROMIUM_EXECUTABLE ? {executablePath: process.env.CHROMIUM_EXECUTABLE} : {})});
const checks = [], errors = [];
const ok = (name, v) => { assert.ok(v, name); checks.push(name); };

try {
  const ctx = await browser.newContext({viewport: {width: 1536, height: 960}, reducedMotion: 'reduce'});
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror', e => errors.push(e.message));
  await p.route('**/api/health', r => r.fulfill({json: {configured: false}}));
  await p.goto(new URL('#/home', url).href, {waitUntil: 'networkidle'});
  await p.waitForTimeout(300);

  // 一/二：搜索默认展示五条路径
  ok('five path cards', await p.locator('.path-card').count() === 5);
  ok('method badges', await p.locator('.method-badge').count() === 5);
  ok('cards answer doc questions', (await p.locator('.path-card').first().innerText()).includes('起始原料') && (await p.locator('.path-card').first().innerText()).includes('需要确认什么'));
  ok('R1-B acid warning detail present', (await p.locator('.path-card').nth(1).innerText()).includes('进一步水解'));
  ok('native lab3d entry links', await p.locator('.path-card a.button[href^="./lab3d/design.html?route="]').count() === 5);

  // 展开详情
  await p.locator('.path-card').first().getByRole('button', {name: '查看反应过程'}).click();
  ok('reaction detail expands', (await p.locator('.path-card').first().innerText()).includes('设计结构 ≠ 已鉴定产物'));

  // 八.2：其他分子诚实空态
  await p.locator('.search-bar input').fill('青蒿素');
  await p.locator('.search-bar button').click();
  ok('unknown molecule honest empty state', await p.locator('.search-empty').count() === 1 && (await p.locator('.search-empty').innerText()).includes('数据库暂无'));
  await p.locator('.search-bar input').fill('异槲皮素');
  await p.locator('.search-bar button').click();
  ok('back to known molecule restores cards', await p.locator('.path-card').count() === 5);

  // 四：加入比较 + 起始物不同提示
  await p.locator('.path-card').nth(0).getByRole('button', {name: '加入比较'}).click();
  await p.locator('.path-card').nth(1).getByRole('button', {name: '加入比较'}).click();
  ok('workspace shows pair', await p.locator('.compare-slot.filled').count() === 2);
  ok('different-start hint shown', await p.locator('.compare-hint').count() === 1);
  ok('focus choices visible', await p.locator('.focus-choices input[type=radio]').count() === 2);

  // 推荐比较预设
  await p.locator('.compare-preset').nth(2).click();
  ok('preset fills pair', (await p.locator('.compare-slot.filled').first().innerText()).includes('R2 双酶糖基化'));

  // 第二步：初步判断草稿跨刷新保留
  await p.locator('.judge-form textarea').nth(0).fill('我认为双酶体系更容易获得目标连接方式。');
  await p.locator('.judge-form textarea').nth(1).fill('酶催化对位点选择性更强，但需要谱图证据。');
  await p.locator('.judge-form input').fill('产物鉴定谱图与 30 min 产物浓度');
  await p.waitForTimeout(300);
  await p.reload({waitUntil: 'networkidle'});
  await p.waitForTimeout(300);
  ok('judgment draft persists', (await p.locator('.judge-form textarea').nth(0).inputValue()).includes('双酶体系'));
  ok('reason draft persists', (await p.locator('.judge-form textarea').nth(1).inputValue()).includes('选择性'));
  ok('evidence draft persists', (await p.locator('.judge-form input').inputValue()).includes('谱图'));

  // 教学主线与既有入口
  ok('five-step teaching strip', await p.locator('.home-journey article').count() === 5);
  ok('FlavoRetro link retained', await p.locator('a[href="http://127.0.0.1:8877/"]').count() === 1);
  ok('3D native link retained', await p.locator('a[href="./lab3d/"]').count() >= 1);

  // 移动端视口
  await p.setViewportSize({width: 390, height: 844});
  await p.waitForTimeout(200);
  ok('mobile no horizontal overflow', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));

  await p.setViewportSize({width: 1536, height: 960});
  await p.screenshot({path: `${out}/home-innovated.png`, fullPage: true});
  await ctx.close();

  // 3D 实验室同源可达（带 native 链接目标）
  const p2 = await (await browser.newContext({viewport: {width: 1440, height: 900}})).newPage();
  const errs3d = [];
  p2.on('pageerror', e => errs3d.push(e.message.slice(0, 80)));
  await p2.goto(new URL('./lab3d/design.html?route=r2', url).href.replace('/#/', '/'), {waitUntil: 'domcontentloaded'});
  await p2.waitForTimeout(4500);
  ok('immersive 3D reachable natively', await p2.locator('select[name=route]').inputValue() === 'r2' && errs3d.length === 0);
  await ctx.close();

  ok('no page errors', errors.length === 0);
  await fs.writeFile(out + '/checks.json', JSON.stringify({checks, errors}, null, 2));
  console.log(JSON.stringify({checks: checks.length, errors, out}));
} finally {
  await browser.close();
}
