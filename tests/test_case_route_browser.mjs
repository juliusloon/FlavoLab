// TASK-069: route-specific report questions, common prose and route draft history.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {STORAGE_KEY,hydrate} from '../portal/legacy/student/lab-state.js';
const url=process.env.FRONTEND_URL||'http://127.0.0.1:8786/';const out=process.env.QA_OUTPUT||'/tmp/flavoglycolab-task-069/routes';await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});const checks=[],errors=[];const ok=(name,v)=>{assert.ok(v,name);checks.push(name);};
try{for(const width of [1536,1280,390]){
 const ctx=await browser.newContext({viewport:{width,height:width===390?844:960},reducedMotion:'reduce'}),p=await ctx.newPage();p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));await p.route('**/api/health',r=>r.fulfill({json:{configured:false}}));await p.goto(url+'#/notebook');await p.locator('.experiment-notebook').waitFor();
 await p.locator('[data-choose-route=R1]').click();await p.locator('[data-nb="sections.purpose"]').fill('三路线共用的目的与证据计划');await p.locator('#nb-questions summary').click();await p.locator('[data-nb="sections.questions"]').fill('R1自己的GmSUS档位问题草稿');await p.locator('[data-nb="inquiry.variable"]').fill('GmSUS档位');
 ok(`${width} R1 inquiry`,(await p.locator('#nb-questions blockquote').textContent()).includes('GmSUS'));
 await p.locator('#notebook-page-report [data-notebook=Pei2019]').click();await p.locator('[data-paper-note=Pei2019]').fill('阅读笔记在路线切换后保留');await p.locator('[data-notebook-tab=report]').click();
 await p.locator('[data-choose-route=R2]').click();ok(`${width} R2 has another question`,(await p.locator('#nb-questions blockquote').textContent()).includes('60与240'));
 ok(`${width} R2 does not inherit route prose`,await p.locator('[data-nb="sections.questions"]').inputValue()==='');await p.locator('[data-nb="sections.questions"]').fill('R2自己的时序与选择性草稿');
 await p.locator('[data-choose-route=R3]').click();ok(`${width} R3 has feed-efficiency question`,(await p.locator('#nb-questions blockquote').textContent()).includes('单位投料效率'));
 await p.locator('[data-choose-route=R1]').click();ok(`${width} returning restores route draft`,await p.locator('[data-nb="sections.questions"]').inputValue()==='R1自己的GmSUS档位问题草稿');
 const s=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),STORAGE_KEY);ok(`${width} common and paper notes preserved`,s.current.notebook.sections.purpose.text==='三路线共用的目的与证据计划'&&s.current.paperNotes.Pei2019==='阅读笔记在路线切换后保留');ok(`${width} no executed history inherited`,!s.current.benchV53&&s.current.samples.length===0&&!s.current.planConfirmed);
 ok(`${width} route history hydrates`,hydrate(JSON.stringify(s)).current.notebook.routeHistory.length>=1);await p.reload();await p.locator('.experiment-notebook').waitFor();ok(`${width} refreshed route draft preserved`,await p.locator('[data-nb="sections.questions"]').inputValue()==='R1自己的GmSUS档位问题草稿');ok(`${width} no horizontal overflow`,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await p.screenshot({path:`${out}/route-${width}.png`});await ctx.close();
}ok('no application errors',errors.length===0);await fs.writeFile(out+'/checks.json',JSON.stringify({checks,errors},null,2));console.log(JSON.stringify({checks:checks.length,errors,out}));}finally{await browser.close();}
