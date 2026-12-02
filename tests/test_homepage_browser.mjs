import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const base=process.env.FRONTEND_URL||'http://127.0.0.1:8786/';
const out=process.env.QA_OUTPUT||'/tmp/flavoglycolab-task-071/homepage';
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
const checks=[],errors=[];const ok=(name,value)=>{assert.ok(value,name);checks.push(name);};
const key='flavoglycolab.workbench.v1';
const run=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
try {
 for(const [width,height] of [[1536,960],[900,1000],[390,844]]) {
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'}),p=await ctx.newPage();p.setDefaultTimeout(12000);
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('net::ERR_ABORTED'))errors.push(m.text());});
  await p.route('**/api/health',r=>r.fulfill({json:{configured:false}}));
  await p.goto(base);await p.locator('.home-page').waitFor();
  ok(`${width}: page identity`,(await p.title()).includes('FlavoGlycoLab')&&(await p.locator('h1').textContent()).includes('虚拟实验室'));
  ok(`${width}: six phases`,JSON.stringify(await p.locator('.home-stages strong').allTextContents())===JSON.stringify(['预习与路线','体系配制','设备设置','操作与取样','文献数据分析','最终实验报告']));
  ok(`${width}: start precedes resume`,await p.locator('main [data-action=new]').evaluate(el=>Boolean(el.compareDocumentPosition(document.querySelector('.home-actions a')) & Node.DOCUMENT_POSITION_FOLLOWING)));
  ok(`${width}: molecule and candidate boundaries`,await p.locator('[data-identity]').count()===5&&(await p.locator('.home-flow').first().innerText()).includes('计算候选')&&(await p.locator('.home-feature-list').innerText()).includes('3D 实验台'));
  ok(`${width}: locked phases cannot navigate`,await p.locator('.home-stages [aria-disabled=true]').count()===5&&await p.locator('.home-stages li a').count()===1);
  ok(`${width}: floating controls hidden`,!(await p.locator('.fg-site-controls').isVisible())&&!(await p.locator('#notebook-launcher').isVisible())&&!(await p.locator('#tutor-launcher').isVisible()));
  ok(`${width}: no overflow or error overlay`,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)&&await p.locator('vite-error-overlay,nextjs-portal').count()===0);
  await p.screenshot({path:`${out}/home-${width}.png`,fullPage:true});
  const settings=p.locator('[data-action=home-settings]');await settings.click();ok(`${width}: settings opens`,await p.locator('#settings-dialog').isVisible());await p.keyboard.press('Escape');
  ok(`${width}: settings returns focus`,await settings.evaluate(el=>document.activeElement===el));
  await p.getByRole('link',{name:'实验记录'}).click();ok(`${width}: records available`,p.url().endsWith('#/records')&&await p.getByRole('heading',{name:'实验记录'}).isVisible());
  await p.goto(base);await p.locator('.home-page').waitFor();await p.locator('main [data-action=new]').click();ok(`${width}: new opens confirmation`,await p.locator('#confirm-dialog').isVisible());
  await p.locator('#confirm-dialog [value=confirm]').click();await p.locator('.intro-act[data-act="1"]').waitFor();
  ok(`${width}: start reaches intro with locked controls`,p.url().endsWith('#/intro/1')&&await p.locator('#notebook-launcher').isDisabled()&&await p.locator('#tutor-launcher').isDisabled()&&!await p.locator('.left-dock').isVisible());
  await p.locator('[data-action=intro-next]').click();await p.locator('[data-action=intro-next]').click();await p.locator('[data-action=intro-enter]').click();await p.locator('[data-notebook=report]').click();await p.locator('[data-nb="sections.purpose"]').fill('本轮实验的草稿，不应被取消操作清空');
  await p.locator('[data-notebook-close]').click();const before=await run(p);await p.locator('#nav-home').click();await p.locator('#home-confirm-dialog [value=confirm]').click();await p.locator('.home-page').waitFor();
  await p.locator('main [data-action=new]').click();await p.locator('#confirm-dialog [value=cancel]').click();
  ok(`${width}: cancel preserves draft`,(await run(p)).current.notebook.sections.purpose.text===before.current.notebook.sections.purpose.text);
  await p.getByRole('link',{name:'继续实验',exact:true}).click();await p.locator('[data-notebook=report]').click();
  ok(`${width}: resume restores draft`,await p.locator('[data-nb="sections.purpose"]').inputValue()===before.current.notebook.sections.purpose.text);
  await p.locator('[data-notebook-close]').click();await p.locator('#nav-home').click();await p.locator('#home-confirm-dialog [value=confirm]').click();await p.locator('.home-page').waitFor();
  await p.locator('main [data-action=new]').click();await p.locator('#confirm-dialog [value=confirm]').click();await p.locator('.intro-act[data-act="1"]').waitFor();
  const after=await run(p);ok(`${width}: confirmed new resets current only`,after.current.id!==before.current.id&&!after.current.notebook.sections.purpose.text&&JSON.stringify(after.records)===JSON.stringify(before.records));
  await ctx.close();
 }
 ok('no application errors',errors.length===0);
 await fs.writeFile(out+'/checks.json',JSON.stringify({base,checks,errors},null,2));console.log(JSON.stringify({checks:checks.length,errors,out}));
} finally {await browser.close();}
