import { chromium } from 'playwright';

const BASE = 'http://10.70.160.64:8767/';
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` · ${detail}` : ''}`);
};

const browser = await chromium.launch({ args: ['--no-sandbox'] });

// 宽屏：五层结构
const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
await page.goto(BASE, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.course-map.v2', { timeout: 20000 });
check('宽屏 五层容器', true);
check('宽屏 01 分子与意义', await page.locator('.course-root .map-why').textContent().then(t => t.includes('为什么做这三个实验') && t.includes('规模梯度')));
check('宽屏 02 三问难点卡', await page.locator('.map-challenge').count() === 3, `count=${await page.locator('.map-challenge').count()}`);
check('宽屏 03 泳道难点行', await page.locator('.course-difficulty').count() === 3, await page.locator('.course-difficulty').first().textContent());
check('宽屏 03 知识点绿签', await page.locator('.course-kp span').count() >= 7, `count=${await page.locator('.course-kp span').count()}`);
check('宽屏 04 汇聚意义', await page.locator('.course-goal .course-note').textContent().then(t => t.includes('供体经济学')));
check('宽屏 05 能力训练带', await page.locator('.course-skills li').count() === 5, `count=${await page.locator('.course-skills li').count()}`);
const cols = await page.evaluate(() => getComputedStyle(document.querySelector('.course-map.v2')).gridTemplateColumns.split(' ').length);
check('宽屏 五轨网格（三段式五层）', cols === 5, `cols=${cols}`);
await page.locator('.home-map').scrollIntoViewIfNeeded();
await page.screenshot({ path: '/tmp/p3-map-wide.png' });

// 窄屏：单列折叠
const narrow = await browser.newPage({ viewport: { width: 760, height: 1200 } });
await narrow.goto(BASE, { waitUntil: 'domcontentloaded' });
await narrow.waitForSelector('.course-map.v2', { timeout: 20000 });
const singleCol = await narrow.evaluate(() => {
  const el = document.querySelector('.course-map.v2');
  return getComputedStyle(el).gridTemplateColumns.split(' ').length === 1;
});
check('窄屏 单列折叠', singleCol);
check('窄屏 连接箭头隐藏', await narrow.evaluate(() => getComputedStyle(document.querySelector('.course-link-arrow')).display === 'none'));
await narrow.locator('.home-map').scrollIntoViewIfNeeded();
await narrow.screenshot({ path: '/tmp/p3-map-narrow.png' });

await browser.close();
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} PASS`);
process.exit(failed.length ? 1 : 0);
