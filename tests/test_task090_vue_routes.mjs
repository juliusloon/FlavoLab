import {chromium} from 'playwright'
import {freshState, STORAGE_KEY} from '../portal/legacy/student/lab-state.js'
import assert from 'node:assert/strict'
const base = (process.env.FRONTEND_URL || 'http://127.0.0.1:8789/').replace(/\/$/, '');
const b=await chromium.launch(); const e=[];
for (const [hash,title] of [['#/not-a-page','页面未找到'],['#/stage/5','这一页尚未解锁']]) {
 const p=await b.newPage(); p.on('pageerror',x=>e.push(x.message)); await p.goto(base + '/' + hash,{waitUntil:'networkidle'}); await p.getByRole('heading',{name:title}).waitFor(); assert.equal(await p.getByRole('button',{name:'← 返回上一页'}).count(),1); assert.equal(await p.getByRole('link',{name:'继续当前练习'}).count(),2); await p.getByRole('link',{name:'返回实验总览'}).click(); await p.locator('.path-card').first().waitFor(); console.log(hash+' ok'); await p.close();
}
const p=await b.newPage();p.on('pageerror',x=>e.push(x.message));const s=freshState();s.current.scoringVersion='practice-100-v1';s.current.exploration={step:4,papers:[]};s.current.paperNotes={Pei2019:'旧笔记应保留'};await p.addInitScript(({key,state})=>localStorage.setItem(key,JSON.stringify(state)),{key:STORAGE_KEY,state:s});await p.goto(base + '/#/stage/1',{waitUntil:'networkidle'});await p.getByRole('heading',{name:'历史练习记录'}).waitFor();await p.getByRole('button',{name:'保留旧档，开始实验笔记本'}).click();const state=await p.evaluate(key=>JSON.parse(localStorage.getItem(key)),STORAGE_KEY);assert.ok(state.records.some(r=>r.paperNotes.Pei2019==='旧笔记应保留'));console.log('legacy upgrade snapshot ok');assert.deepEqual(e,[]);await b.close();
