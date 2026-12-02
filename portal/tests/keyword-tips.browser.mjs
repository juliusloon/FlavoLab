// TASK-124 同步：v1.8-toplayer 行为＋图片外置后的 ES 模块供给（原 1.2 断言与经典
// <script src> 供给均已过期）。11 项冻结行为检查＋外置图片加载/大图附加检查。
// 用法：node portal/tests/keyword-tips.browser.mjs
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const out=fileURLToPath(new URL('../../temp/task-124/portal/keyword-guard/',import.meta.url));await fs.mkdir(out,{recursive:true});
const root=fileURLToPath(new URL('../',import.meta.url));
const script=await fs.readFile(new URL('../legacy/student/flavo-keyword-tips.js',import.meta.url));
const assetsDir=path.join(root,'legacy/student/assets/keyword-tips');
const html='<!doctype html><html><body><main id="app"><p id="initial">UDP-葡萄糖与普通文字</p><input id="answer" value="保留人工输入"><div id="dynamic"></div><div id="imgwords"><p>糖基转移酶</p><p>蔗糖合酶</p><p>UDP-葡萄糖</p></div></main><script type="module" src="/tips.js"></script></body></html>';
const browser=await chromium.launch();const context=await browser.newContext({viewport:{width:1440,height:900}});const page=await context.newPage();
const report={checks:[],errors:[]};page.on('pageerror',e=>report.errors.push(e.message));
try{
 await context.route('http://keyword-test.invalid/**',async route=>{
  const url=route.request().url();
  if(url.endsWith('tips.js'))return route.fulfill({body:script,contentType:'application/javascript; charset=utf-8'});
  const m=url.match(/\/assets\/keyword-tips\/([\w.-]+)$/);
  if(m)return route.fulfill({body:await fs.readFile(path.join(assetsDir,m[1])),contentType:m[1].endsWith('.png')?'image/png':'image/jpeg'});
  return route.fulfill({body:html,contentType:'text/html; charset=utf-8'});
 });
 await page.goto('http://keyword-test.invalid/');
 await page.waitForFunction(()=>window.FlavoKeywordTips?.version==='1.8-toplayer');
 assert.equal(await page.locator('#initial .fkw-term').count(),1);report.checks.push('initial keyword marked once');
 await page.evaluate(()=>{window.__mutations=0;window.__batches=[];new MutationObserver(ms=>{window.__mutations+=ms.length;window.__batches.push(ms.length)}).observe(document.body,{childList:true,subtree:true,characterData:true});document.querySelector('#dynamic').innerHTML=Array.from({length:80},(_,i)=>'<p>普通文字 '+i+'</p>').join('')});
 await page.waitForTimeout(900);const before=await page.evaluate(()=>window.__mutations);await page.waitForTimeout(800);
 assert.equal(await page.evaluate(()=>window.__mutations),before);report.checks.push('non-keyword insertions reach idle without self mutations');
 await page.evaluate(()=>{document.querySelector('#dynamic p').firstChild.data='UDP-葡萄糖随后改变'});await page.waitForTimeout(700);
 const afterCd=await page.evaluate(()=>window.__mutations);await page.waitForTimeout(800);
 assert.equal(await page.evaluate(()=>window.__mutations),afterCd);report.checks.push('characterData change reaches idle (v1.8 does not rescan text edits)');
 await page.evaluate(()=>{for(let i=0;i<100;i++){const p=document.createElement('p');p.textContent=i%2?'UDP-葡萄糖 '+i:'普通追加 '+i;document.querySelector('#dynamic').append(p)}});await page.waitForTimeout(700);
 assert.equal(await page.locator('#dynamic .fkw-term').count(),50);report.checks.push('added element nodes with keywords marked (50)');
 const count=await page.evaluate(()=>window.__mutations);await page.waitForTimeout(800);
 assert.equal(await page.evaluate(()=>window.__mutations),count);report.checks.push('mixed SPA updates reach idle');
 await page.evaluate(()=>{document.querySelector('#dynamic').appendChild(document.createTextNode('UDP-葡萄糖 裸文本追加'))});await page.waitForTimeout(700);
 assert.equal(await page.locator('#dynamic .fkw-term').count(),51);report.checks.push('bare text node addition marked via wrap path');
 const count2=await page.evaluate(()=>window.__mutations);await page.waitForTimeout(1200);
 assert.equal(await page.evaluate(()=>window.__mutations),count2);report.checks.push('wrap path reaches idle (no self-excitation)');
 const batches=await page.evaluate(()=>window.__batches);const maxBatch=Math.max(...batches);
 assert.ok(maxBatch<5000,'max mutation batch '+maxBatch+' should stay bounded');report.checks.push('mutation batches bounded (max='+maxBatch+')');
 await page.evaluate(()=>{FlavoKeywordTips.rescan();FlavoKeywordTips.rescan()});
 assert.equal(await page.locator('#dynamic .fkw-term').count(),52);
 assert.equal(await page.locator('.fkw-term .fkw-term').count(),0);
 assert.equal(await page.locator('#answer').inputValue(),'保留人工输入');report.checks.push('manual rescan idempotent; input unchanged');
 await page.locator('#initial .fkw-term').focus();await page.waitForTimeout(300);
 assert.equal(await page.locator('.fkw-pop').count(),1);report.checks.push('keyboard glossary remains available');
 await page.locator('#initial .fkw-term').hover();await page.waitForTimeout(400);
 assert.ok(await page.evaluate(()=>{const p=document.querySelector('.fkw-pop');return p&&getComputedStyle(p).opacity==='1'}));report.checks.push('hover shows glossary card');
 // 附加：外置图片加载与大图
 for(const id of ['gt','sus','udpg']){
  const term=page.locator(`#imgwords .fkw-term[data-fkw="${id}"]`).first();
  await term.scrollIntoViewIfNeeded();await term.hover();
  await page.waitForFunction(()=>{const i=document.querySelector('.fkw-pop img');return i&&i.complete&&i.naturalWidth>0},{timeout:10000});
  assert.ok(await page.evaluate(()=>!document.querySelector('.fkw-pop img').src.startsWith('data:')));
  await page.mouse.move(5,5);await page.waitForTimeout(450);
 }
 report.checks.push('external card images load (gt/sus/udpg)');
 await page.locator('#imgwords .fkw-term[data-fkw="gt"]').first().hover();await page.waitForTimeout(600);
 await page.evaluate(()=>document.querySelector('.fkw-zoom').click());await page.waitForTimeout(500);
 assert.ok(await page.evaluate(()=>{const i=document.querySelector('.fkw-lb img');return i&&i.complete&&i.naturalWidth>0}));report.checks.push('lightbox zoom loads external image');
 await page.keyboard.press('Escape');await page.waitForTimeout(300);
 assert.deepEqual(report.errors,[]);
}catch(e){report.failure=String(e);process.exitCode=1;}finally{await fs.writeFile(out+'/keyword.json',JSON.stringify(report,null,2));await browser.close();console.log(JSON.stringify(report));}