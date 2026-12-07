import {legacyRouteCode} from '../route-display.js';
import {TASK_REFERENCES,REFERENCE_LABEL} from '../reference-answers.js';
import {taskScoreView} from './scoring.js';
import {escapeHTML as e, icon} from '../ui.js';
import {inquiryTool} from './inquiry-tools.js';
import {questProgress,taskPassed,canOpenTask,nextTaskId} from '../quest-state.js';
import {introProgress,STAGES} from '../lab-state.js';
import {stageModeBadge} from './workbench.js';
import {sidebarToggle} from '../components.js';
import {isAdminPass} from '../learning-state.js';

const concepts={R1:['加一个糖','体外双酶协作'],R2:['去掉末端鼠李糖','保留目标葡萄糖基'],R3:['让细胞完成转化','外加底物 · 胞内供体']};
export function routeDiagram(id){
 const labels={R1:['槲皮素','异槲皮苷'],R2:['芦丁','异槲皮苷'],R3:['外加槲皮素','异槲皮苷']}[id];
 const scaffold=(x,sugars)=>`<g transform="translate(${x} 55)"><circle r="23" class="scaffold"/><text y="5" text-anchor="middle" class="scaffold-label">Q</text>${sugars?`<path d="M23 0h12" class="bond"/><circle cx="43" cy="0" r="10" class="sugar"/><text x="43" y="4" class="unit-label" text-anchor="middle">G</text>${sugars===2?'<path d="m48-9 10-12" class="bond"/><circle cx="64" cy="-26" r="9" class="terminal"/><text x="64" y="-23" class="unit-label" text-anchor="middle">R</text>':''}`:''}</g>`;
 return `<svg class="route-diagram ${id}" viewBox="0 0 320 130" role="img" aria-label="${labels.join('转化为')}；字母块图为机制类别示意，非原子结构"><path class="route-arrow" d="M117 55h69m-8-6 8 6-8 6"/>${scaffold(42,id==='R2'?2:0)}${id==='R1'?'<circle cx="150" cy="27" r="10" class="sugar"/><text x="150" y="31" text-anchor="middle" class="unit-label">G</text><path d="m150 38v10" class="bond"/>':''}${id==='R2'?'<circle cx="150" cy="27" r="9" class="terminal"/><text x="150" y="31" text-anchor="middle" class="unit-label">R</text><path d="m150 46v-9" class="bond"/>':''}${id==='R3'?'<ellipse cx="151" cy="27" rx="24" ry="13" class="cell"/><text x="151" y="30" text-anchor="middle" class="unit-label">细胞</text>':''}${scaffold(229,1)}<text x="50" y="102" text-anchor="middle">${labels[0]}</text><text x="251" y="102" text-anchor="middle">${labels[1]}</text><text x="160" y="125" text-anchor="middle" class="diagram-note">Q 苷元 · G 葡萄糖 · R 鼠李糖</text></svg>`;
}
export function caseCards(run,c,{compact=false,notebook=false}={}){
 return `<div class="case-cards ${compact?'compact':''}">${c.routes.map(r=>`<button class="case-card ${r.id} ${run.route===r.id&&run.exploration?.routeChosen?'selected':''}" ${notebook?`data-notebook="${r.source_id}"`:`data-case="${r.id}"`} aria-label="探索${r.name}，${c.sources.find(s=>s.source_id===r.source_id).label}"><div class="case-card-top"><span class="route-code">${legacyRouteCode(r.id)}</span><span>${e(c.sources.find(s=>s.source_id===r.source_id).label)}</span></div>${routeDiagram(r.id)}<h3>${e(r.name)}</h3><p>${concepts[r.id][0]}</p><span class="case-open">探索这项研究 ${icon('arrow')}</span></button>`).join('')}</div>`;
}
export function moleculeStage(){
 return `<div class="molecule-stage"><div id="molecule-viewer" aria-label="异槲皮苷分子查看器"><p class="molecule-loading">正在准备分子结构…</p></div><div class="molecule-toolbar"><button class="text-button" data-molecule="highlight" aria-pressed="false">聚焦糖基</button><button class="text-button" data-molecule="reset">复位</button></div></div>`;
}
function actQuestion(c,act,block,progress,retry){
 const q=block.question;if(!q)return '';
 const override=isAdminPass(progress[`act${act}`]),done=override||progress[`act${act}`]===q.answer;
 return `<div class="act-question" data-act-question="${act}"><p class="act-question-prompt">${e(q.prompt)}</p><div class="act-choices">${q.choices.map((choice,i)=>`<button class="intro-choice ${done&&!override&&choice.id===q.answer?'correct':''}" data-act="${act}" data-choice="${choice.id}" ${done?'disabled':''}><span class="answer-letter">${String.fromCharCode(65+i)}</span><span>${e(choice.text)}</span></button>`).join('')}</div>${done?`<p class="intro-feedback success" role="status">${override?'通行词已放行。':e(q.feedback)}</p>`:retry?`<p class="intro-feedback retry" role="status">${e(q.retry)}</p>`:''}</div>`;
}
/* 导入三幕单幕两区呈现——左侧当前幕叙事，右侧该幕问题/门禁；答对停在本幕显示反馈，由「进入下一幕」显式推进。 */
function introNarrative(c,block,act,extra=''){
  return `<section class="intro-act" data-act="${act}"><h2>${e(block.title)}</h2><div class="act-prose">${block.points.map(p=>`<p>${e(p.text)}</p>`).join('')}</div>${extra}</section>`;
}
export function synthesisFigures(block,c){
  return `<div class="synthesis-figures">${(block.figures||[]).map((figure,i)=>{
    const source=c.sources.find(s=>s.source_id===figure.source_id),asset=`./assets/literature/${figure.asset}`;
    return `<section class="synthesis-challenge" aria-labelledby="challenge-${e(figure.id)}"><h3 id="challenge-${e(figure.id)}"><span aria-hidden="true">${String(i+1).padStart(2,'0')}</span>${e(figure.title)}</h3><p>${e(figure.text)}</p><figure><a class="literature-image" href="${e(asset)}" target="_blank" rel="noopener noreferrer" aria-label="查看大图：${e(figure.title)}"><img src="${e(asset)}" width="${figure.width}" height="${figure.height}" alt="${e(figure.alt)}" decoding="async"><span>查看大图 ↗</span></a><figcaption><p>${e(figure.caption)}</p><a href="./api/paper/${e(figure.source_id)}#page=${figure.pdf_page}" target="_blank" rel="noopener noreferrer">${e(source.label)} · ${e(figure.locator)} ↗</a></figcaption></figure></section>`;
  }).join('')}</div><p class="synthesis-summary">${e(block.summary)}</p><details class="literature-rights"><summary>配图来源与使用说明</summary><p>配图裁自三篇论文原图，保留原有标注；Pei 图 1b 与 Niu 图 4A 仅展示对应分面。图片权利归原作者及出版方，不适用本项目原创内容许可。页面展示依所有者授权，出版方许可状态见来源登记。</p></details>`;
}
function introRail(run,c,act,block,progress,retry){
 if(run.scoringVersion==='notebook-100-v1'){
  const guides={
   1:{eyebrow:'引导 01 / 03',title:'认识实验的主角',text:'先认识目标分子异槲皮苷，观察它的结构与组成。接下来，我们会看看制备它的难点。',next:'了解合成难点'},
   2:{eyebrow:'引导 02 / 03',title:'提出我们的问题',text:'合成需要控制糖基连接的位置与方式。如何借助酶和生物制造，探索异槲皮苷的制备？',next:'看看实验计划'},
   3:{eyebrow:'引导 03 / 03',title:'准备开始实验',text:'我们将从三篇研究出发，选择路线、设计方案，演练操作，再分析文献并完成实验报告。'}
  },g=guides[act];
  return `<aside class="task-rail intro-rail"><span class="intro-guide-step">${g.eyebrow}</span><h3>${g.title}</h3><p>${g.text}</p>${act===3?`<ol class="intro-plan-steps"><li>阅读三篇研究</li><li>制定实验方案</li><li>演练操作与取样</li><li>分析证据，完成报告</li></ol><p class="intro-unlock-status" role="status" data-intro-status>向下看看你的实验笔记本和 AI 导师。</p><button class="button primary intro-advance" data-action="intro-enter" disabled>进入虚拟实验平台 ${icon('arrow')}</button>`:`<button class="button primary intro-advance" data-action="intro-next">${g.next} ${icon('arrow')}</button>`}</aside>`;
 }
  if(act===3){
    return `<aside class="task-rail intro-rail"><div class="experiment-overview"><h3>从研究出发，完成一次虚拟实验</h3><p>这次实验以三篇异槲皮苷制备研究为线索。你将比较研究思路，设计实验方案，演练操作与取样，再结合文献证据分析并记录结论。</p><ol class="experiment-flow">${STAGES.map(title=>`<li>${e(title)}</li>`).join('')}</ol><div class="scene-bottom"><button class="button primary" data-action="begin-quest">开始主线探究 ${icon('arrow')}</button></div></div></aside>`;
  }
  const advance=progress.step>act?`<button class="button primary intro-advance" data-action="intro-advance">进入第${act===1?'二':'三'}幕 ${icon('arrow')}</button>`:'';
  return `<aside class="task-rail intro-rail">${actQuestion(c,act,block,progress,Boolean(retry[act]))}${advance}</aside>`;
}
function introExperimentPlan(c){
 const cards=c.routes.map(r=>{
  const source=c.sources.find(s=>s.source_id===r.source_id);
  return `<article class="intro-paper-card ${e(r.id)}"><div class="intro-paper-label"><span>${e(r.id)}</span><strong>${e(source?.label||r.source_id)}</strong></div>${routeDiagram(r.id)}<h3>${e(r.name)}</h3><p>${e(concepts[r.id][0])}</p></article>`;
 }).join('');
 return `<section class="intro-act intro-plan" data-act="3"><span class="intro-kicker">实验计划</span><h2>从三篇研究出发，完成三次虚拟实验</h2><p class="intro-plan-lead">先比较三种制备思路，任选一篇开始；逐篇完成操作和分析后，再汇总实验结果。</p><div class="intro-paper-cards" aria-label="三篇实验参考文献">${cards}</div><div class="intro-feature-stack"><div class="intro-assembly" data-intro-assembly><div class="intro-assembly-copy"><span class="intro-assembly-label">你的实验记录</span><h3>一份报告，贯穿整个实验</h3><p>从预习到分析和结论，所有内容都将留在同一本笔记本里。</p><span class="intro-dock-hint">已放入右下角的实验笔记本 ↘</span></div><div class="intro-assembly-art"><img class="intro-report-sheet" src="./assets/intro/blank-report-first-page.png" alt="空白实验报告第一页" draggable="false"><div class="intro-notebook-book" aria-hidden="true"><span class="intro-book-spine"></span><span class="intro-book-label">实验<br>笔记本</span><span class="intro-book-mark">＋</span></div></div></div><div class="intro-assistant-card"><div class="intro-assistant-copy"><span class="intro-assembly-label">你的实验搭档</span><h3>AI 实验导师，陪你一起探索</h3><p>遇到问题时，可以请导师帮助你梳理思路、查阅文献和核对方案。</p><span class="intro-dock-hint">在右下角随时找到导师 ↘</span></div><div class="intro-assistant-art" aria-hidden="true">${icon('ai')}<span>AI</span></div></div></div></section>`;
}
export function explorationScene(run,c,retry={},showAct=null){
  const progress=introProgress(run),intro=c.intro;
  const act=Math.min(Math.max(Number(showAct)||progress.step,1),progress.step,3);
  const block=act===1?intro.case:act===2?intro.chemical_limit:null;
  const narrative=act===3
    ?run.scoringVersion==='notebook-100-v1'?introExperimentPlan(c):`<section class="intro-act" data-act="3"><h2>三篇制备研究</h2>${caseCards(run,c,{notebook:true})}</section>`
    :introNarrative(c,block,act,act===1?moleculeStage():synthesisFigures(block,c));
  return `<section class="exploration-scene stepped"><div class="task-view intro-view">${narrative}${introRail(run,c,act,block,progress,retry)}</div></section>`;
}
const shortTitles={'01':'明确实验任务','02':'认识底物和产物','03':'比较三条路线','04':'选择路线并说明理由','05':'选择底物','06':'选择催化剂','07':'选择供体方案','08':'确认体系是否合理'};
const taskSummaries={
 '01':'明确实验目标与结果记录',
 '02':'辨认三种分子的糖基差别',
 '03':'对照底物、催化剂与糖基变化',
 '04':'确定研究路线，记录选择依据',
 '05':'确定本路线的起始原料',
 '06':'选择催化体系，说明各自作用',
 '07':'区分外加、再生与胞内供给',
 '08':'核对组分搭配与反应方向',
 '09':'提出可以用证据回答的小问题',
 '10':'记录反应体积与底物浓度',
 '11':'参考文献设置温度、pH与时长',
 '12':'安排对照组与取样时点',
 '13':'复核组分、条件与对照安排',
 '14':'梳理组分作用，演练体系配制',
 '15':'明确计时起点与取样安排',
 '16':'核对样品分组与后续处理',
 '17':'对应样品编号、条件与文献来源',
 '18':'结合鉴定证据辨认底物与产物',
 '19':'区分浓度、收率与纯度的含义',
 '20':'结合证据解释时间与产物变化',
 '21':'整理三条路线的条件与产物证据',
 '22':'解释反应差异，写明证据局限',
 '23':'只改变一个条件，保留必要对照',
 '24':'保存记录，导出三路线比较结论',
};
export function questPanel(run,c,activeId){
 if(run.scoringVersion==='notebook-100-v1')return `<div class="quest-heading"><h2>实验笔记本</h2>${sidebarToggle('quests','实验笔记本','steps')}</div><div class="sidebar-content" id="quest-panel-content"><p>预习、演练、文献分析与终稿，共用这一份记录。</p><a class="button secondary" href="#/notebook">打开实验笔记本</a></div>`;
 const progress=questProgress(run,c),introComplete=introProgress(run).complete;
 return `<div class="quest-heading"><h2>主线任务</h2><span class="sidebar-count">${progress.completed}<small> / ${progress.total}</small></span>${sidebarToggle('quests','主线任务','steps')}</div><div class="sidebar-content" id="quest-panel-content"><progress class="quest-progress" aria-label="本阶段自查进度" max="${progress.total||1}" value="${progress.completed}"></progress><div class="quest-list">${progress.tasks.map(t=>{
  const passed=taskPassed(run,t),active=t.id===(activeId||progress.currentId);
  return `<button class="quest-row ${active?'current':''} ${passed?'done':''}" data-task="${t.id}" ${introComplete&&canOpenTask(run,c,t.id)?'':'disabled'} ${active?'aria-current="step"':''}><span class="quest-number">${passed?'✓':t.id}${passed?'<span class="sr-only"> 已完成</span>':''}</span><span class="quest-copy"><strong>${e(shortTitles[t.id]||t.title)}</strong><small>${e((run.stage>=1&&run.stage<=3?({'05':'在试剂瓶取用区核对底物与浓度','06':'先配基础组分，再加入催化体系','07':'区分供体再生、去糖与胞内供糖','08':'核对容器、试剂清单与已加入量','09':'结合本路线操作提出可检验问题','10':'核对终浓度、酶活与实际移取量','11':'在反应设备保存温度和计划时长','12':'记录对照、取样时点与条件依据','13':'检查容器、投料清单与设备设置','14':'完成取液、排液与体系装配演练','15':'启动设备，按路线推进培养或反应','16':'取样、终止及前处理后交接检测'}[t.id]):null)||taskSummaries[t.id]||t.goal_requirement)}</small></span>${active?icon('arrow'):''}</button>`;
}).join('')}</div></div>`;
}
export const IDENTITY_MODELS=['isoquercitrin','rutin','quercetin','emiq-example','spiraeoside'];
export function identityDetail(c,index){
 const facts=[
  ['1个β-D-葡萄糖基','通过氧连接在槲皮素3位','目标产物保留完整葡萄糖基；应同时辨认糖种、3-O位点与β构型。'],
  ['葡萄糖＋鼠李糖，共2个糖基','3-O芸香糖基；鼠李糖以α-(1→6)连接葡萄糖','与异槲皮苷相比多一个末端鼠李糖基。R2选择性切掉鼠李糖，保留3-O葡萄糖基。'],
  ['0个糖基','苷元，不存在糖苷连接','观察与其余分子共有的黄酮骨架。R1与R3在槲皮素基础上引入3-O葡萄糖基。'],
  ['图示为2个葡萄糖基的代表组分Q3M','保留3-O-β-D葡萄糖基，再以α-(1→4)连接一个葡萄糖基','EMIQ含不同糖链长度的组分。当前3D只展示其中的单葡萄糖延伸代表Q3M，不代表整份产品、唯一分子或组分含量。'],
  ['1个β-D-葡萄糖基','连接在4′-O，位于苷元的B环','与异槲皮苷分子式相同，但葡萄糖基位置不同。不要只按糖数、分子式或分子量判断为目标产物。'],
 ][index];
 const x=c.learning.identities[index];
 return `<h3>${e(x.name)}${index===4?' · Spiraeoside':''}${index===3?' · 代表组分':''}</h3><p>${e(x.detail)}</p><dl class="identity-facts"><div><dt>糖基</dt><dd>${facts[0]}</dd></div><div><dt>连接</dt><dd>${facts[1]}</dd></div></dl><p>${facts[2]}</p>`;
}
function identityComparison(c){
 return `<div class="identity-comparison" role="group" aria-label="选择分子结构">${c.learning.identities.map((x,i)=>`<button type="button" class="identity-tile ${i===0?'active':''}" data-identity="${i}" aria-controls="identity-detail molecule-viewer" aria-pressed="${i===0}">${e(x.name)}</button>`).join('')}</div><div class="identity-model molecule-stage"><div class="identity-overlay"><div id="identity-detail" class="identity-detail" aria-live="polite">${identityDetail(c,0)}<div data-structure-source></div></div><div class="molecule-toolbar"><button class="text-button" data-molecule="highlight" aria-pressed="false">聚焦糖基</button><button class="text-button" data-molecule="reset">复位</button></div></div><div id="molecule-viewer" aria-label="分子结构查看器"><p class="molecule-loading">正在准备分子结构…</p></div></div>`;
}
function routeDecision(run,c){
 return `<section class="route-decision"><p>选择一条规划路线；点击论文卡片可回看原文与笔记。</p><fieldset class="route-choice-field"><legend class="sr-only">规划路线</legend><div class="route-choice-buttons">${c.routes.map(r=>`<button type="button" class="button secondary" data-route-choice data-choose-route="${r.id}" aria-pressed="${run.route===r.id}">${legacyRouteCode(r.id)} · ${e(r.name)}${run.route===r.id?' ✓':''}</button>`).join('')}</div></fieldset>${caseCards(run,c,{compact:true,notebook:true})}</section>`;
}

function taskVisual(run,c,task){
 if(['09','17','20'].includes(task.id))return inquiryTool(task.id,run.learning.entries[task.id]||{});
 if(task.id==='01')return `<div class="task-molecule">${moleculeStage()}<div class="structure-notes"><span>苷元 <strong>槲皮素</strong></span><span>糖种 <strong>葡萄糖</strong></span><span>连接 <strong>3-O · β-D</strong></span></div></div>`;
 if(task.id==='02')return identityComparison(c);
 if(task.id==='03')return `${caseCards(run,c,{compact:true,notebook:true})}<div class="route-reading-entry"><button type="button" class="button secondary" data-notebook="compare">打开笔记本 · 三路线对照 ${icon('arrow')}</button><p>点击路线卡，阅读对应论文、解读与笔记。</p></div>`;
 if(task.id==='04')return routeDecision(run,c);
 if(task.id==='08')return `<div class="evidence-ladder">${[['01','底物','与路线起始原料一致'],['02','催化剂','与加糖/去糖/全细胞对应'],['03','供体','按路线选择外加、再生或胞内供给'],['04','方向','能说清加糖或去糖过程']].map(([n,title,note])=>`<div><span>${n}</span><strong>${title}</strong><p>${note}</p></div>`).join('')}</div>`;
 const route=c.routes.find(r=>r.id===run.route),study=c.case_studies?.find(x=>x.route_id===run.route)?.stages.find(x=>x.stage===run.stage);
 return `<div class="task-route-context">${routeDiagram(run.route)}<div><strong>${e(route.name)} · ${e(study?.title||task.title)}</strong><p>${e(study?.solution||route.system)}</p>${[1,5].includes(run.stage)?'':`<button class="text-button" data-action="compare">对照三篇论文 ${icon('arrow')}</button>`}</div></div>`;
}
/* AI 反馈可见，但不参与任务进度判定。 */
function evalPanel(evalInfo,task){
 if(!evalInfo||!evalInfo.state)return '';
 if(evalInfo.mode==='admin_override')return '<div class="eval-panel passed"><p><strong>通行词已放行 ✓</strong></p></div>';
 const badge='<span class="eval-badge">机器反馈</span>';
 if(evalInfo.state==='evaluating')return `<div class="eval-panel evaluating" role="status"><p>AI 正在整理可选反馈；你可以继续。</p>${badge}</div>`;
 if(evalInfo.state==='passed')return `<div class="eval-panel passed"><p><strong>AI 反馈：已整理参考要点 ✓</strong></p>${(evalInfo.rubricHits||[]).length?`<div class="eval-block"><span class="eval-label">命中要点</span><ul>${evalInfo.rubricHits.map(h=>`<li>${e(h.span||h.id)}</li>`).join('')}</ul></div>`:''}${badge}</div>`;
 if(evalInfo.state==='failed')return `<div class="eval-panel failed"><p><strong>AI 反馈提示可补充以下内容</strong></p>${(evalInfo.missing||[]).length?`<div class="eval-block"><span class="eval-label">可补充要点</span><ul>${evalInfo.missing.map(m=>`<li>${e(m.point||m.id)}</li>`).join('')}</ul></div>`:''}${(evalInfo.guidance||[]).length?`<div class="eval-block"><span class="eval-label">AI 建议</span><ul>${evalInfo.guidance.map(g=>`<li>${e(g)}</li>`).join('')}</ul></div>`:''}<button type="button" class="button secondary" data-action="ask-tutor-eval" data-task-id="${task.id}">询问 AI 如何理解这些提示</button>${badge}</div>`;
 if(evalInfo.state==='degraded')return `<div class="eval-panel degraded" role="status"><p>AI 反馈${evalInfo.reason==='interrupted'?'已中断':'暂不可用'}；自查记录已保存，你可以继续或修改作答。</p>${badge}</div>`;
 return '';
}
function paperDigestCards(c,task){
 const papers=c.learning.paper_digests?.papers??{};
 const ids=task.source_ids.filter(id=>papers[id]);
 if(!ids.length)return '';
 if(task.id==='01')return `<div class="paper-notebook-entry"><p>在笔记本中对照三篇研究，阅读原文并记录思考。</p><button type="button" class="button secondary" data-notebook="compare">三篇论文 · 当前阶段对照 ${icon('arrow')}</button></div><div class="paper-digests">${ids.map(id=>{const d=papers[id];return `<article class="paper-digest-preview" data-paper-digest="${id}"><h3>${e(d.label)}</h3><p>${e(d.one_line)}</p><button type="button" class="text-button" data-notebook="${id}">阅读 PDF 与记笔记 ${icon('arrow')}</button></article>`;}).join('')}</div>`;
 return `<div class="paper-digests">${ids.map(id=>{const d=papers[id];return `<details class="paper-digest" data-paper-digest="${id}"><summary><strong>${e(d.label)}</strong></summary><div class="paper-digest-body"><p class="paper-one-line">${e(d.one_line)}</p><p class="reading-guide"><strong>阅读指引</strong>　${e(d.reading_guide)}</p><ul class="key-points">${d.key_points.map(k=>`<li>${e(k)}</li>`).join('')}</ul><p class="data-pointer"><a href="./data.html?source=${e(id)}">查看 ${d.data_pointers.length} 条文献数据</a></p><div class="paper-digest-actions"><button type="button" class="button secondary" data-open-paper="${id}" aria-expanded="false">在线阅读论文 PDF</button><a class="text-button" href="./api/paper/${id}" target="_blank" rel="noopener noreferrer">新标签页打开 ↗</a><button type="button" class="text-button" data-paper-ask="${id}">问导师解读此篇</button></div><div class="paper-panel" hidden><p class="paper-status" role="status"></p><iframe title="${e(d.label)} 论文 PDF"></iframe></div><p class="paper-scope">PDF 再分发须核对出版方许可。</p></div></details>`;}).join('')}</div>`;
}
const NARR_KEY='flavoglycolab.narr-page';
function narrState(){try{return JSON.parse(sessionStorage.getItem(NARR_KEY)||'{}')}catch{return{}}}
/* 叙事区分页：纯 DOM hidden 切换，绝不触发 render()，避免打断 3Dmol/焦点/评价请求。 */
export function bindTaskNarrative(root,taskId){
 const wrap=root.querySelector('.task-narrative');if(!wrap)return;
 const pages=[...wrap.querySelectorAll('.narr-page')],pager=wrap.querySelector('.narr-pager');
 if(!pager||pages.length<=1)return;
 const pageKey=taskId==='01'?'01-combined':taskId;
 let index=Math.min(Math.max(Number(narrState()[pageKey])||0,0),pages.length-1);
 const dots=[...pager.querySelectorAll('.pager-dot')],prev=pager.querySelector('.pager-prev'),next=pager.querySelector('.pager-next');
 const show=i=>{
  index=Math.min(Math.max(i,0),pages.length-1);
  pages.forEach((p,k)=>{p.hidden=k!==index;});
  dots.forEach((d,k)=>{if(k===index)d.setAttribute('aria-current','true');else d.removeAttribute('aria-current');});
  if(prev)prev.disabled=index===0;
  if(next)next.disabled=index===pages.length-1;
  const s=narrState();s[pageKey]=index;try{sessionStorage.setItem(NARR_KEY,JSON.stringify(s));}catch{}
  const page=pages[index];
  if(page.querySelector('#molecule-viewer'))window.dispatchEvent(new Event('resize')); // 隐藏页恢复显示时补一次 resize（viewer 自带 ResizeObserver 会接力完成实际重绘）。
  page.querySelector('.narr-page-title')?.focus({preventScroll:true});
 };
 prev?.addEventListener('click',()=>show(index-1));
 next?.addEventListener('click',()=>show(index+1));
 dots.forEach((d,k)=>d.addEventListener('click',()=>show(k)));
 show(index);
}
export function taskView(run,c,id,evalInfo=null){
 const task=c.learning.steps.find(t=>t.id===id);
 const entry=run.learning.entries[id]||{};
 const passed=taskPassed(run,task);
 const next=nextTaskId(run,c,id);
 const d01=['01','02','03','04'].includes(id);
 const override=entry.status==='recorded'&&isAdminPass(entry.note);
 const evaluating=evalInfo?.state==='evaluating';
 const contextPage={title:'探究内容',html:`<div class="narr-prose"><p>${e(task.prompt)}</p>${!d01&&task.guidance?.length?`<ol class="narr-guidance">${task.guidance.map(g=>`<li>${e(g)}</li>`).join('')}</ol>`:''}</div>`};
 const visualPage={title:'视觉证据',html:taskVisual(run,c,task)};
 const papersPage=d01?null:(()=>{const html=paperDigestCards(c,task);return html?{title:'论文与解读',html}:null;})();
 const pages=(id==='01'?[{title:'本步要完成什么',html:`${contextPage.html}<div class="mission-brief"><h3>实验目标</h3><p>以异槲皮苷为目标，完成生物催化制备方案设计与流程演练。</p><h3>完成任务的依据</h3><p>记录制备过程，并通过产物鉴定等结果判断目标是否达成；尚无测量的结果保留为未知。</p><h3>本步交付</h3><p>用自己的话写出实验目标，以及需要保留的结果记录。</p></div>`}]
  :id==='04'?[{title:'',html:visualPage.html}]
  :['02','03'].includes(id)?[{title:contextPage.title,html:contextPage.html+visualPage.html}]
  :[contextPage,visualPage,papersPage]).filter(Boolean);
 const pager=pages.length>1?`<nav class="narr-pager" aria-label="任务内容分页"><button type="button" class="pager-prev" data-narr="prev">‹ 上一页</button><span class="pager-dots">${pages.map((p,i)=>`<button type="button" class="pager-dot" data-narr="${i}" ${i===0?'aria-current="true"':''} aria-label="第 ${i+1} 页：${p.title}">${i+1}</button>`).join('')}</span><button type="button" class="pager-next" data-narr="next">下一页 ›</button></nav>`:'';
 const railGuide=id==='01'?`<section class="rail-guide task-guidance" aria-labelledby="task-guide-title"><h2 id="task-guide-title">写下你的实验目标</h2><p id="task-01-note-guide">${e(task.note_prompt.replace('（至少8字）',''))}</p><p>${e(task.hint)}</p></section>`:'';
 return `<section class="task-workspace" data-learning-card="${id}"><div class="task-view"><div class="task-narrative"><div class="task-title"><h1>${e(task.title)}</h1></div>${pages.map((p,i)=>`<section class="narr-page" data-narr-page="${i}"${i?' hidden':''}>${p.title?`<h2 class="narr-page-title" tabindex="-1">${p.title}</h2>`:''}${p.html}</section>`).join('')}${pager}</div><aside class="task-rail">${railGuide}${['01','04'].includes(id)?'':`<p class="rail-prompt">${e(task.goal_requirement||task.matrix_title||task.title)}</p>`}<form class="learning-form" data-learning-id="${id}" data-reference-example="${!entry.note&&!entry.referenceTouched?id:''}" aria-busy="${evaluating}">${(task.choices||[]).length?`<fieldset class="answer-options"><legend class="sr-only">${e(task.goal_requirement||task.title)}</legend>${(task.choices||[]).map((choice,i)=>`<label class="answer-option ${entry.choice===choice.id?'selected':''}"><input type="radio" name="choice" value="${choice.id}" ${entry.choice===choice.id?'checked':''} required><span class="answer-letter">${String.fromCharCode(65+i)}</span><span>${e(choice.text)}</span></label>`).join('')}</fieldset>`:''}<p>${!entry.note&&!entry.referenceTouched?e(REFERENCE_LABEL):''}</p><label class="field answer-reason"><span${id==='01'?' class="sr-only"':''}>${e(id==='01'?'实验目标与结果记录':id==='04'?'为什么选择这条路线？请结合原料、催化体系及文献证据说明，并指出待核对的问题。':task.note_prompt?.replace('（至少8字）','')||(['04','09'].includes(id)?'留下你的独立判断':'说说你的依据'))}${id==='01'||task.note_prompt?'':'<small>可简洁作答</small>'}</span><textarea${id==='01'?' aria-describedby="task-01-note-guide"':''} name="note" rows="${id==='04'?6:3}" maxlength="2000" minlength="1" required placeholder="${e(id==='01'?'本次实验要……；需要记录……来判断是否完成。':id==='04'?'请输入回答':task.hint||'用自己的话说明依据，以及还需要核对的证据。')}">${e(entry.note||(!entry.referenceTouched?TASK_REFERENCES[id]:'')||'')}</textarea></label>${taskScoreView(run,id)}${evalPanel(evalInfo,task)}${evalInfo?.state==='passed'&&!passed?'<p class="inline-note">AI 已整理文字参考要点；选择题仍按本地自查结果判定，请核对选项。</p>':''}${entry.status==='recorded'?`<div class="learning-feedback ${passed?'success':'retry'}" role="status"><span>${passed?'✓':'↻'}</span><div><strong>${override?'通行词已放行':passed?(entry.scoreAccepted?'已保留本次作答':(task.choices||[]).length?'自查通过':'思考已记录'):'再检查一下依据'}</strong><p>${e(entry.feedback)}</p>${!override&&['04','09'].includes(id)?`<small>${entry.referenceAssisted?'本次使用参考作答，不计为独立判断。':entry.aiUsedBefore?(run.learning.independent[id]?'本次提交在AI请求之后；先前独立判断另行保留。':'本次提交在AI请求之后，未记录AI前的独立判断。'):'已保留首次AI请求之前的独立判断。'}</small>`:''}</div></div>`:''}${entry.status==='recorded'&&task.example?`<details class="task-example"><summary>参考示例（非标准答案）</summary><p>${e(task.example)}</p></details>`:''}<div class="task-actions"><button class="button ${passed?'secondary':'primary'}" type="submit" >${passed?'重新核对':'提交并自查'} ${icon('arrow')}</button>${entry.status==='recorded'&&!passed?`<button type="button" class="button secondary" data-action="accept-score" data-task-id="${id}">保留本次作答并继续</button>`:''}${passed?`<button type="button" class="button primary" ${next?`data-task="${next}"`:'data-action="stage-workspace"'}>${next?'下一项任务':run.stage===0?'完成探究，确认路线':'完成探究，返回操作'} ${icon('arrow')}</button>`:''}</div></form>${id==='04'?'':`<div class="rail-foot"><button class="text-button" data-action="ask-task-tutor" data-task-id="${id}">问导师</button>${d01||[1,5].includes(run.stage)?'':'<button class="text-button" data-action="compare">对照三篇论文</button>'}</div>`}</aside></div></section>`;
}
export function routeConfirmation(run,c){
 const route=c.routes.find(r=>r.id===run.route);
 if(!route)return `<section class="route-complete"><h1>尚未选择规划路线</h1><button class="button primary" data-task="04">返回路线选择</button></section>`;
 return `<section class="route-complete"><div class="route-summary-grid"><div class="completion-summary"><div class="completion-mark">✓</div><h1>初始实验方案</h1><p>案例与路线的4项任务已记录。</p><p>现在可以按所选文献进入参照练习。</p></div><div class="initial-decision"><span>我的路线选择</span><h2>${legacyRouteCode(route.id)} · ${e(route.name)}</h2><p>${e(run.learning.entries['04']?.note||run.reason)}</p><button type="button" class="text-button" data-task="04">修改路线与依据</button></div></div><section class="summary-next-step"><div><h2>参照练习</h2><p>沿所选文献核对关键条件，完成体系配置、方案设定与流程演练。</p></div><div><h3>下一阶段 · 配置反应体系</h3><p>选择底物、催化体系与供体方案，确认各组分搭配。</p><form id="route-form"><button class="button primary" type="submit">开始参照练习，配置反应体系 ${icon('arrow')}</button></form></div></section></section>`;
}
export function stageEvidenceBanner(run,c){
 return `${stageModeBadge(run)}<div class="stage-evidence-banner"><div>${c.routes.map(r=>`<button data-case="${r.id}" class="${r.id===run.route?'selected':''}">${legacyRouteCode(r.id)} ${e(r.name)}</button>`).join('')}</div>${[1,5].includes(run.stage)?'':`<button class="text-button" data-action="compare">并排对照 ${icon('arrow')}</button>`}</div>`;
}
function studyTabs(c,routeId){
 return `<div class="study-tabs" role="group" aria-label="选择研究"><button data-compare-route="all" class="${routeId?'':'active'}">并排对照</button><button data-compare-route="analysis" class="${routeId==='analysis'?'active':''}">结论与反思</button></div>`;
}
function analysisList(items){return `<ul>${items.map(item=>`<li>${e(item)}</li>`).join('')}</ul>`;}
function reportedResults(items=[]){
 return `<details class="analysis-reported" open><summary>文献报告值（原文报告，非本次观测）</summary><div class="analysis-table-wrap"><table class="analysis-table analysis-results-table"><thead><tr><th scope="col">路线</th><th scope="col">条目</th><th scope="col">报告值</th><th scope="col">原文条件</th><th scope="col">来源</th><th scope="col">边界</th></tr></thead><tbody>${items.map(x=>`<tr><td>${e(x.route)}</td><th scope="row">${e(x.label)}</th><td>${e(x.value)}</td><td>${e(x.context)}</td><td>${e(x.source)}</td><td>${e(x.caveat)}</td></tr>`).join('')}</tbody></table></div></details>`;
}
function comparisonHeading(title,standalone=false){
 if(standalone)return '';
 return `<header class="dialog-heading"><div><h2 id="${standalone?'paper-page-title':'evidence-title'}">${e(title)}</h2></div>${standalone?'':'<button class="close-button" data-close-dialog aria-label="关闭论文对照">×</button>'}</header>`;
}
function routeAnalysis(c,standalone=false,notebook=false){
 const a=c.learning.route_analysis;
 const rows=a.field_comparison.map(r=>`<tr><th scope="row">${e(r.field)}</th><td>${e(r.R1)}</td><td>${e(r.R2)}</td><td>${e(r.R3)}</td></tr>`).join('');
 const h=a.history_hits;
 return `${notebook?notebookComparisonHeading(c,'analysis'):comparisonHeading('三路线分析与结论反思',standalone)+studyTabs(c,'analysis')}<section class="route-analysis" data-route-analysis><div class="analysis-status"><span>原文报告值 · 非本次观测</span></div><div class="analysis-summary">${c.routes.map(r=>`<article class="${r.id}"><span>${legacyRouteCode(r.id)}</span><h3>${e(r.name)}</h3><p>${e(a.route_summary[r.id])}</p></article>`).join('')}</div>${reportedResults(a.reported_results)}<details class="analysis-fields" open><summary>路线条件对照</summary><div class="analysis-table-wrap"><table class="analysis-table"><thead><tr><th scope="col">字段</th><th scope="col">R3 · Pei 2019</th><th scope="col">R4 · Zhang 2015</th><th scope="col">R3 拓展 · Niu 2024</th></tr></thead><tbody>${rows}</tbody></table></div></details><details class="analysis-history"><summary>21条历史候选的证据记录</summary><p>共 ${h.total} 条：${h.withheld_unlicensed} 条结果值未授权、${h.missing} 条元数据缺失；方向确认 ${h.direction_confirmed} 条、酶促性确认 ${h.enzyme_status_confirmed} 条，独立研究去重 ${h.dedup_completed?'已完成':'未完成'}。</p><p>${e(h.note)}</p></details><div class="analysis-columns"><section><h3>目前可以支持</h3>${analysisList(a.can_support)}</section><section><h3>仍不能得出</h3>${analysisList(a.cannot_conclude)}</section><section><h3>下一步与证据缺口</h3>${analysisList(a.next_steps)}</section></div></section>`;
}
function paperView(run,c,r,source){
 const summary=c.learning.route_analysis.route_summary[r.id];
 return `<section class="paper-view" data-paper-view="${source.source_id}"><div class="paper-points-wrap"><ul class="paper-points"><li><strong>方向</strong><p>${e(r.evidence.direction)}</p></li><li><strong>催化</strong><p>${e(r.evidence.catalyst)}</p></li><li><strong>供体</strong><p>${e(r.evidence.donor)}</p></li><li><strong>小结</strong><p>${e(summary)}</p></li></ul></div><div class="paper-actions"><button class="button secondary" data-open-paper="${source.source_id}" aria-expanded="false">在线阅读论文 PDF</button></div><div class="paper-panel" hidden><p class="paper-status" role="status"></p><iframe title="${e(source.label)} 论文 PDF"></iframe></div></section>`;
}
function notebookComparisonHeading(c,routeId){return `<header class="notebook-comparison-heading"><h2>异槲皮苷的三条制备路线</h2>${studyTabs(c,routeId)}</header>`;}
export function caseComparison(run,c,routeId,{standalone=false,notebook=false}={}){
 if(routeId==='analysis')return routeAnalysis(c,standalone,notebook);
 const stageOf=r=>c.case_studies?.find(x=>x.route_id===r.id)?.stages.find(x=>x.stage===run.stage);
 const studyOf=r=>c.case_studies?.find(x=>x.route_id===r.id);
 const sourceOf=r=>c.sources.find(x=>x.source_id===r.source_id);
 const fields=[['研究方法','solution',r=>stageOf(r)?.solution||r.system],['条件与对照','conditions',r=>stageOf(r)?.conditions||r.evidence.donor],['待检验假说','hypothesis',r=>stageOf(r)?.hypothesis||studyOf(r)?.hypothesis||'待提出'],['文献证据','evidence',r=>stageOf(r)?.evidence||r.evidence.reported_evidence],['仍需核对','boundary',r=>stageOf(r)?.limitation||r.evidence.boundary]];
 const overview=notebook;
 const extraFields=overview?[['起始底物','substrate',r=>c.learning.route_analysis.field_comparison.find(row=>row.id==='C01')[r.id]],['糖基变化','direction',r=>r.evidence.direction],['催化体系','catalyst',r=>r.system],['糖供体','donor',r=>r.evidence.donor]]:[];
 const comparisonRows=[...extraFields,...fields];
 const detailedTable=overview?`<section class="notebook-condition-comparison"><h3>文献条件与结果对照</h3><p>${e(c.case_page.comparison.note)}</p><div class="analysis-table-wrap"><table class="analysis-table"><thead><tr>${c.case_page.comparison.headers.map(header=>`<th scope="col">${e(header)}</th>`).join('')}</tr></thead><tbody>${c.case_page.comparison.rows.map(row=>`<tr>${row.map((cell,i)=>i===0?`<th scope="row">${e(cell)}</th>`:`<td>${e(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="notebook-evidence-boundary">原文报告 · 非本次观测。不同底物、尺度与指标须按原条件解释，不能据此直接排名路线。</p></section>`:'';

 return `${notebook?notebookComparisonHeading(c,routeId):comparisonHeading('三篇论文 · 当前阶段对照',standalone)+studyTabs(c,routeId)}<div class="study-matrix"><div class="matrix-inner"><div class="matrix-head"><div class="matrix-corner" aria-hidden="true"></div>${c.routes.map(r=>{
  const s=stageOf(r),study=studyOf(r),source=sourceOf(r);
  return `<article class="study ${r.id}"><div class="study-title"><span>${legacyRouteCode(r.id)}</span><div><h3>${e(r.name)}</h3>${notebook?`<button type="button" class="text-button" data-notebook="${r.source_id}">${e(source.label)} ${icon('arrow')}</button>`:`<a href="https://doi.org/${e(source.doi)}" target="_blank" rel="noopener noreferrer">${e(source.label)} ${icon('arrow')}</a>`}</div></div>${routeDiagram(r.id)}<h4>${e(s?.title||study?.title||r.name)}</h4></article>`;
}).join('')}</div>${comparisonRows.map(([label,key,get])=>`<div class="matrix-row" data-field="${key}"><div class="matrix-label">${label}</div>${c.routes.map(r=>`<div class="matrix-cell">${e(get(r))}</div>`).join('')}</div>`).join('')}<div class="matrix-row" data-field="locator"><div class="matrix-label">原文位置</div>${c.routes.map(r=>`<div class="matrix-cell"><p class="study-locator">${e(stageOf(r)?.source_locator||sourceOf(r).source_locator)}</p></div>`).join('')}</div>${notebook?'':`<div class="matrix-row matrix-paper"><div class="matrix-label">论文 PDF 与要点</div>${c.routes.map(r=>paperView(run,c,r,sourceOf(r))).join('')}</div>`}</div></div>${detailedTable}`;
}
