import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const base = process.env.FRONTEND_URL || 'http://127.0.0.1:8793/';
const browser = await chromium.launch({headless:true});
const errors=[];
try {
  const ctx=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.goto(base+'#/home');
  await page.locator('.home-page').waitFor();
  await page.screenshot({path:'/tmp/flavoglycolab-task093-home.png'});
  for (const route of ['r1-a','r1-b','r2','r2-extension','r3']) {
    const href=`./lab3d/design.html?route=${route}`;
    const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
    await p.goto(new URL(href,base).href);
    assert.equal(await p.locator('select[name=route]').inputValue(),route);
    await p.close();
  }
  await page.locator('[data-action=home-settings]').click();
  await page.locator('#developer-mode').check();
  await page.evaluate(() => { location.hash = '#/stage/2'; });
  await page.locator('.bench3d-frame').waitFor({timeout:15000});
  let frame=page.frameLocator('.bench3d-frame');
  assert.equal(await frame.locator('select[name=route]').inputValue(),'r2');
  await page.screenshot({path:'/tmp/flavoglycolab-task093-design.png'});
  await frame.getByRole('button',{name:'开始实验',exact:true}).click();
  await frame.locator('iframe[title="全屏 3D 实验台"]').waitFor({timeout:20000});
  const scene=frame.frameLocator('iframe[title="全屏 3D 实验台"]');
  await scene.locator('canvas').waitFor({timeout:30000});
  await page.waitForTimeout(1500);
  await page.screenshot({path:'/tmp/flavoglycolab-task093-3d.png'});
  const take = scene.getByRole('button',{name:'拿取 微量移液枪 P20',exact:true});
  await take.click();
  await scene.getByRole('button',{name:'拿取 微量移液枪 P20',exact:true}).waitFor({state:'hidden',timeout:15000});
  await page.getByRole('button',{name:'打开原操作台（历史记录）'}).click();
  assert.equal(await page.locator('#bench-host').isVisible(),true);
  await page.getByRole('button',{name:'返回三维实验室'}).click();
  assert.equal(await page.locator('.bench3d-frame').isVisible(),true);
  assert.deepEqual(errors,[]);
  console.log('PASS: five direct route entries, integrated R1→r2, started 3D canvas, legacy switch, no browser errors');
} finally { await browser.close(); }
