import {PAPER_NOTE_REFERENCE} from './reference-answers.js';
import {currentCourseBridge} from './current-course-bridge.js';
import {escapeHTML as e} from './ui.js';
import {caseComparison} from './views/inquiry.js';
import {mountPaperPDF} from './paper-pdf-reader.js';
import {BENCH_ENGINE as E} from './bench/engine.js';

const tabPaths={
 report:'<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7m-7 4h7"/>',
 compare:'<rect x="3" y="4" width="7" height="16" rx="1.5"/><rect x="14" y="4" width="7" height="16" rx="1.5"/><path d="M6 8h1m-1 4h1m10-4h1m-1 4h1"/>',
 Pei2019:'<circle cx="6" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 10 6-3M9 14l6 3"/>',
 Zhang2015:'<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="m8.5 7.5 12 12m-12-3 12-12M12 12l-2 2"/>',
 Niu2024:'<rect x="4" y="7" width="16" height="10" rx="5" transform="rotate(-35 12 12)"/><path d="m7 17-3 4m13-14 3-3M9 11l1 1m4-1 1 1m-4 2 1 1"/>',
};
function tabIcon(id){return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${tabPaths[id]}</svg>`;}

// The container projects the current run; opening a page never completes a task.
export function mountPaperNotebook({dialog,launcher,content,getRun,onNote,onRead,renderReport,onReportRender,renderPaperWork}){
 const papers=content.routes.map(route=>({route,...content.learning.paper_digests.papers[route.source_id],id:route.source_id,source:content.sources.find(s=>s.source_id===route.source_id)}));
 let selected='report',runId=null,comparison='all';
 const pending=new Map(),readers=new Map();
 function cancelLoads(){for(const cancel of [...pending.values()])cancel();pending.clear();}
 function comparisonHTML(){return caseComparison({...getRun(),stage:0},content,comparison==='analysis'?'analysis':null,{standalone:true,notebook:true});}
 function paperEvidence(routeId){
  const card=content.case_page.route_cards.find(row=>row.id===routeId);
  const result={R1:'补料批次终点 3830 mg/L，摩尔转化率 94.3%，供体再生循环数 RCmax 33。',R2:'20 mM 芦丁在 60 min 转化 91%，240 min 达 99%（19.87 mM，约 9.23 g/L）。',R3:'菌株产量依次为 0.37、0.42、1.64、3.58 g/L；发酵罐 B 报告 35.6 g/L。'};
  const controls={R1:'比较不同酶组合：GmSUS 组转化率 98.4%，对应对照组 64.8%。',R2:'结合 Fig. 4 的不同时点色谱图与 Fig. 5 的三次重复结果阅读。',R3:'比较逐级改造菌株、产物浓度和生物量；相关结果包含三次生物学重复。'};
  return `<section class="notebook-digest-card"><h4>研究结果</h4><dl><dt>反应方向</dt><dd>${e(card.direction)}</dd><dt>催化体系</dt><dd>${e(card.system)}</dd><dt>原文报告结果</dt><dd>${e(result[routeId])}</dd><dt>对照</dt><dd>${e(controls[routeId])}</dd></dl></section>`;
 }
 function literatureReference(routeId){
  const rt=E.routes[routeId];
  const note=routeId==='R1'?'标准反应与补料反应分别阅读，并核对各自的条件和结果。':routeId==='R2'?'方法与图注中的 DMSO 为 5%，正文另有 0.5% 的表述；阅读时请对照原文核实。':'分别比较摇瓶与发酵罐条件，以及外加槲皮素的转化过程。';
  const methods={
   R1:[['HPLC 定量','C18 柱（250 × 4.6 mm，5 μm）；甲醇/蒸馏水 55:45；运行 15 min，流速 0.8 mL/min，检测波长 368 nm。比较标准品与样品的保留时间，并依据标准曲线定量。'],['LC/MS 鉴定','LTQ Orbitrap XL，负离子模式；喷雾电压 3.5 kV、温度 300 °C。用于辅助确认槲皮素和异槲皮苷的身份。']],
   R2:[['TLC 初步鉴别','硅胶 G 板，分别点标准品和样品；乙酸乙酯/甲醇/水 30:5:4 展开，喷 10% 硫酸乙醇溶液，再于 110 °C 加热 5 min 显色。'],['HPLC 定量','XTerra C18 柱（250 × 4.6 mm，5 μm），柱温 30 °C，标准品和样品各进样 10 μL；0.1% TFA 水相与乙腈为流动相，流速 0.5 mL/min，350 nm 检测。乙腈 0–20 min 由 20% 升至 40%，20–30 min 保持 40%；文献进行了三次重复分析。']],
   R3:[['HPLC 定量','Agilent 1260，Zorbax SB-C18（5 μm）；乙腈与含 0.5% 硼酸的水为流动相，流速 1 mL/min，柱温 30 °C，254 nm 检测。原文柱长出现 240 和 250 mm 两种表述，阅读时请对照原文。'],['LC-MS 鉴定','AB Sciex Q-TOF 5600+，HSS T3 C18 柱（2.1 × 100 mm，1.8 μm），负离子模式。Fig. 2 中槲皮素和异槲皮苷的 [M−H]⁻ 分别为 m/z 301.02 和 463.07，与标准品比较确认。'],['菌体生长','OD600 用于观察菌体生长；结合产物分析一起评价菌株表现。']]
  };
  return `<section class="notebook-digest-card"><h4>文献方法与条件</h4><p><strong>${e(rt.paper)}</strong> · ${e(rt.source)} · <a href="https://doi.org/${e(rt.doi)}" target="_blank" rel="noreferrer">DOI</a></p><p>${e(rt.principle)}</p><p>参考反应：${e(rt.volume)}；${rt.temp} °C；${rt.duration} ${rt.unit}。</p><p>${e(note)}</p>${methods[routeId].map(([title,body])=>`<h5>${e(title)}</h5><p>${e(body)}</p>`).join('')}<a href="./data.html?source=${{R1:'Pei2019',R2:'Zhang2015',R3:'Niu2024'}[routeId]}" target="_blank" rel="noopener noreferrer">查看文献方法与来源 ↗</a></section>`;
 }
 const highlights={
  R1:['UGT 催化葡萄糖基转移，GmSUS 利用蔗糖和 UDP 再生活化供体。','结合标准反应和补料反应，比较供体再生与酶量对结果的影响。'],
  R2:['α-L-鼠李糖苷酶选择性去除芦丁末端的鼠李糖基。','结合不同时点的 HPLC 图和终点数据，观察转化过程。'],
  R3:['工程菌将外加槲皮素转化为异槲皮苷，胞内供体供给参与反应。','结合菌株逐级对照、产量与生物量，理解代谢改造的效果。']
 };
 function build(){
  cancelLoads();for(const reader of readers.values())reader.destroy();readers.clear();
  const tabs=[{id:'report',label:'实验报告'},{id:'compare',label:'三篇论文对比'},...papers.map(p=>({id:p.id,label:p.label}))];
  dialog.innerHTML=`<button type="button" class="close-button notebook-close" data-notebook-close aria-label="关闭实验笔记本" autofocus>×</button>
   ${currentCourseBridge({compact:true})}
   <div class="notebook-layout"><div class="notebook-tabs" role="tablist" aria-label="实验笔记本页面" aria-orientation="vertical">${tabs.map(t=>`<button type="button" role="tab" aria-label="${e(t.label)}" title="${e(t.label)}" id="notebook-tab-${t.id}" aria-controls="notebook-page-${t.id}" data-notebook-tab="${t.id}" aria-selected="false" tabindex="-1">${tabIcon(t.id)}</button>`).join('')}</div>
   <div class="notebook-pages"><section class="notebook-report-host" role="tabpanel" id="notebook-page-report" aria-labelledby="notebook-tab-report" tabindex="0" hidden></section><section role="tabpanel" id="notebook-page-compare" aria-labelledby="notebook-tab-compare" tabindex="0" hidden></section>
   ${papers.map(p=>`<section class="notebook-paper" role="tabpanel" id="notebook-page-${p.id}" aria-labelledby="notebook-tab-${p.id}" hidden>
    <div class="notebook-reader"><div class="notebook-pdf"><p class="notebook-pdf-status" role="status" hidden></p><div class="notebook-pdf-recovery" hidden><button type="button" class="text-button" data-notebook-retry="${p.id}">重新加载 PDF</button><a href="./api/paper/${p.id}" target="_blank" rel="noopener noreferrer">新标签页打开 ↗</a></div><div class="notebook-pdf-content" role="document" aria-label="${e(p.label)} 论文 PDF" tabindex="0"></div></div></div>
    <div class="notebook-writing"><div class="notebook-reading-guide"><details class="notebook-digest-toggle"><summary>论文简介与解读</summary><div class="notebook-digest-card"><h3>${e(p.route.name)} · ${e(p.label)}</h3><p class="notebook-article-title">${e(p.source?.source_path.split('/').at(-1).replace(/\.pdf$/i,'')||'')}</p><p>${e(p.one_line)}</p></div><div class="notebook-paper-digest notebook-digest-card" data-paper-digest="${p.id}"><h4>阅读重点</h4><p>${e(p.reading_guide)}</p><ul>${highlights[p.route.id].map(point=>`<li>${e(point)}</li>`).join('')}</ul><a href="./data.html?source=${p.id}" target="_blank" rel="noopener noreferrer">查看文献数据 ↗</a></div>${paperEvidence(p.route.id)}${literatureReference(p.route.id)}</details></div>
    <div data-paper-work="${p.id}"></div><details class="notebook-personal-notes"><summary>我的阅读笔记</summary><label class="notebook-note"><span>我的阅读笔记</span><textarea data-paper-note="${p.id}" rows="8" maxlength="8000" placeholder="记下研究思路、关键证据，以及想进一步核对的问题…">${e(getRun().paperNotes?.[p.id]??PAPER_NOTE_REFERENCE)}</textarea></label><p class="notebook-save error" data-note-status="${p.id}" role="status" hidden></p></details></div>
   </section>`).join('')}</div></div>`;
  runId=getRun().id;
 }
 async function loadPDF(id){
  const panel=dialog.querySelector(`#notebook-page-${id}`),body=panel?.querySelector('.notebook-pdf-content');
  if(!body||pending.has(id))return;
  if(readers.has(id)){readers.get(id).refresh();return;}
  const status=panel.querySelector('.notebook-pdf-status'),recovery=panel.querySelector('.notebook-pdf-recovery');
  const controller=new AbortController();let timer,reader;
  const done=()=>{clearTimeout(timer);pending.delete(id);};
  const cancel=()=>{controller.abort();done();reader?.destroy();readers.delete(id);};
  const failed=()=>{cancel();status.hidden=false;status.textContent='论文 PDF 暂不可用，请重试或在新标签页打开。';recovery.hidden=false;};
  pending.set(id,cancel);status.hidden=false;recovery.hidden=true;status.textContent='正在加载论文 PDF…';
  timer=setTimeout(()=>{status.hidden=false;status.textContent='加载较慢，可在新标签页打开，或重新加载。';recovery.hidden=false;},8000);
  try{
   const response=await fetch(`./api/paper/${id}`,{method:'HEAD',signal:controller.signal});
   if(!response.ok||!response.headers.get('Content-Type')?.includes('application/pdf'))throw Error('PDF unavailable');
   if(controller.signal.aborted)return;
   reader=mountPaperPDF(body,{sourceId:id,onError:failed});readers.set(id,reader);
   await reader.ready;if(controller.signal.aborted)return;
   done();status.hidden=true;recovery.hidden=true;
  }catch(error){if(!controller.signal.aborted&&error.name!=='AbortError')failed();}
 }
 function refresh(){
  if(!dialog.open)return;
  if(runId!==getRun().id){build();select('report');return;}
  if(selected!=='report'){
   const p=papers.find(p=>p.id===selected),host=p&&dialog.querySelector(`[data-paper-work="${p.id}"]`);
   if(host&&renderPaperWork){const opened=new Set([...host.querySelectorAll('details[id]')].filter(x=>x.open).map(x=>x.id)),had=host.querySelector('details[id]');host.innerHTML=renderPaperWork(p.route.id);if(had)for(const detail of host.querySelectorAll('details[id]'))detail.open=opened.has(detail.id);}
   return;
  }
  const host=dialog.querySelector('#notebook-page-report'),scroll=host.scrollTop;
  const paneScroll=[...host.querySelectorAll('[data-nb-scroll]')].map(el=>[el.dataset.nbScroll,el.scrollTop]);
  const sections=[...host.querySelectorAll('details[id]')],opened=new Set(sections.filter(el=>el.open).map(el=>el.id));
  const search=host.querySelector('[data-nb-search]')?.value||'';
  const deviation=host.querySelector('#nb-deviation')?.value||'';
  const fingerprint=getRun().notebook.finalSubmission?.fingerprint||'';
  const manualDraft=host.dataset.reportFingerprint===fingerprint?[...host.querySelectorAll('#nb-manual [name]')].map(el=>[el.name,el.value]):[];
  host.innerHTML=renderReport();
  host.dataset.reportFingerprint=fingerprint;
  for(const [name,value] of manualDraft){const el=host.querySelector('#nb-manual')?.elements.namedItem(name);if(el)el.value=value;}
  if(sections.length)for(const el of host.querySelectorAll('details[id]'))el.open=opened.has(el.id);
  const searchInput=host.querySelector('[data-nb-search]');if(searchInput){searchInput.value=search;for(const el of host.querySelectorAll('details.nb-section'))el.hidden=!el.textContent.toLowerCase().includes(search.toLowerCase());}
  const reason=host.querySelector('#nb-deviation');if(reason)reason.value=deviation;
  onReportRender?.(host);
  for(const [pane,top] of paneScroll){const el=host.querySelector(`[data-nb-scroll="${pane}"]`);if(el)el.scrollTop=top;}
  host.scrollTop=scroll;
 }
 function select(id,focus=false){
  if(!['report','compare',...papers.map(p=>p.id)].includes(id))id='report';
  selected=id;
  for(const tab of dialog.querySelectorAll('[data-notebook-tab]')){
   const active=tab.dataset.notebookTab===id;tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;
   dialog.querySelector(`#${tab.getAttribute('aria-controls')}`).hidden=!active;
   if(active&&focus)tab.focus();
  }
  if(id==='report')refresh();
  else if(id==='compare')dialog.querySelector('#notebook-page-compare').innerHTML=comparisonHTML();
  else{refresh();onRead(id);loadPDF(id);}
 }
 function open(id){
  if(runId!==getRun().id||!dialog.children.length){selected='report';comparison='all';build();}
  if(!dialog.open)dialog.showModal();
  select(id||'report');launcher.setAttribute('aria-expanded','true');
 }
 dialog.addEventListener('close',()=>{launcher.setAttribute('aria-expanded','false');cancelLoads();});
 dialog.addEventListener('click',event=>{
  const button=event.target.closest('button');if(!button)return;
  if(button.hasAttribute('data-notebook-close'))dialog.close();
  else if(button.dataset.notebookTab)select(button.dataset.notebookTab);
  else if(button.dataset.notebook)select(button.dataset.notebook);
  else if(button.dataset.notebookRetry){const id=button.dataset.notebookRetry;pending.get(id)?.();readers.get(id)?.destroy();readers.delete(id);loadPDF(id);}
  else if(button.dataset.compareRoute){comparison=button.dataset.compareRoute;select('compare');}
  else return; // Report controls are handled by the app's delegated listeners.
  event.stopPropagation();
 });
 dialog.addEventListener('keydown',event=>{
  const tab=event.target.closest('[role="tab"]');if(!tab)return;
  const tabs=[...dialog.querySelectorAll('[role="tab"]')],index=tabs.indexOf(tab);
  const target={ArrowDown:(index+1)%tabs.length,ArrowUp:(index+tabs.length-1)%tabs.length,Home:0,End:tabs.length-1}[event.key];
  if(target!==undefined){event.preventDefault();select(tabs[target].dataset.notebookTab,true);}
 });
 dialog.addEventListener('input',event=>{
  const id=event.target.dataset.paperNote;if(!papers.some(p=>p.id===id))return;
  const saved=onNote(id,event.target.value),status=dialog.querySelector(`[data-note-status="${id}"]`);
  status.hidden=saved;status.textContent=saved?'':'笔记暂未保存，请导出实验记录备份';
 });
 launcher.addEventListener('click',()=>open('report'));
 return {open,refresh,close:()=>dialog.close()};
}
