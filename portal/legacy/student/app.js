import {currentCourseBridge} from './current-course-bridge.js';
import {analysisReferenceValue,TASK_REFERENCES} from './reference-answers.js';
import {notebookView,notebookMarkdown,reportMarkdown,reportPrintView} from './experiment-notebook.js';
import {literatureAnalysisView} from './views/literature-analysis.js';
import * as NB from './notebook-state.js';
import {scoreRun} from './scoring.js';
import { scoreSummary, taskScoreView } from './views/scoring.js';
import { hasBenchStage, benchSidebar, mountBenchSteps, benchWorkspace, mountBenchWorkspace, advanceBench, benchPlanValues } from './bench-workspace.js';
import { validBenchState } from './bench/state.js';
import { mountPaperNotebook } from './paper-notebook.js';
import { mountRetroImport, importedSourceCard } from './retro-import.js';
import { escapeHTML as e } from './ui.js';
import { STORAGE_KEY, STAGES, freshState, freshRun, hydrate, log, clearDownstream, selectRoute, journeyRoute, journeyRouteComplete, journeyComplete, confirmRoute, confirmNotebookPlan, addMaterial, confirmAssembly, confirmPlan, operate, canVisit, completeRun, exportPayload, markdownRecord, introProgress, answerIntroAct, recordIntroPaper, enterGuided, enterOpen, completeGuided, openWarnings, guidedPlanIssues, redoStageMode, copy } from './lab-state.js';
import { workflow, renderWorkbench, recordsView, amountPreview, planView } from './views/workbench.js';
import { draftLearning, checkLearning, isAdminPass, validAnswer } from './learning-state.js';
import { questProgress, canOpenTask, taskPassed } from './quest-state.js';
import { explorationScene, questPanel, taskView, routeConfirmation, stageEvidenceBanner, caseComparison, bindTaskNarrative, IDENTITY_MODELS, identityDetail } from './views/inquiry.js';
import { compute, CALC_WHITELIST, comparePlanToRecord } from './analysis-engine.js';
import { bindInquiryTools } from './views/inquiry-tools.js';
import { mountMolecule } from './molecule-viewer.js';
import { mountSiteHeader, updateSiteNavigation, syncSidebarPanels, setBenchSidebarMode, returnControl, bindReturnNavigation, pageHeader } from './components.js';
import { parsePage, pageAccess, resumePage, LAST_PAGE_KEY } from './navigation.js';
import { overviewPage, unavailablePage } from './views/pages.js';

mountSiteHeader('home', { workbench: true });
bindReturnNavigation();

const main = document.querySelector('#main-content'), rail = document.querySelector('#workflow'), quests = document.querySelector('#quest-panel'), benchSteps = document.querySelector('#bench-steps'), feedback = document.querySelector('#feedback');
const benchStepMenu = mountBenchSteps(benchSteps);
const chat = document.querySelector('#chat'), question = document.querySelector('#question'), aiError = document.querySelector('#ai-error');
const evidenceDialog = document.querySelector('#evidence-dialog'), tutor = document.querySelector('#tutor-panel'), tutorLauncher = document.querySelector('#tutor-launcher'), notebookLauncher = document.querySelector('#notebook-launcher');
// Follow the response edge even when native scrollbars consume layout width.
let observedResponse = null;
function alignTutorLauncher() {
  const response = main.querySelector('#bench-host > .inspector,.task-rail:not(.bench-lesson .task-rail)');
  if(observedResponse!==response){if(observedResponse)workspaceLayoutObserver.unobserve(observedResponse);observedResponse=response;if(response)workspaceLayoutObserver.observe(response);}
  const right = response ? Math.max(0, window.innerWidth - response.getBoundingClientRect().right) : 16;
  document.documentElement.style.setProperty('--notebook-right', `${right}px`);
}
const workspaceLayoutObserver = new ResizeObserver(alignTutorLauncher);
workspaceLayoutObserver.observe(main);
window.addEventListener('resize', alignTutorLauncher);
window.addEventListener('scroll', alignTutorLauncher,{passive:true});
main.addEventListener('scroll', alignTutorLauncher,{passive:true});
const openWarningDialog = document.querySelector('#open-warning-dialog'), redoDialog = document.querySelector('#redo-dialog'); // TASK-027 L02
let state = freshState(), content, literatureCatalog, view = 'workbench', activeTask = null, selectedSample = '', compareId = '', toastTimer, runTimer, busy = false, modelConfigured = false, saveError = false, loadWarning = '', pendingRoute = null;
let molecule = null, renderVersion = 0, highlighted = false, composing = false, replayIntro = false, activeRequest = null, openPaper = null, introRetry = {}, introShowAct = null; // TASK-031: 导入完成幕的视图记忆（答对停在本幕显示反馈），不入 localStorage。
let introAssemblyCleanup = null, finishIntroAnimation = null, introArrivalTimer = null;
let analysisTab = 1, analysisSamplesOpen = false;
const analysisDrafts = new Map();
let pendingEval = null; // Request owner and immutable submission snapshot; never persisted.
let pendingOpenPlan = null; // TASK-027 L02: 开放探究提交前存在偏差警告时暂存的表单内容。
let pendingPlanBefore = null; // L06-fix: 打开警告对话框前的 plan 快照，放弃时回滚。
let planBaseline = null; // L06-fix: 最近一次确认方案的基线；首次编辑时惰性捕获，continue 成功后重置。
let analyzeMode = false; // TASK-027 L03: 下一轮提问以 kind=analyze 发送（结果解析角色，服务端白名单）。
let page = parsePage(location.hash), routing = false, blockedReason = '';
let lastPage = '';
try { lastPage = localStorage.getItem(LAST_PAGE_KEY) || ''; } catch { }
const incomingRetro = location.hash.startsWith('#retro=') ? location.hash.slice(7) : null;
if (incomingRetro) history.replaceState(null, '', location.pathname + location.search + '#/');
const incomingNew = location.hash === '#new';
if (incomingNew) history.replaceState(null, '', location.pathname + location.search + '#/resume');
const PREFERENCES_KEY = 'flavoglycolab.experience.v1';
const systemMotionPreference = matchMedia('(prefers-reduced-motion: reduce)');
let reducedMotion = systemMotionPreference.matches;
try { const stored = localStorage.getItem(STORAGE_KEY); if (stored) state = hydrate(stored); } catch { loadWarning = '本机记录无法读取，已打开新的草稿；原存储未覆盖。请先导出备份或确认开始新实验。'; saveError = true; }
try { const prefs = JSON.parse(localStorage.getItem(PREFERENCES_KEY) || '{}'); if (typeof prefs.reducedMotion === 'boolean') reducedMotion = prefs.reducedMotion; } catch { }
document.documentElement.classList.toggle('reduce-motion', reducedMotion); document.querySelector('#reduce-motion').checked = reducedMotion;
let notebook, benchController = null;
// Development browsing uses a disposable copy; the ordinary run is never overwritten.
let developerMode = false, normalState = null, normalLastPage = null;
const suggestions = ['读这三篇论文时，我先关注哪些内容？', '帮我检查当前路线需要哪些材料？', '我的假设和对照设计是否清楚？', '取样前我还应该核对什么？', '缺少哪些证据会影响定量分析？', '如何区分操作事实和未验证的结论？'];
function setSaveStatus(message, warning = false) {
  document.querySelector('#save-status').textContent = message;
  const homeStatus=document.querySelector('[data-home-save-status]');if(homeStatus){homeStatus.textContent=message;homeStatus.classList.toggle('warning',warning);}
  const more = document.querySelector('#workspace-more'); more.classList.toggle('has-save-warning', warning); more.title = warning ? `更多 · ${message}` : '更多';
}
function save() {
  if (developerMode) { setSaveStatus('开发预览 · 不保存'); return; }
  if (activeRequest && (activeRequest.run !== state.current || activeRequest.revision !== (state.current.contextRevision ?? 0))) activeRequest.controller.abort();
  if (pendingEval && (pendingEval.sentRoute !== state.current.route || pendingEval.sentRevision !== (state.current.contextRevision ?? 0))) cancelEvaluation();
  state.updatedAt = new Date().toISOString();
  if (loadWarning) { setSaveStatus('原记录需处理', true); return; }
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); saveError = false; setSaveStatus('已保存于本机'); }
  catch { saveError = true; setSaveStatus('保存失败，请导出记录', true); }
}
function toast(message, error = false) { feedback.textContent = message; feedback.hidden = false; feedback.classList.toggle('error', error); clearTimeout(toastTimer); toastTimer = setTimeout(() => feedback.hidden = true, error ? 9000 : 4500); }
function guard(fn) { const oldStage = state.current.stage; try { fn(); if (oldStage !== state.current.stage) activeTask = null; save(); render(oldStage !== state.current.stage); } catch (err) { toast(err.message, true); } }
function refreshDocks() {
  main.querySelectorAll('[data-task-score]').forEach(el => { el.outerHTML = taskScoreView(state.current, el.dataset.taskScore); });
  rail.innerHTML = scoreSummary(state.current) + workflow(state.current, developerMode);
  const active = content.learning.steps.find(t => t.id === activeTask);
  quests.innerHTML = questPanel(state.current, content, active && taskPassed(state.current, active) ? null : activeTask);
  for (const button of rail.querySelectorAll('[data-stage]')) {
    const stage = Number(button.dataset.stage);
    if (!developerMode && state.current.scoringVersion!=='notebook-100-v1' && stage > state.current.stage && Array.from({ length: stage }, (_, i) => i).some(i => !questProgress(state.current, content, i).allComplete)) button.disabled = true;
  }
  const benchActive = view === 'workbench' && hasBenchStage(state.current)&&state.current.scoringVersion==='notebook-100-v1';
  setBenchSidebarMode(benchActive);
  benchStepMenu.close();
  benchSteps.innerHTML = benchActive ? benchSidebar(state.current) : '';
  syncSidebarPanels();
  const reminder = main.querySelector('.stage-task-reminder p');
  if (reminder) { const p = questProgress(state.current, content); reminder.textContent = `${p.completed} / ${p.total} 项主线已核对 · ${p.allComplete ? '可以继续下一阶段' : '完成本阶段探究，再继续实验'}`; }
}
async function attachMolecule(version) {
  const element = main.querySelector('#molecule-viewer'); if (!element) return;
  const moleculeId = element.dataset.moleculeId || 'isoquercitrin';
  try {
    const next = await mountMolecule(element, { reducedMotion, moleculeId }); if (version !== renderVersion || !element.isConnected) { next.destroy(); return; } molecule = next;
    element.closest('.molecule-stage').querySelector('.structure-source')?.remove();
    const highlight = element.closest('.molecule-stage').querySelector('[data-molecule="highlight"]');
    if (highlight) { highlight.disabled = next.data?.atom_groups.sugar.length === 0; highlight.setAttribute('aria-pressed', 'false'); }
    const details = document.createElement('details'); details.className = 'structure-source';
    const summary = document.createElement('summary'); summary.textContent = '结构来源与 SMILES'; details.append(summary);
    if (next.data) { const link = document.createElement('a'); link.href = next.data.source_url; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = [next.data.source_id, next.data.crosscheck_id].filter(Boolean).join(' · '); details.append(link); const code = document.createElement('code'); code.textContent = next.data.smiles; details.append(code); }
    const sourceHost = main.querySelector('#identity-detail [data-structure-source]') || main.querySelector('#identity-detail') || element.closest('.molecule-stage');
    sourceHost.append(details);
  } catch { toast('三维结构暂不可用，可继续查看案例与身份说明。', true); }
}
function render(moveFocus = false) {
  if (!content) return;
  introAssemblyCleanup?.();introAssemblyCleanup=null;finishIntroAnimation=null;
  notebookLauncher.classList.remove('intro-dock-arrived');tutorLauncher.classList.remove('intro-dock-arrived');
  const draftKey = main.dataset.analysisDraftKey;
  if (draftKey) { analysisSamplesOpen = main.querySelector('.analysis-samples')?.open ?? false; const drafts = {}; main.querySelectorAll('[data-ref-record] textarea,#boundary-note').forEach(el => drafts[el.closest('[data-ref-record]')?.dataset.refRecord || 'boundary'] = el.value); analysisDrafts.set(draftKey, drafts); if (analysisDrafts.size > 24) analysisDrafts.delete(analysisDrafts.keys().next().value); }

  const run = state.current;
  document.body.classList.toggle('fg-homepage',view==='home');
  if(view==='home'&&!tutor.hidden)toggleTutor(false);
  if(run.scoringVersion==='notebook-100-v1')activeTask=null;
  if (activeTask && ((!developerMode && !canOpenTask(run, content, activeTask)) || !content.learning.steps.some(t => t.id === activeTask && t.stage === run.stage))) activeTask = null;
  benchController?.destroy(); benchController = null;
  molecule?.destroy(); molecule = null; highlighted = false; const version = ++renderVersion;
  refreshDocks();
  if (view === 'home') main.innerHTML = overviewPage(run, content, resumePage(lastPage, run, content), developerMode);
  else if (view === 'locked' || view === 'unknown') main.innerHTML = unavailablePage(blockedReason, resumePage(lastPage, run, content), view === 'unknown');
  else if (view === 'papers') main.innerHTML = pageHeader({ title: '论文对照' }) + `<nav class="fg-local-nav" aria-label="论文对照阶段">${STAGES.map((title, i) => `<a href="#/papers?stage=${i}${page.tab === 'analysis' ? '&tab=analysis' : ''}"${page.stage === i ? ' aria-current="page"' : ''}>${i + 1} ${e(title)}</a>`).join('')}</nav><div class="fg-paper-page">${caseComparison({ ...run, stage: page.stage }, content, page.tab === 'analysis' ? 'analysis' : null, { standalone: true })}</div>`;
  else if (view === 'notebook') main.innerHTML=notebookEntry(run);
  else if (view === 'workbench' && run.scoringVersion==='notebook-100-v1' && !hasBenchStage(run)){
    main.innerHTML=page.kind==='intro'?explorationScene(run,content,introRetry,introShowAct):run.stage===4&&run.journeyVersion!==1?literatureAnalysisView(run,content,literatureCatalog):notebookEntry(run);
  }
  else if(view==='workbench'&&run.scoringVersion==='practice-100-v1')main.innerHTML=`<section class="experiment-notebook"><h1>历史练习记录</h1><p>该记录沿用旧形成性评分版本，原作答、操作和阅读笔记已保留。开始笔记本流程后，原记录将保存为历史快照。</p><button class="button primary" data-action="nb-upgrade">保留旧档，开始实验笔记本</button><a class="button secondary" href="#/records">查看或导出历史记录</a></section>`;
  else if (view === 'records') main.innerHTML = recordsView(state, compareId, content);
  else if (hasBenchStage(run)) { const id = activeTask || questProgress(run, content).currentId || content.learning.steps.filter(t => t.stage === run.stage).at(-1).id; main.innerHTML = benchWorkspace(run, content, { lesson:run.scoringVersion==='notebook-100-v1'?'<p>依确认计划完成器材动作；操作期无需重复理论问答。</p>':taskView(run, content, id, run.learning.entries[id]?.eval ?? null), plan:run.scoringVersion==='notebook-100-v1'?notebookPlanSummary(run):planView(run, content) }); }
  else if (activeTask) main.innerHTML = taskView(run, content, activeTask, run.learning.entries[activeTask]?.eval ?? null); // TASK-026: 第4参 evalInfo，旧渲染函数忽略不影响兼容。
  else if (run.stage === 0) main.innerHTML = page.kind !== 'intro' && !replayIntro && questProgress(run, content).allComplete ? routeConfirmation(run, content) : explorationScene(run, content, introRetry, introShowAct ?? (page.kind === 'intro' ? page.act : null));
  else { main.innerHTML = stageEvidenceBanner(run, content) + renderWorkbench(run, content, selectedSample); }
  main.insertAdjacentHTML('afterbegin',currentCourseBridge());
  if(view==='home'){const homeStatus=main.querySelector('[data-home-save-status]');homeStatus.textContent=document.querySelector('#save-status').textContent;homeStatus.classList.toggle('warning',Boolean(loadWarning||saveError));}
  if (view === 'workbench') {
    const path = run.scoringVersion==='notebook-100-v1'&&page.kind==='intro'?`/intro/${page.act}`:activeTask ? `/task/${activeTask}` : run.stage === 0 && main.querySelector('.exploration-scene') ? `/intro/${introShowAct ?? (page.kind === 'intro' ? page.act : Math.min(introProgress(run).step, 3))}` : `/stage/${run.stage + 1}`;
    if (location.hash !== `#${path}`) {
      if (routing) history.replaceState(history.state, '', `#${path}`);
      else history.pushState({ fgNavigation: true }, '', `#${path}`);
    }
    page = parsePage(`#${path}`); lastPage = path;
    if (!developerMode) try { localStorage.setItem(LAST_PAGE_KEY, path); } catch { }
  }
  if(view==='notebook'&&!developerMode){lastPage='/notebook';try{localStorage.setItem(LAST_PAGE_KEY,lastPage);}catch{}}
  const learning = view === 'workbench'||view==='notebook', workspace = document.querySelector('.workspace');
  const introducing = view==='workbench' && page.kind==='intro' && run.scoringVersion==='notebook-100-v1';
  const introLocked = !developerMode && run.scoringVersion==='notebook-100-v1' && (introducing || !introProgress(run).complete);
  workspace.classList.toggle('fg-introduction',introducing);
  document.body.classList.toggle('fg-introduction',introducing);
  setIntroLaunchersLocked(introLocked);
  if(introLocked&&!tutor.hidden)toggleTutor(false);
  workspace.classList.toggle('has-integrated-bench', learning && hasBenchStage(run)&&run.scoringVersion==='notebook-100-v1');
  workspace.classList.toggle('fg-wide-page', !learning);
  workspace.classList.toggle('fg-reading-page', view === 'home');
  document.querySelector('.left-dock').hidden = !learning || introducing;
  main.dataset.page = page.kind;
  if (['papers', 'records', 'notebook', 'locked', 'unknown'].includes(view)) main.insertAdjacentHTML('afterbegin', returnControl('#/home'));
  if (run.retroImport && learning) main.insertAdjacentHTML('afterbegin', importedSourceCard(run, content));
  // TASK-026: 评价在途时禁用该任务提交按钮，防止双击重复评价。
  if (pendingEval && pendingEval.taskId === activeTask) { const submit = main.querySelector('.learning-form button[type="submit"]'); if (submit) submit.disabled = true; }
  updateSiteNavigation(view === 'workbench' ? 'bench' : view);
  document.title = `FlavoGlycoLab · ${{ home: '实验总览', records: '实验记录', papers: '论文对照', locked: '尚未解锁', unknown: '页面未找到' }[view] || `${STAGES[run.stage]}${activeTask ? ` · 任务 ${activeTask}` : ''}`}`;
  renderTutor(); attachMolecule(version);
  if (learning && hasBenchStage(run)&&main.querySelector('#bench-host')) benchController = mountBenchWorkspace(main.querySelector('#bench-host'), run, {
    panel: activeTask ? 'learning' : 'equipment', reducedMotion, plan:run.scoringVersion==='notebook-100-v1'?run.plan:null,
    onChange(snapshot) { if (version !== renderVersion || state.current !== run) return; if (!validBenchState(snapshot, run.route)) { toast('操作台记录校验未通过，未保存。', true); return; } const changed = JSON.stringify(run.benchV53?.logs.at(-1)) !== JSON.stringify(snapshot.logs.at(-1)); run.benchV53 = snapshot; if (changed) {run.contextRevision++;if(run.journeyVersion===1&&run.analysisReviewed){run.analysisReviewed=false;run.completed=false;}if(run.scoringVersion==='notebook-100-v1'&&run.notebook.finalSubmission){run.notebook.finalSubmission=null;run.notebook.aiGrades={};run.notebook.manualReviews.forEach(r=>r.active=false);run.completed=false;}} save(); refreshDocks(); },
    onLearning() { openTask(activeTask || main.querySelector('.bench-lesson [data-learning-card]').dataset.learningCard); }
  });
  bindInquiryTools(main, {
    onDraftNote(note) {
      if (!activeTask) return;
      const input = main.querySelector('.learning-form textarea[name=note]'); if (input) { input.value = note; input.dispatchEvent(new Event('input', { bubbles: true })); }
      main.querySelector('.learning-feedback')?.remove();
      main.querySelector('.task-actions button[data-task],.task-actions button[data-action="stage-workspace"]')?.remove();
      save(); refreshDocks(); toast('假设已带入，可继续编辑，然后提交自查。');
    }
  });
  bindAnalysisPanels();
  bindTaskNarrative(main, activeTask || main.querySelector('.bench-lesson [data-learning-card]')?.dataset.learningCard); // TASK-026: 叙事区分页纯 DOM 绑定，不参与 render()。
  alignTutorLauncher();
  if(introducing && page.act===3)startIntroAssembly(version);
  localizeValidation();
  notebook?.refresh();
  if (moveFocus && !document.querySelector('#paper-notebook[open]')) { main.scrollTo(0, 0); main.focus({ preventScroll: true }); if (innerWidth <= 620) window.scrollTo({ top: 0, behavior: 'instant' }); }
}
function setIntroLaunchersLocked(locked){
  for(const [button,label] of [[notebookLauncher,'实验笔记本'],[tutorLauncher,'AI 实验导师']]){
    button.disabled=locked;button.title=locked?`${label} · 完成引导后解锁`:label;button.setAttribute('aria-label',button.title);
  }
}
function startIntroAssembly(version){
  const assembly=main.querySelector('[data-intro-assembly]'),sheet=assembly?.querySelector('.intro-report-sheet');
  const book=assembly?.querySelector('.intro-notebook-book'),assistant=main.querySelector('.intro-assistant-art');
  const assistantCard=main.querySelector('.intro-assistant-card'),status=main.querySelector('[data-intro-status]');
  if(!assembly||!sheet||!book||!assistant||!assistantCard)return;
  let active=true,started=false,finished=false,observer;const animations=new Set(),flights=new Set();
  const alive=()=>active&&version===renderVersion&&assembly.isConnected;
  const cancelMotion=()=>{for(const animation of animations)animation.cancel();animations.clear();for(const flight of flights){if(flight.matches(':popover-open'))flight.hidePopover();flight.remove();}flights.clear();};
  const finish=()=>{
    if(!alive()||finished)return;finished=true;observer?.disconnect();cancelMotion();
    const staticPreview=reducedMotion||systemMotionPreference.matches;
    sheet.classList.toggle('is-filed',!staticPreview);book.classList.toggle('is-sent',!staticPreview);assistant.classList.toggle('is-sent',!staticPreview);
    assembly.dataset.bookArrived='true';assistantCard.dataset.tutorArrived='true';assembly.dataset.phase='ready';assembly.dataset.ready='true';
    notebookLauncher.classList.add('intro-dock-arrived');tutorLauncher.classList.add('intro-dock-arrived');setIntroLaunchersLocked(false);
    const button=main.querySelector('[data-action="intro-enter"]');if(button)button.disabled=false;
    if(status)status.textContent='笔记本和 AI 导师已就绪，可从右下角打开，或进入实验平台。';
    finishIntroAnimation=null;
  };
  finishIntroAnimation=finish;
  introAssemblyCleanup=()=>{active=false;observer?.disconnect();cancelMotion();};
  if(reducedMotion||systemMotionPreference.matches){finish();return;}
  function animate(element,frames,options){const animation=element.animate(frames,options);animations.add(animation);return animation.finished.finally(()=>animations.delete(animation));}
  async function fly(source,target,kind){
    if(!alive()||finished)return;
    const from=source.getBoundingClientRect(),to=target.getBoundingClientRect();
    const flight=document.createElement('div');flight.className='intro-flight';flight.dataset.introFlight=kind;flight.setAttribute('popover','manual');flight.setAttribute('aria-hidden','true');
    const cover=document.createElement('div');cover.className='intro-flight-cover';
    if(kind==='book')cover.innerHTML=source.innerHTML;else cover.append(source.cloneNode(true));
    const symbol=target.querySelector('svg').cloneNode(true);symbol.classList.add('intro-flight-icon');flight.append(cover,symbol);
    Object.assign(flight.style,{left:`${from.left}px`,top:`${from.top}px`,width:`${from.width}px`,height:`${from.height}px`});
    document.body.append(flight);flights.add(flight);flight.showPopover();source.classList.add('is-sent');
    const duration=kind==='book'?1050:900;
    const outer=animate(flight,[{left:`${from.left}px`,top:`${from.top}px`,width:`${from.width}px`,height:`${from.height}px`,borderRadius:kind==='book'?'7px 11px 11px 7px':'22px',backgroundColor:kind==='book'?'#257b65':'#e0f1e9'}, {left:`${to.left}px`,top:`${to.top}px`,width:`${to.width}px`,height:`${to.height}px`,borderRadius:'14px',backgroundColor:'#ffffff'}],{duration,easing:'cubic-bezier(.4,0,.2,1)',fill:'forwards'});
    animate(cover,[{opacity:1,offset:0},{opacity:1,offset:.42},{opacity:0,offset:.82},{opacity:0,offset:1}],{duration,fill:'forwards'}).catch(()=>{});
    animate(symbol,[{opacity:0,offset:0},{opacity:0,offset:.48},{opacity:1,offset:1}],{duration,fill:'forwards'}).catch(()=>{});
    await outer;if(!alive()||finished)return;
    flight.hidePopover();flight.remove();flights.delete(flight);target.classList.add('intro-dock-arrived');
  }
  async function play(){
    if(started||!alive())return;started=true;observer?.disconnect();assembly.dataset.phase='report';
    if(status)status.textContent='正在把空白报告放入实验笔记本…';
    try{
      const a=sheet.getBoundingClientRect(),b=book.getBoundingClientRect(),dx=b.left+b.width/2-a.left-a.width/2,dy=b.top+b.height/2-a.top-a.height/2;
      await animate(sheet,[{transform:'rotate(-6deg)',opacity:1,offset:0},{transform:'rotate(-6deg)',opacity:1,offset:.34},{transform:`translate(${dx*.8}px,${dy-8}px) rotate(0deg) scale(.8)`,opacity:1,offset:.72},{transform:`translate(${dx}px,${dy}px) rotate(0deg) scale(.55)`,opacity:0,offset:1}],{duration:2300,easing:'ease-in-out',fill:'forwards'});
      if(!alive()||finished)return;sheet.classList.add('is-filed');assembly.dataset.phase='notebook';
      if(status)status.textContent='实验笔记本正在移到右下角…';
      await fly(book,notebookLauncher,'book');if(!alive()||finished)return;
      assembly.dataset.bookArrived='true';assembly.dataset.phase='tutor';
      if(status)status.textContent='AI 实验导师正在加入实验空间…';
      await fly(assistant,tutorLauncher,'tutor');if(!alive()||finished)return;
      finish();
    }catch{if(alive()&&!finished)finish();}
  }
  const visible=element=>{const r=element.getBoundingClientRect(),m=main.getBoundingClientRect(),top=Math.max(0,m.top),bottom=Math.min(innerHeight-80,m.bottom);return r.top>=top&&r.bottom<=bottom;};
  const maybeStart=()=>{if(visible(book)&&visible(assistant))play();};
  main.addEventListener('scroll',maybeStart,{passive:true});window.addEventListener('scroll',maybeStart,{passive:true});
  const previousCleanup=introAssemblyCleanup;
  introAssemblyCleanup=()=>{main.removeEventListener('scroll',maybeStart);window.removeEventListener('scroll',maybeStart);previousCleanup();};
  if('IntersectionObserver' in window){observer=new IntersectionObserver(maybeStart,{threshold:[0,.15,.4,1]});observer.observe(book);observer.observe(assistant);maybeStart();}
  else play();
}
function enterFromIntro(openNotebook=false,openTutor=false){
  if(main.querySelector('[data-intro-assembly]')?.dataset.ready!=='true')return;
  const run=state.current;
  run.exploration={...(run.exploration||{}),step:4};
  run.stage=0;replayIntro=false;activeTask=null;introShowAct=null;view='workbench';page={kind:'stage',stage:0};
  save();history.pushState({fgNavigation:true},'','#/stage/1');render(true);
  const workspace=document.querySelector('.workspace');workspace.classList.add('fg-journey-arrival');
  clearTimeout(introArrivalTimer);
  introArrivalTimer=setTimeout(()=>{
    workspace.classList.remove('fg-journey-arrival');
    if(openNotebook&&state.current===run&&view==='workbench'&&page.kind==='stage'&&page.stage===0)notebook?.open('report');
    if(openTutor&&state.current===run&&view==='workbench'&&page.kind==='stage'&&page.stage===0)toggleTutor(true);
  },reducedMotion||systemMotionPreference.matches?0:650);
}
function bindAnalysisPanels() {
  delete main.dataset.analysisDraftKey;
  if (!main.querySelector('[data-analysis-bench]')) return;
  main.querySelector('.analysis-samples').open = analysisSamplesOpen;
  const key = `${state.current.id}:${state.current.contextRevision ?? 0}`; main.dataset.analysisDraftKey = key;
  const drafts = analysisDrafts.get(key) || {};
  main.querySelectorAll('[data-ref-record] textarea,#boundary-note').forEach(el => el.value = drafts[el.closest('[data-ref-record]')?.dataset.refRecord || 'boundary'] || el.value);
  const tabs = [...main.querySelectorAll('[data-analysis-tab]')];
  const select = (tab, focus = false) => { analysisTab = Number(tab.dataset.analysisTab); tabs.forEach(el => { const chosen = el === tab; el.setAttribute('aria-selected', String(chosen)); el.tabIndex = chosen ? 0 : -1; }); main.querySelectorAll('[data-bench-round]').forEach(el => el.hidden = Number(el.dataset.benchRound) !== analysisTab); if (focus) tab.focus(); };
  tabs.forEach((tab, i) => { tab.addEventListener('click', () => select(tab)); tab.addEventListener('keydown', event => { let index; if (event.key === 'ArrowRight') index = (i + 1) % 4; else if (event.key === 'ArrowLeft') index = (i + 3) % 4; else if (event.key === 'Home') index = 0; else if (event.key === 'End') index = 3; else return; event.preventDefault(); select(tabs[index], true); }); });
  select(tabs[analysisTab - 1] || tabs[0]);
}
function localizeValidation(root=main) {
  for (const el of root.querySelectorAll('textarea[minlength]')) syncAnswerValidity(el);
  for (const el of root.querySelectorAll('[required]')) {
    const message = el.type === 'radio' ? '请先选择一个选项。' : el.type === 'checkbox' ? '请先勾选确认项。' : '请先完成这一空项。';
    el.addEventListener('invalid', () => { if (el.validity.valueMissing) el.setCustomValidity(message); });
    const clear = () => el.setCustomValidity('');
    el.addEventListener('input', clear); el.addEventListener('change', clear);
  }
}
function syncAnswerValidity(el) {
  if (!el.matches('textarea[minlength]')) return;
  if (el.name === 'note' && el.form?.classList.contains('learning-form')) el.form.noValidate = isAdminPass(el.value);
  el.dataset.answerMin ??= el.getAttribute('minlength');
  el.minLength = isAdminPass(el.value) ? 0 : Number(el.dataset.answerMin);
  el.setCustomValidity('');
}
// TASK-027 L03: 解析结果分区渲染（文献事实／学生自述／机制假设／尚不可判断）。
function analysisBlocks(a) {
  if (!a || !a.sections) return '';
  const s = a.sections, sec = (title, items, note) => items && items.length ? `<div class="analysis-sec"><strong>${e(title)}</strong>${note ? ` <small>${e(note)}</small>` : ''}<ul>${items.map(x => `<li>${e(x)}</li>`).join('')}</ul></div>` : '';
  const facts = (s.literature_facts || []).map(f => `${f.parameter} · 文献参照 ${f.reference && f.reference.text ? f.reference.text : '待补'} · ${f.source_id ? `[${f.source_id} · ${f.source_locator}]` : '[无来源]'}`);
  const reported = (s.student_report?.reported_statuses || []).map(h => `${h.rule_id}: ${h.status}`);
  const selfReport = s.student_report && s.student_report.text ? [`学生自述：${s.student_report.text}`, ...(reported.length ? [`已核对 ${reported.length} 项参照条件`] : [])] : ['（未提供学生现象自述）'];
  const steps = (a.next_steps || []).map((t, i) => `${i + 1}. ${t}`);
  return `<div class="analysis-blocks">${sec('文献事实', facts)}${sec('学生自述', selfReport)}${sec('机制假设', s.mechanism_hypotheses, '待检验，非已验证因果')}${sec('尚不可判断', s.undetermined)}${sec('下一步建议（对照设计）', steps)}<p class="fine-print">AI 整理结果 · 请回到文献与操作记录核对</p></div>`;
}
function renderTutor() {
  const run = state.current, paperLabel = openPaper ? content.sources.find(s => s.source_id === openPaper)?.label || openPaper : '';
  document.querySelector('#tutor-context').innerHTML = `<button type="button" class="tutor-context-button" data-action="tutor-current" title="${activeTask ? '返回当前主线任务' : '返回当前实验阶段'}">当前：${e(STAGES[run.stage])}${activeTask ? ` · 主线 ${activeTask}` : ''}</button>${openPaper ? `<span class="tutor-reading-context">阅读：${e(paperLabel)}</span>` : ''}`;
  document.querySelector('#independent-status').textContent = Object.keys(run.learning.independent).length ? '你的首次独立判断已单独保留。' : !run.aiRequested ? '首次提问前，可先提交任务04/09，单独保留你的独立判断。' : '本次提问前尚无已提交的独立判断。';
  document.querySelector('#suggest-question').textContent = analyzeMode ? '描述你观察到的现象或结果，AI 将按四分区解析…' : suggestions[run.stage];
  chat.innerHTML = run.chat.map(m => `<div class="chat-message ${m.role === 'user' ? 'user' : 'assistant'}"><span class="message-label">${m.role === 'user' ? '你' : m.mode === 'model' ? 'Qwen · 实时回复' : '证据检查 · 系统提示'}${m.contextStage != null && m.role !== 'user' ? ` · ${e(STAGES[m.contextStage])}` : ''}${m.analysis ? ' · 结果解析' : ''}</span><div class="message-text">${e(m.content).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')}</div>${analysisBlocks(m.analysis)}</div>`).join('') || '<p class="chat-empty">从你的想法开始。</p>';
  chat.scrollTop = chat.scrollHeight;
}
function route(moveFocus = true) {
  if (!content) return;
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close('cancel');
  page = parsePage(location.hash);
  if(page.kind==='intro-legacy'){history.replaceState(history.state,'',`#${resumePage('/intro/4',state.current,content)}`);route(moveFocus);return;}
  if (page.kind === 'redirect') {
    if (page.target.startsWith('./')) { location.replace(page.target); return; }
    history.replaceState(history.state, '', `#${page.target}`); route(moveFocus); return;
  }
  if (page.kind === 'resume') { history.replaceState(history.state, '', `#${resumePage(lastPage, state.current, content)}`); route(moveFocus); return; }
  const access = pageAccess(page, state.current, content, developerMode);
  activeTask = null; introShowAct = null; replayIntro = false;
  if (!access.allowed) { view = page.kind === 'unknown' ? 'unknown' : 'locked'; blockedReason = access.reason; }
  else if (['home', 'records', 'papers','notebook'].includes(page.kind)) view = page.kind;
  else {
    view = 'workbench';
    const stage = page.kind === 'intro' ? 0 : access.stage;
    if (stage < 3 && state.current.operation === 'running') { clearTimeout(runTimer); state.current.operation = 'mixed'; log(state.current, '中断流程演练', '返回上游步骤'); }
    if (developerMode && stage > 0 && !state.current.route) selectRoute(state.current, 'R1');
    const changed = state.current.stage !== stage; state.current.stage = stage;
    activeTask = page.kind === 'task' ? page.id : null;
    if (page.kind === 'intro') introShowAct = page.act;
    if (changed) save();
  }
  routing = true; render(moveFocus); routing = false;
  if(view==='notebook')notebook?.open('report');
}
function goStage(stage) {
  if (!developerMode && !canVisit(state.current, stage)) throw Error('请先完成前面的必要操作。');
  if (!developerMode && state.current.scoringVersion!=='notebook-100-v1' && stage > state.current.stage && Array.from({ length: stage }, (_, i) => i).some(i => !questProgress(state.current, content, i).allComplete)) throw Error('请先完成前面阶段的主线探究。');
  if (stage < 3 && state.current.operation === 'running') { clearTimeout(runTimer); state.current.operation = 'mixed'; log(state.current, '中断流程演练', '返回上游步骤'); }
  if (developerMode && stage > 0 && !state.current.route) selectRoute(state.current, 'R1');
  state.current.stage = stage; replayIntro = false; activeTask = null; introShowAct = null; view = 'workbench'; page = { kind: 'stage', stage }; save(); render(true);
}
function openTask(id) { if (!developerMode && !introProgress(state.current).complete) throw Error('先完成导入三步，再开始主线探究。'); if (!developerMode && !canOpenTask(state.current, content, id)) throw Error('先完成当前任务，再继续下一项。'); activeTask = id; view = 'workbench'; introShowAct = null; page = { kind: 'task', id }; render(true); }
function beginQuest() { replayIntro = false; const progress = questProgress(state.current, content), active = progress.tasks.find(t => t.id === activeTask); openTask(active && !taskPassed(state.current, active) ? active.id : progress.currentId || progress.tasks[0]?.id); }
function requireQuests() {
  if (developerMode) return true;
  if(state.current.scoringVersion==='notebook-100-v1')return true;
  const current = state.current.stage;
  for (let stage = 0; stage <= current; stage++) {
    const progress = questProgress(state.current, content, stage);
    if (progress.allComplete) continue;
    if (stage !== current) goStage(stage);
    openTask(progress.currentId); toast(stage === current ? '先完成本阶段主线探究，再继续实验。' : '已恢复原有方案；先补齐前序主线，再继续推进。'); return false;
  }
  return true;
}
function download(name, body, type) { const url = URL.createObjectURL(new Blob([body], { type })); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
const collect = form => Object.fromEntries(new FormData(form));
function invalidateAfterTaskEdit() {
  const r = state.current, s = r.stage;
  r.contextRevision = (r.contextRevision ?? 0) + 1;
  if ((s === 0 && r.routeConfirmed) || (s === 1 && r.assemblyConfirmed) || (s === 2 && r.planConfirmed) || (s === 3 && r.analysisReviewed)) {
    clearDownstream(r, s, s + 1); clearTimeout(runTimer);
  }
}
function passCurrentQuestion() {
  const run = state.current, progress = introProgress(run);
  if (!progress.complete) {
    if (!window.confirm('确认跳过当前导入题？这会使用通行词放行，不代表完成了独立判断。')) return;
    const step = progress.step;
    answerIntroAct(run, step, 'admin7', true); log(run, '通行词放行', `导入第${step}幕 · admin_override`);
    delete introRetry[step]; activeTask = null; view = 'workbench'; introShowAct = step; save(); render(); return;
  }
  const id = activeTask || questProgress(run, content).currentId;
  if (!id) { toast('当前阶段问答已通过。'); return; }
  if (activeTask !== id) openTask(id);
  const form = main.querySelector(`.learning-form[data-learning-id="${id}"]`);
  if (!form) return;
  form.elements.note.value = 'admin7';
  form.elements.note.dispatchEvent(new Event('input', { bubbles: true }));
  form.requestSubmit();
}
document.addEventListener('submit', event => {
  const form = event.target, run = state.current;
  if(!main.contains(form)&&!form.closest('#paper-notebook'))return;
  event.preventDefault();
  if(form.id==='nb-analysis'){try{const d=run.notebook.analysisDraft;for(const key of ['extraction','interpretation']){const el=form.querySelector('[data-nb="analysis.'+key+'"]');if(el)d[key]=el.value;}const evidence=literatureCatalog.evidence.find(x=>x.evidence_id===form.dataset.evidence);if(!evidence||!d.extraction.trim())throw Error('请先填写来源、图谱标注和数据提取。');if(d.calculationId&&!CALC_WHITELIST.some(x=>x.id===d.calculationId&&x.evidenceIds.includes(evidence.evidence_id)))throw Error('计算与图表不对应。');NB.recordAnalysis(run.notebook,{...d,evidenceId:evidence.evidence_id},{catalog:literatureCatalog,records:Object.fromEntries(content.data_query.records.map(x=>[x.id,x]))});run.contextRevision++;run.completed=false;save();render();toast('本条分析已写入实验报告。');}catch(error){toast(error.message,true);}return;}
  if(form.id==='nb-manual'){guard(()=>{const fields=collect(form);NB.addManualReview(run.notebook,{reportFingerprint:run.notebook.finalSubmission?.fingerprint,reviewer:fields.reviewer,rationale:fields.rationale,reportBreakdown:Object.fromEntries(['conclusion','format','reflection','engineering'].map(key=>[key,Number(fields['24-'+key])])),scores:{...Object.fromEntries(['21','22','23'].map(id=>[id,Number(fields[id])])),24:['conclusion','format','reflection','engineering'].reduce((sum,key)=>sum+Number(fields['24-'+key]),0)}});});return;}
  if (form.dataset.introPass) {
    if (!isAdminPass(form.elements.passphrase.value)) { toast('通行词无效，请继续选择答案。', true); return; }
    passCurrentQuestion(); return;
  }
  if (form.classList.contains('learning-form')) {
    const id = form.dataset.learningId;
    try {
      if (!canOpenTask(run, content, id)) throw Error('请先核对前面的任务。');
      const task = content.learning.steps.find(t => t.id === id), fields = collect(form);
      const override = isAdminPass(fields.note);
      if (pendingEval?.taskId === id) cancelEvaluation();
      if (id === '04' && !run.route) { main.querySelector('[data-route-choice]')?.focus(); throw Error('请先选择规划路线，再填写选择依据。'); }
      draftLearning(run, id, 'note', fields.note || ''); if (task.choices.length) draftLearning(run, id, 'choice', fields.choice || '');
      const entry=run.learning.entries[id],assisted=entry.referenceAssisted||form.dataset.referenceExample||fields.note===TASK_REFERENCES[id],priorIndependent=run.learning.independent[id];
      checkLearning(run, task);
      if(assisted){entry.referenceAssisted=true;entry.answerSource='editable_teaching_reference';if(priorIndependent===undefined)delete run.learning.independent[id];else run.learning.independent[id]=priorIndependent;}
      if (override) log(run, '通行词放行', `任务${id} · admin_override`);
      if (id === '04') run.reason = run.learning.entries[id].note;
      log(run, '核对主线任务', `${id} ${task.title}；${taskPassed(run, task) ? task.choices.length ? '自查通过' : '思考已记录' : '需重新核对'}`);
      save();
      if (!override) maybeEvaluate(run, id, task); else render();
      const result = main.querySelector('.eval-panel,.learning-feedback'); if (result) { result.tabIndex = -1; result.focus({ preventScroll: true }); result.scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'instant' : 'smooth' }); } // 通行词在所有模型/评价状态下优先放行。
    } catch (err) { toast(err.message, true); } return;
  }
  if (['route-form', 'plan-form', 'analysis-form', 'reflection-form'].includes(form.id) && !requireQuests()) return;
  if (form.id === 'plan-form' && run.stage !== 2) { toast('请在第3部分设定并保存方案；当前方案仍保留。', true); return; }
  if (form.id === 'plan-form' && (run.stageMode ?? 'guided') === 'open') {
    // TASK-027 L02 开放探究：与文献参照不同的条件先给警告，由学生选择 继续/放弃/重来。
    const fields = collect(form), warnings = openWarnings(run, fields, content);
    if (warnings.length) { pendingOpenPlan = fields; pendingPlanBefore = copy(run.plan); openWarningDialog.querySelector('.warning-list').innerHTML = `<ul>${warnings.map(w => `<li>「${e(w.parameter)}」与本篇报告条件不同（参照：${e(String(w.reference))}；${e(w.rule.source_id)} ${e(w.rule.source_locator)}）<br>${e(w.text)}</li>`).join('')}</ul>`; openWarningDialog.showModal(); return; }
  }
  guard(() => {
    if (['plan-form', 'reflection-form'].includes(form.id)) for (const [field, value] of Object.entries(collect(form))) if (isAdminPass(value)) log(run, '通行词放行', `${form.id}/${field} · admin_override`);
    if (form.id === 'route-form') { const reason = run.learning.entries['04']?.note || run.reason; enterGuided(run, content); confirmRoute(run, reason); }
    if (form.classList.contains('material-form')) { addMaterial(run, form.dataset.kind, form.elements.material.value); toast('✓ 已加入体系，可继续选择下一项。'); }
    if (form.id === 'plan-form') { if (hasBenchStage(run) && !run.benchV53?.settings.configured) throw Error('请先在反应设备面板保存温度与时长。'); confirmPlan(run, collect(form), content); }
    if (form.id === 'analysis-form') { if (!form.elements.reviewed.checked) throw Error('请确认已区分操作记录和实验观测。'); run.analysisReviewed = true; run.stage = 5; log(run, '核对分析证据', '没有对应观测，定量结果保持未知。'); if ((run.stageMode ?? 'guided') === 'guided') completeGuided(run); } // L02: 走完参照流程即解锁开放探究。
    if (form.id === 'reflection-form') { completeRun(state, collect(form)); view = 'records'; page = parsePage('#/records'); history.pushState({ fgNavigation: true }, '', '#/records'); toast('练习记录已保存，可导出或开始新实验。'); }
  });
});
main.addEventListener('change', event => {
  if (event.target.id === 'compare-record') { compareId = event.target.value; render(); }
  const form = event.target.closest('.material-form');
  if (form) { form.classList.remove('added'); form.querySelector('button').textContent = '加入体系'; form.querySelector('button').disabled = !event.target.value; form.querySelector('.material-status').textContent = event.target.value ? '已选择，点击旁边按钮加入体系' : '请选择材料'; }
});
main.addEventListener('input', event => {
  const el = event.target, run = state.current, form = el.closest('.learning-form');
  syncAnswerValidity(el);
  if (form) {
    try {
      invalidateAfterTaskEdit(); draftLearning(run, form.dataset.learningId, el.name, el.value);if(form.dataset.referenceExample){run.learning.entries[form.dataset.learningId].referenceAssisted=true;run.learning.entries[form.dataset.learningId].referenceTouched=true;}save(); refreshDocks();
      const submit = form.querySelector('button[type="submit"]'); submit.disabled = false; submit.removeAttribute('aria-busy'); submit.textContent = '提交并自查';
      form.setAttribute('aria-busy', 'false');
      main.querySelectorAll('.learning-status').forEach(el => el.textContent = saveError ? '保存失败，请导出记录' : `任务 ${form.dataset.learningId} · 草稿已保存`);
      main.querySelector('.eval-panel')?.remove(); main.querySelector('.learning-feedback')?.remove();
      // Editing a checked answer revokes the old forward affordance immediately.
      main.querySelector('.task-actions button[data-task],.task-actions button[data-action="stage-workspace"]')?.remove();
    } catch (err) { toast(err.message, true); } return;
  }
  if (el.closest('#plan-form')) {
    if (planBaseline === null) planBaseline = copy(run.plan); // L06-fix: 放弃本次修改时回滚到这次编辑会话前的已确认方案。
    // TASK-026: 方案编辑只失效下游阶段，永不清同阶段已完成记录；未确认时的正常编辑只刷新 AI 上下文。
    if (run.plan[el.name] !== el.value) {
      if (run.planConfirmed) { clearDownstream(run, 3); clearTimeout(runTimer); } // 清 13 及以后并重置 analysis；clearDownstream 自带 revision+1。
      else run.contextRevision = (run.contextRevision ?? 0) + 1;
    }
    run.plan[el.name] = el.value; refreshDocks(); const output = document.querySelector('#amount-preview'), planForm = el.closest('#plan-form'); if (output && planForm) output.textContent = amountPreview(Object.fromEntries([...planForm.elements].filter(x => x.name).map(x => [x.name, x.value]))); // L06-fix: 预览按表单实际值（含锁定参照）。
  }
  if (el.closest('#reflection-form')) { run.reflection[el.name] = el.value; run.completed = false; }
  save();
});
function showEvidence(id = null) { evidenceDialog.innerHTML = caseComparison(state.current, content, id); if (!evidenceDialog.open) evidenceDialog.showModal(); }
async function togglePaper(button) {
  const sourceId = button.dataset.openPaper, panel = button.closest('.paper-view, .paper-digest')?.querySelector('.paper-panel');
  if (!panel) { toast('此入口暂未提供论文 PDF 在线阅读。', true); return; }
  if (!panel.hidden) { panel.hidden = true; button.setAttribute('aria-expanded', 'false'); button.textContent = '在线阅读论文 PDF'; openPaper = null; renderTutor(); return; }
  panel.hidden = false; button.setAttribute('aria-expanded', 'true'); button.textContent = '收起论文 PDF'; openPaper = sourceId; renderTutor();
  const status = panel.querySelector('.paper-status'), frame = panel.querySelector('iframe');
  if (frame.src) return;
  status.hidden = false; status.className = 'paper-status'; status.textContent = '正在加载论文 PDF…';
  const slowTimer = setTimeout(() => { status.hidden = false; status.className = 'paper-status'; status.textContent = '加载较慢；若持续无显示，请稍后重试。'; }, 8000);
  try {
    const head = await fetch(`./api/paper/${sourceId}`, { method: 'HEAD' });
    if (!head.ok || !(head.headers.get('Content-Type') || '').includes('application/pdf')) throw Error('unavailable');
    frame.addEventListener('load', () => { clearTimeout(slowTimer); status.hidden = true; }, { once: true });
    frame.src = `./api/paper/${sourceId}`;
  } catch {
    clearTimeout(slowTimer); status.className = 'paper-status error'; status.textContent = '此入口暂未提供论文 PDF 在线阅读。';
  }
}
function applyRoute(id) {
 cancelEvaluation();clearTimeout(runTimer);selectRoute(state.current,id);
 state.current.exploration={...(state.current.exploration||{}),revealed:true,routeChosen:true};
 activeTask=state.current.scoringVersion==='notebook-100-v1'?null:'04';
 evidenceDialog.close();save();render();
 if(state.current.journeyVersion===1){view='workbench';page={kind:'stage',stage:state.current.stage};history.replaceState(history.state,'',`#/stage/${state.current.stage+1}`);render();}
 if(state.current.scoringVersion==='notebook-100-v1')notebook?.open('report');
 toast(state.current.journeyVersion===1?'已切换文献实验，其他路线的记录已保留。':'规划路线已更新，前三步学习记录已保留。');
}
function chooseRoute(id) {
  if(state.current.journeyVersion===1){applyRoute(id);return;}
  if (id === state.current.route) { state.current.exploration = { ...(state.current.exploration || {}), revealed: true, routeChosen: true }; evidenceDialog.close(); save(); render(); toast('已确认这条规划路线。'); return; }
  if (state.current.routeConfirmed || state.current.stage > 0) { pendingRoute = id; evidenceDialog.close(); document.querySelector('#route-change-dialog').showModal(); }
  else applyRoute(id);
}
// Keep the fixed tutor in the top layer and inside the active modal's focus scope.
function syncTutorLayer() {
  const modal = [...document.querySelectorAll('dialog[open]')].findLast(dialog => dialog.matches(':modal'));
  const parent = modal || document.body;
  if(feedback.parentElement!==parent)parent.append(feedback);
  for (const element of [tutorLauncher, tutor]) {
    if (element.parentElement !== parent) { element.hidePopover(); parent.append(element); }
    if (!element.hidden && !element.matches(':popover-open')) element.showPopover();
  }
}
const tutorLayerObserver = new MutationObserver(syncTutorLayer);
for (const dialog of document.querySelectorAll('dialog')) tutorLayerObserver.observe(dialog, { attributes: true, attributeFilter: ['open'] });
syncTutorLayer();
function toggleTutor(open) {
  if (!open) tutor.hidePopover();
  tutor.hidden = !open; tutorLauncher.setAttribute('aria-expanded', String(open));
  syncTutorLayer();
  if (open) { renderTutor(); question.focus(); }
  else tutorLauncher.focus();
}
tutor.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); toggleTutor(false); } });
function click(event) {
  const gapInput = event.target.closest('input[data-action="analysis-add-gap"]');
  if (gapInput) { // TASK-026 回合4：勾选/取消证据缺口。
    const run = state.current, gap = gapInput.dataset.gap;
    if (gapInput.checked) { if (!run.analysis.gaps.includes(gap)) { run.analysis.gaps.push(gap); log(run, '记录证据缺口', gap); } }
    else run.analysis.gaps = run.analysis.gaps.filter(g => g !== gap);
    save(); render(); return;
  }
  const el = event.target.closest('button,[data-nb-anchor]'); if (!el || el.disabled) return;
  if (el.hasAttribute('data-close-dialog')) { el.closest('dialog')?.close(); return; }
  if (el.dataset.act && el.dataset.choice) {
    const step = Number(el.dataset.act), block = step === 1 ? content.intro.case : content.intro.chemical_limit, q = block?.question;
    if (!q) return;
    try {
      if (el.dataset.choice === q.answer) { answerIntroAct(state.current, step, el.dataset.choice, true); delete introRetry[step]; introShowAct = step; } // TASK-031: 停在本幕显示成功反馈，进入下一幕由 intro-advance 显式推进。
      else introRetry[step] = true;
      save(); render();
    } catch (error) { toast(error.message, true); }
    return;
  }
  if(el.dataset.nbAnchor){
    event.preventDefault();const target=document.querySelector('#notebook-page-report .nb-report-paper #nb-'+el.dataset.nbAnchor);
    if(target){target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:'start',inline:'nearest'});}
    return;
  }
  if(el.dataset.evidenceId){NB.saveAnalysisDraft(state.current.notebook,{evidenceId:el.dataset.evidenceId});save();render();return;}
  if(el.dataset.paperStart){const routeId=el.dataset.paperStart,source=content.routes.find(r=>r.id===routeId)?.source_id;applyRoute(routeId);if(source)notebook?.open(source);return;}
  if(el.dataset.paperReview){reviewPaperExcerpt(el.dataset.paperReview,el);return;}
  if(el.dataset.paperHint){
   const r=content.routes.find(x=>x.id===state.current.route),section=el.dataset.paperHint;
   openPaper=r?.source_id;tutorRole='literature_analyst';question.value=`我正在阅读${r?.name||'当前文献'}。请提示我从哪里寻找${{principle:'实验原理',scheme:'实验方法与步骤',results:'产物鉴定和实验结果'}[section]}的原文，不要替我编造内容。`;toggleTutor(true);renderTutor();return;
  }
  if(el.hasAttribute('data-paper-summarize')){summarizePaperEvidence();return;}
  if(el.dataset.nbCancel){notebookComments.get(el.dataset.nbCancel)?.abort();return;}
  if(el.dataset.nbComment){requestNotebookComment(el.dataset.nbComment,el);return;}
  if (el.dataset.task) { try { openTask(el.dataset.task); } catch (error) { toast(error.message, true); } return; }
  if (el.dataset.notebook) { if(!notebookLauncher.disabled)notebook?.open(el.dataset.notebook); return; }
  if (el.dataset.case) { if (view === 'workbench' && state.current.stage === 0 && !activeTask) { recordIntroPaper(state.current, el.dataset.case); save(); } showEvidence(el.dataset.case); return; }
  if (el.dataset.openPaper) { togglePaper(el); return; }
  if (el.dataset.paperAsk) { // TASK-026 P3：带论文上下文问文献导师。
    openPaper = el.dataset.paperAsk; tutorRole = 'literature_analyst';
    question.value = '请结合这篇论文解读本步任务';
    evidenceDialog.close(); toggleTutor(true); renderTutor(); return;
  }
  if (el.dataset.compareRoute) { if (view === 'papers' && !el.closest('dialog')) { history.pushState({ fgNavigation: true }, '', `#/papers?stage=${page.stage}${el.dataset.compareRoute === 'analysis' ? '&tab=analysis' : ''}`); route(true); } else showEvidence(el.dataset.compareRoute === 'all' ? null : el.dataset.compareRoute); return; }
  if (el.dataset.chooseRoute) { chooseRoute(el.dataset.chooseRoute); return; }
  if (el.dataset.molecule) { if (!molecule) return; if (el.dataset.molecule === 'reset') { molecule.reset(); highlighted = false; } else { highlighted = !highlighted; molecule.highlight(highlighted ? 'sugar' : null); } const button = main.querySelector('[data-molecule="highlight"]'); button?.setAttribute('aria-pressed', String(highlighted)); if (button) button.textContent = highlighted ? '糖基已高亮 · 取消' : '聚焦糖基'; return; }
  if (el.dataset.identity != null) {
    const i = Number(el.dataset.identity); if (!IDENTITY_MODELS[i]) return;
    main.querySelectorAll('[data-identity]').forEach(b => { b.classList.toggle('active', b === el); b.setAttribute('aria-pressed', String(b === el)); });
    main.querySelector('#identity-detail').innerHTML = identityDetail(content, i);
    molecule?.destroy(); molecule = null; highlighted = false;
    const viewer = main.querySelector('#molecule-viewer'); viewer.dataset.moleculeId = IDENTITY_MODELS[i];
    viewer.closest('.molecule-stage').querySelector('.structure-source')?.remove();
    attachMolecule(++renderVersion); return;
  }
  if (el.dataset.benchLocate) { benchController?.select(el.dataset.benchLocate); return; }
  if (el.dataset.stage != null) { notebook?.close(); guard(() => goStage(Number(el.dataset.stage))); return; }
  if (el.dataset.remove) { guard(() => { clearDownstream(state.current, 1); delete state.current.materials[el.dataset.remove]; log(state.current, '移除材料', el.dataset.remove); }); return; }
  if (el.dataset.operate) { guard(() => { const run = state.current; operate(run, el.dataset.operate); if (el.dataset.operate === 'start') { clearTimeout(runTimer); runTimer = setTimeout(() => { if (state.current === run && run.operation === 'running') { operate(run, 'finish'); save(); render(); toast('流程演练就绪，可以建立取样记录。'); } }, 2200); } }); return; }
  if (el.dataset.sample) { selectedSample = el.dataset.sample; render(); return; }
  const action = el.dataset.action; if (!action) return;
  if (developerMode && ['export-json','export-md'].includes(action)) { toast('开发预览是临时副本，请关闭开发模式后导出真实记录。', true); return; }
  if (action === 'new') { document.querySelector('#confirm-dialog').showModal(); return; }
  if (action === 'home-settings') { document.querySelector('#settings-dialog').showModal(); return; }
  if (action === 'tutor') { evidenceDialog.close(); toggleTutor(true); return; }
  if (action === 'tutor-current') {
    try { if (view !== 'workbench') goStage(state.current.stage); toggleTutor(false); main.scrollTo({ top: 0, behavior: reducedMotion ? 'instant' : 'smooth' }); main.focus({ preventScroll: true }); }
    catch (error) { toast(error.message, true); } return;
  }
  if (action === 'intro-tutor') { question.value = content.intro.papers_gate.tutor_prompt; toggleTutor(true); return; }
  if (action === 'ask-task-tutor') { const id = el.dataset.taskId, task = content.learning.steps.find(t => t.id === id); question.value = `我在做任务${id}「${task?.title || ''}」（${state.current.route}）：${task?.coach_question || task?.prompt || ''}\n我的当前想法：${state.current.learning.entries[id]?.note || '尚未填写'} `.slice(0, 2000); toggleTutor(true); return; }
  if (action === 'ask-tutor-eval') { // TASK-026：评价未达标时带着问题问导师。
    const id = el.dataset.taskId, task = content.learning.steps.find(t => t.id === id);
    question.value = task?.coach_question || `我在任务${id}的 AI 练习反馈尚未达到参考要点，请结合反馈中的未命中要点与建议帮我分析。`;
    toggleTutor(true); return;
  }
  if (action === 'analyze-results') { // TASK-027 L03：下一轮提问以结果解析协议发送。
    analyzeMode = true; question.value = ''; question.placeholder = '描述你观察到的现象或结果（无观测也请如实说明）…';
    toggleTutor(true); renderTutor(); return;
  }
  if (action === 'accept-score') {
    const id = el.dataset.taskId, entry = state.current.learning.entries[id];
    if (entry?.status !== 'recorded') return;
    guard(() => { entry.scoreAccepted = true; log(state.current, '保留本次作答', `任务${id}；保留实际得分或待评分状态。`); }); return;
  }
  if (action === 'analysis-select-ref') { // TASK-026 回合1：选参照记录（限本路线、≤3 张、理由≥8字）。
    const run = state.current, recordId = el.dataset.recordId;
    try {
      const record = content.data_query.records.find(r => r.id === recordId);
      if (!record || record.route !== run.route) throw Error('只能选择本路线的记录作为参照。');
      if (run.analysis.refRecords.some(r => r.recordId === recordId)) throw Error('该记录已选为参照。');
      if (run.analysis.refRecords.length >= 3) throw Error('最多选择 3 张参照记录，请先完成对照再调整。');
      const reason = el.closest('.ref-record')?.querySelector('textarea')?.value.trim() || '';
      if (!validAnswer(reason)) throw Error('请写明选择理由（至少8字）。');
      if (isAdminPass(reason)) log(run, '通行词放行', '参照理由 · admin_override');
      run.analysis.refRecords.push({ recordId, reason, ts: new Date().toISOString() });
      run.analysis.comparisons = null;
      log(run, '选择文献参照', `${recordId}：${reason.slice(0, 50)}`);
      save(); render();
    } catch (err) { toast(err.message, true); }
    return;
  }
  if (action === 'analysis-compare') { // TASK-026 回合2：重算当前参照集的条件对照并存档。
    const run = state.current;
    run.analysis.comparisons = run.analysis.refRecords.map(ref => {
      const record = content.data_query.records.find(r => r.id === ref.recordId);
      return record ? { recordId: ref.recordId, ...comparePlanToRecord(run.plan, record) } : null;
    }).filter(Boolean);
    save(); render(); return;
  }
  if (action === 'analysis-calc') { // TASK-026 回合3：白名单计算，去重记录。
    const select = main.querySelector('#calc-select'), id = select?.value;
    if (!id) { toast('请先在下拉列表选择一项白名单计算。', true); return; }
    try {
      const result = compute(id, Object.fromEntries(content.data_query.records.map(r => [r.id, r])));
      if (result.result === null) throw Error('该计算的原文记录缺失，无法计算。');
      if (!state.current.analysis.calculations.some(c => c.id === id)) state.current.analysis.calculations.push(result);
      log(state.current, '白名单计算', `${id} → ${result.result} ${result.unit}`);
      save(); render();
    } catch (err) { toast(err.message, true); }
    return;
  }
  if (action === 'analysis-boundary') { // TASK-026 回合4：边界说明（≥15字）。
    const note = main.querySelector('#boundary-note')?.value.trim() || '';
    try {
      if (!validAnswer(note, 15)) throw Error('边界说明至少15字，请写清哪些数值只是文献参照。');
      if (isAdminPass(note)) log(state.current, '通行词放行', '分析边界 · admin_override');
      state.current.analysis.boundaryNote = note; state.current.analysis.boundaryDone = true;
      log(state.current, '记录分析边界', note.slice(0, 50));
      save(); render();
    } catch (err) { toast(err.message, true); }
    return;
  }
  if(action?.startsWith('nb-')||action==='intro-next'){handleNotebookAction(action);return;}
  if(action==='intro-enter'){enterFromIntro();return;}
  if (action === 'compare') { showEvidence(); return; }
  if (action === 'intro-advance') { introShowAct = Math.min(introProgress(state.current).step, 3); page = { kind: 'intro', act: introShowAct }; render(true); return; }
  if (action === 'begin-quest') { try { beginQuest(); } catch (error) { toast(error.message, true); } return; }
  if (action === 'bench-continue') { if (developerMode) { goStage(Math.min(4, state.current.stage + 1)); return; } if (!requireQuests()) return; if (state.current.stage === 2) {if(state.current.scoringVersion==='notebook-100-v1'){guard(()=>state.current.stage=3);return;} benchController?.showPanel('plan'); return; } const run=state.current;guard(() => advanceBench(run));if(run.journeyVersion===1&&run.stage===4&&run.operation==='sampled')notebook?.open(content.routes.find(r=>r.id===run.route).source_id);return; }
  if (action === 'bench-plan-values') { const form = main.querySelector('#plan-form'); for (const [name, value] of Object.entries(benchPlanValues(state.current))) { const input = form?.elements[name]; if (input && !input.readOnly) { input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); } } toast('已带入可确定的条件；请核对取样、对照与假设。'); return; }
  if (action === 'stage-workspace') { replayIntro = false; activeTask = null; view = 'workbench'; introShowAct = null; page = { kind: 'stage', stage: state.current.stage }; render(true); return; }
  if (action === 'replay-intro') {
    document.querySelector('#settings-dialog').close(); if (state.current.stage !== 0) { goStage(0); } introRetry = {}; introShowAct = 1; replayIntro = true; activeTask = null; view = 'workbench'; page = { kind: 'intro', act: 1 }; save();
    // Replay is a view preference and must not clear completed answers.
    render(true); return;
  }
  if ((action === 'assembly' || action === 'analysis') && !requireQuests()) return;
  guard(() => {
    if (action === 'enter-guided') { enterGuided(state.current, content); toast('已进入参照练习：关键条件按文献定位锁定。'); }
    if (action === 'enter-open') { enterOpen(state.current); toast('已进入开放探究：调整参数仅作参照提示，不推断后果。'); }
    if (action === 'reveal') { state.current.exploration = { ...(state.current.exploration || {}), revealed: true }; log(state.current, '展开三种思路', '比较三项研究，不改变路线选择。'); }
    if (action === 'assembly') confirmAssembly(state.current);
    if (action === 'back') goStage(Math.max(0, state.current.stage - 1));
    if (action === 'analysis') { goStage(4); selectedSample = state.current.samples[0]?.id ?? ''; }
    if (action === 'workbench') { view = 'workbench'; activeTask = null; page = { kind: 'stage', stage: state.current.stage }; }
    if (action === 'export-json') { const payload = exportPayload(state); if (loadWarning) { try { payload.unreadableLocalBackup = localStorage.getItem(STORAGE_KEY); } catch { } } download('FlavoGlycoLab-实验记录.json', JSON.stringify(payload, null, 2), 'application/json'); }
    if (action === 'export-md') download('FlavoGlycoLab-实验记录.md', markdownRecord(state.current), 'text/markdown;charset=utf-8');
    if (action === 'reload') location.reload();
    if (action === 'redo') redoDialog.showModal();
  });
}
document.addEventListener('click', click);
document.querySelector('#confirm-dialog').addEventListener('close', event => { if (event.target.returnValue !== 'confirm') return; clearTimeout(runTimer); if (!developerMode) loadWarning = ''; state.current = freshRun(); selectedSample = ''; activeTask = null; openPaper = null; introRetry = {}; introShowAct = 1; view = 'workbench'; page = { kind: 'intro', act: 1 }; aiError.textContent = ''; save(); render(true); toast('新实验已就绪，历史练习仍保留。'); });
evidenceDialog.addEventListener('close', () => {
  renderTutor();
  // Only the intro gate needs a refresh after closing a paper dialog; never rebuild forms mid-edit.
  if (!activeTask && main.querySelector('.gate-row')) render(false);
});
document.querySelector('#route-change-dialog').addEventListener('close', event => { if (event.target.returnValue === 'confirm' && pendingRoute) applyRoute(pendingRoute); pendingRoute = null; });
// TASK-027 L02/L06-fix 开放探究警告三选：三个按钮直接绑定动作（顶层一次注册，每次打开都有效）。
// abandon 回滚打开对话框前的 plan 草稿快照，与"原方案保持不变"提示一致。
for (const button of openWarningDialog.querySelectorAll('[data-open-decision]')) {
  button.addEventListener('click', () => {
    const decision = button.dataset.openDecision, fields = pendingOpenPlan, planBefore = pendingPlanBefore;
    pendingOpenPlan = null; pendingPlanBefore = null;
    if (decision === 'continue' && fields) guard(() => { confirmPlan(state.current, fields, content); planBaseline = null; }); // 确认成功后旧基线作废。
    else if (decision === 'abandon') { state.current.plan = copy(planBaseline ?? planBefore ?? state.current.plan); save(); render(); toast('已放弃本次修改，原方案与记录保持不变。'); }
    else if (decision === 'redo') redoDialog.showModal();
  });
}
redoDialog.addEventListener('close', () => { // 重来：已提示影响；保留快照、同阶段输入保留、下游按修订号失效。
  if (redoDialog.returnValue !== 'confirm') return;
  guard(() => { redoStageMode(state); toast('已重来本阶段：快照已保存，下游结果与旧 AI 回复已按修订号失效。'); });
});
document.querySelector('.skip-link').addEventListener('click', event => { event.preventDefault(); main.focus(); });
notebookLauncher.addEventListener('click',event=>{if(view==='workbench'&&page.kind==='intro'&&page.act===3){event.stopImmediatePropagation();enterFromIntro(true);}},{capture:true});
tutorLauncher.addEventListener('click', () => {if(view==='workbench'&&page.kind==='intro'&&page.act===3){enterFromIntro(false,true);return;}toggleTutor(tutor.hidden);}); document.querySelector('#close-tutor').addEventListener('click', () => toggleTutor(false));
document.querySelector('#developer-mode').addEventListener('change', event => {
  const enabled = event.target.checked;
  if (enabled === developerMode) return;
  activeRequest?.controller.abort(); cancelEvaluation(); clearTimeout(runTimer);
  for (const controller of paperReviews.values()) controller.abort();
  for (const controller of notebookComments.values()) controller.abort();
  notebookGradeController?.abort();
  if (enabled) { normalState = state; normalLastPage = lastPage; state = copy(state); developerMode = true; }
  else { developerMode = false; state = normalState; lastPage = normalLastPage; normalState = null; normalLastPage = null; }
  activeTask = null; introShowAct = null; replayIntro = false;
  document.querySelector('#settings-dialog').close();
  view = 'home'; page = {kind:'home',path:'/home'};
  history.replaceState(history.state, '', '#/home');
  setSaveStatus(enabled ? '开发预览 · 不保存' : '已恢复本机记录');
  render(true);
  toast(enabled ? '开发预览已开启：阶段可直接访问，预览操作不会保存。' : '开发预览已关闭，恢复原实验记录。');
});
document.querySelector('#reduce-motion').addEventListener('change', event => { reducedMotion = event.target.checked; document.documentElement.classList.toggle('reduce-motion', reducedMotion); if(reducedMotion)finishIntroAnimation?.(); try { localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ reducedMotion })); } catch { toast('偏好未能保存，本次设置仍然有效。', true); } });
systemMotionPreference.addEventListener('change',event=>{if(event.matches)finishIntroAnimation?.();});
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !tutor.hidden && !document.querySelector('dialog[open]')) { toggleTutor(false); event.preventDefault(); } });
document.querySelector('#suggest-question').addEventListener('click', () => { question.value = suggestions[state.current.stage]; question.focus(); });
question.addEventListener('input', () => { document.querySelector('#send-question').disabled = busy && !isAdminPass(question.value); });
// One request owns one immutable submission; cancelling never renders another task.
function cancelEvaluation() {
  const pending = pendingEval; if (!pending) return;
  pendingEval = null; pending.controller.abort();
  const entry = pending.run.learning.entries[pending.taskId];
  if (entry?.eval?.evalId === pending.evalId) entry.eval = { state: 'degraded', reason: 'interrupted' };
}
function evaluationIsCurrent(pending) {
  const { run, taskId, entry, note, choice, checkedAt, sentRevision, sentRoute } = pending;
  return pendingEval === pending && state.current === run && run.route === sentRoute &&
    (run.contextRevision ?? 0) === sentRevision && run.learning.entries[taskId] === entry &&
    entry.status === 'recorded' && entry.checkedAt === checkedAt && entry.note === note && entry.choice === choice;
}
async function maybeEvaluate(run, taskId, task) {
  const entry = run.learning.entries[taskId];
  if (!entry || entry.status !== 'recorded' || isAdminPass(entry.note)) return;
  cancelEvaluation();
  if (!modelConfigured) { entry.eval = { state: 'degraded', reason: 'unavailable' }; save(); render(); return; }
  const evalId = globalThis.crypto?.randomUUID?.() || `eval-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const controller = new AbortController();
  const pending = {
    evalId, taskId, run, entry, note: entry.note, choice: entry.choice, checkedAt: entry.checkedAt,
    sentRoute: run.route, sentRevision: run.contextRevision ?? 0, controller
  };
  pendingEval = pending; entry.eval = { state: 'evaluating', evalId, ts: new Date().toISOString() };
  save(); render();
  const context = { route: run.route, stage: run.stage, reason: run.reason || run.learning.entries['04']?.note || '', plan: JSON.stringify(run.plan), operation: run.operation, reflection: JSON.stringify(run.reflection), task: { id: taskId, title: task?.title || '' } };
  const history = run.chat.map(m => ({ role: m.role, content: m.content })).slice(-6);
  const timeout = setTimeout(() => controller.abort(), 55000);
  try {
    const response = await fetch('./api/tutor', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
      body: JSON.stringify({ kind: 'evaluate', question: '', context, history, evaluation: { task_id: taskId, eval_id: evalId, submission: { choice: pending.choice ?? null, note: pending.note }, context_revision: pending.sentRevision } })
    });
    const data = await response.json(); if (!response.ok) throw Error('评价服务暂时不可用。');
    if (!evaluationIsCurrent(pending)) return;
    const evaluation = data.evaluation, mode = data.mode;
    if (evaluation?.eval_id !== evalId) throw Error('评价回复与提交不匹配。');
    if (mode === 'model' || mode === 'eval_preflight') {
      const passed = mode === 'model' && evaluation.pass === true;
      entry.eval = { state: passed ? 'passed' : 'failed', pass: passed, rubricHits: evaluation.rubric_hits ?? [], missing: evaluation.missing ?? [], guidance: evaluation.guidance ?? [], evidenceRefs: evaluation.evidence_refs ?? [], mode, grading: evaluation.grading ?? null, contradictions: evaluation.contradictions ?? [], evaluatedAt: new Date().toISOString() };
    } else entry.eval = { state: 'degraded', reason: mode ?? 'eval_unparsed' };
  } catch (error) {
    if (evaluationIsCurrent(pending)) entry.eval = { state: 'degraded', reason: error.name === 'AbortError' ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timeout);
    if (pendingEval === pending) {
      pendingEval = null; save();
      if (view === 'workbench' && activeTask === taskId) render(); else refreshDocks();
    }
  }
}
async function askTutor(event, role = 'coach') {
  event.preventDefault();
  const text = question.value.trim(); if (!text) return;
  if (isAdminPass(text)) { question.value = ''; analyzeMode = false; passCurrentQuestion(); return; }
  if (busy) return;
  const analyze = analyzeMode; analyzeMode = false; // TASK-027 L03: 一次性解析模式，发送后即复位。
  if (!modelConfigured) { aiError.textContent = '模型服务尚未就绪，请稍后刷新重试。实验台仍可继续操作。'; return; }
  busy = true; document.querySelector('#send-question').disabled = true; aiError.textContent = analyze ? '解析员正在按四分区组织证据…' : '导师正在结合当前方案思考…';
  const run = state.current, sentRoute = run.route, sentStage = run.stage, sentRevision = run.contextRevision ?? 0;
  run.aiRequested = true;
  const context = {
    route: run.route, stage: run.stage, reason: run.reason || run.learning.entries['04']?.note || '', plan: JSON.stringify(run.plan), operation: run.operation, reflection: JSON.stringify(run.reflection),
    task: activeTask ? { id: activeTask, title: content.learning.steps.find(t => t.id === activeTask)?.title || '' } : null,
    paper: openPaper ? { source_id: openPaper } : null
  };
  // TASK-027 L03：解析模式只传路线/阶段/学生自述/规则命中ID+状态；来源与观测由服务端按ID组装。
  let analysisPayload = null;
  if (analyze) {
    const mode = run.stageMode ?? 'guided', hits = [];
    if (mode === 'guided') { for (const issue of guidedPlanIssues(run, run.plan, content)) hits.push({ rule_id: issue.rule.rule_id, status: issue.status }); }
    else { for (const warning of openWarnings(run, run.plan, content)) hits.push({ rule_id: warning.rule.rule_id, status: 'deviation' }); }
    analysisPayload = { route: run.route, stage_mode: mode, student_report: text, rule_hits: hits };
  }
  const history = run.chat.map(m => ({ role: m.role, content: m.content })).slice(-6);
  run.chat.push({ role: 'user', content: text, at: new Date().toISOString(), contextStage: sentStage }); run.chat = run.chat.slice(-30); save(); renderTutor(); question.value = '';
  const aborter = new AbortController(), timeout = setTimeout(() => aborter.abort(), 55000);
  activeRequest = { controller: aborter, run, revision: sentRevision };
  try {
    const body = analyze ? { kind: 'analyze', question: text, analysis: analysisPayload } : { question: text, role, context, history };
    const response = await fetch('./api/tutor', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: aborter.signal });
    const data = await response.json(); if (!response.ok) throw Error(data.error || '模型服务暂时不可用。');
    const validModes = analyze ? ['model', 'output_guard', 'evidence_guard', 'no_data'] : ['model', 'output_guard', 'evidence_guard'];
    if (typeof data.answer !== 'string' || !validModes.includes(data.mode)) throw Error('模型响应格式无效，请重试。');
    if (analyze && !data.analysis) throw Error('解析响应缺少分区证据，请重试。');
    if (state.current !== run || run.route !== sentRoute || (run.contextRevision ?? 0) !== sentRevision) { aiError.textContent = '实验上下文已改变，已舍弃上一方案的回复。'; return; }
    run.chat.push({ role: 'assistant', content: data.answer, mode: data.mode, model: data.model ?? null, analysis: data.analysis ?? null, at: new Date().toISOString(), contextStage: sentStage, contextSnapshot: context }); run.chat = run.chat.slice(-30); save(); renderTutor(); aiError.textContent = '';
  } catch (error) {
    if (state.current !== run || run.route !== sentRoute || (run.contextRevision ?? 0) !== sentRevision) { aiError.textContent = '方案已改变，已取消上一方案的请求。'; return; }
    aiError.textContent = error.name === 'AbortError' ? '模型响应超时，请稍后重试。' : (error.message || '网络暂时不可用，请重试。'); if (state.current === run && !question.value) question.value = text;
  }
  finally { clearTimeout(timeout); activeRequest = null; busy = false; document.querySelector('#send-question').disabled = false; }
}
let tutorRole = 'coach'; // TASK-026: data-paper-ask 以文献分析师角色发起下一轮提问。
document.querySelector('#chat-form').addEventListener('submit', event => { askTutor(event, tutorRole); tutorRole = 'coach'; });
question.addEventListener('compositionstart', () => composing = true); question.addEventListener('compositionend', () => composing = false);
question.addEventListener('keydown', event => { if (event.key !== 'Enter' || event.shiftKey || event.isComposing || composing || event.keyCode === 229) return; event.preventDefault(); document.querySelector('#chat-form').requestSubmit(); });
window.addEventListener('hashchange', () => route(true));
document.addEventListener('click', event => {
  const skip = event.target.closest('.skip-link');
  if (skip) { event.preventDefault(); main.focus(); main.scrollTo(0, 0); return; }
  const link = event.target.closest('a[href^="#/"]');
  if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault(); const hash = link.getAttribute('href');
  if (link.hasAttribute('data-close-dialog')) link.closest('dialog')?.close('cancel');
  if (hash !== location.hash) history.pushState({ fgNavigation: true }, '', hash);
  route(true);
});
window.addEventListener('storage', event => { if (event.key === STORAGE_KEY) { toast('另一个标签页修改了记录。请导出当前草稿后刷新，避免覆盖。', true); loadWarning = '检测到其他标签页更新，暂停自动保存。'; setSaveStatus('其他标签页已更新', true); } });
async function init() {
  try { const response = await fetch('./content/demo-content.json'); if (!response.ok) throw Error(); content = await response.json(); const catalogResponse=await fetch('./content/literature-analysis.json');if(!catalogResponse.ok)throw Error();literatureCatalog=await catalogResponse.json(); if (!Array.isArray(content.routes) || content.routes.length !== 3) throw Error(); route(false); save(); if (loadWarning) toast(loadWarning, true); if (saveError && !loadWarning) toast('浏览器未能保存记录，请使用导出功能保留本次操作。', true); }
  catch { main.innerHTML = '<div class="load-error"><h1>实验内容暂时无法加载</h1><p>检查网络连接后重试，本机记录不会被清空。</p><button class="button primary" data-action="reload">重新加载</button></div>'; return; }
  notebook = mountPaperNotebook({
    dialog: document.querySelector('#paper-notebook'), launcher: document.querySelector('#notebook-launcher'), content, getRun: () => state.current,
    onNote(id, note) { state.current.paperNotes ??= {}; state.current.paperNotes[id] = note.slice(0, 8000); save(); return !saveError && !loadWarning; },
    onRead(id) { openPaper = id; renderTutor(); },
    renderPaperWork:paperWorkView,
    onReportRender:localizeValidation,
    renderReport() { return state.current.scoringVersion==='notebook-100-v1'?notebookView(state.current,content,{final:state.current.analysisReviewed||!!state.current.notebook.finalSubmission}):legacyNotebookEntry(); }
  });
  if(view==='notebook')notebook.open('report');
  const retro = mountRetroImport({ content, getRun: () => state.current, attach(value) { state.current.retroImport = value; log(state.current, '接收逆合成来源', value.packet.selection.source_id); save(); render(); toast('计算来源已附到当前练习。'); }, onPapers: () => { showEvidence(); if (!introProgress(state.current).complete) for (const button of evidenceDialog.querySelectorAll('[data-choose-route]')) { button.disabled = true; button.textContent = '完成分子导入后选择路线'; } }, onExport: packet => download('FlavoRetro-handoff.json', JSON.stringify(packet, null, 2), 'application/json'), onError: message => toast(message, true) });
  if (incomingNew) { document.querySelector('#workspace-more').focus(); document.querySelector('#confirm-dialog').showModal(); }
  if (incomingRetro) { try { if (incomingRetro.length > 72000) throw Error(); await retro.receive(JSON.parse(decodeURIComponent(incomingRetro))); } catch { toast('交接链接无效，请使用导出的 JSON 文件。', true); } }
  try { const response = await fetch('./api/health', { signal: AbortSignal.timeout(6000) }); if (!response.ok) throw Error(); const data = await response.json(); modelConfigured = data.configured === true; document.querySelector('#ai-status').textContent = modelConfigured ? 'Qwen · 实时辅导' : '模型尚未配置 · 本机练习可继续'; }
  catch { document.querySelector('#ai-status').textContent = '模型连接不可用 · 实验台可继续'; aiError.textContent = '辅导服务不可用，实验操作仍可继续。'; }
}
init();

function legacyNotebookEntry(){
 return `<section class="nb-entry"><h1>历史练习记录</h1><p>原作答、操作和阅读笔记已保留。开始报告流程前先保存历史快照。</p><button class="button primary" data-action="nb-upgrade">保留旧档，开始实验笔记本</button></section>`;
}
const PAPER_TASKS={
 principle:{title:'1 · 找到实验原理',hint:'寻找研究的底物、产物与催化方式。复制能说明反应原理的一段连续原文。'},
 scheme:{title:'2 · 找到实验方案',hint:'寻找本路线的 Materials and methods / Experimental。复制与反应体系或操作步骤直接相关的连续原文。'},
 results:{title:'3 · 找到实验结果',hint:'寻找产物鉴定或结果分析段落；先完成器材操作，再复制相关原文。'}
};
const PAPER_LOCATIONS={
 R1:{principle:'PDF 第1页：摘要与引言末段，留意双酶和供体再生。',scheme:'PDF 第4—5页：Experimental 与标准反应、补料方法。',results:'PDF 第2—3页：产物鉴定段及 Table 1—2。'},
 R2:{principle:'PDF 第1—2页：摘要与引言，留意芦丁水解和鼠李糖苷酶。',scheme:'PDF 第3页：实验方法中的芦丁转化与检测。',results:'PDF 第6页：Fig. 4—5及相邻结果文字。'},
 R3:{principle:'PDF 第2—3页：Background及研究思路，留意工程菌与外加槲皮素。',scheme:'PDF 第3—5页：Materials and methods 中的菌株、培养和检测。',results:'PDF 第5—10页：Results 与 Fig. 2、Fig. 4—6。'}
};
function journeySourcesMatch(run){return content.routes.every(route=>{const session=journeyRoute(run,route.id),source=content.sources.find(x=>x.source_id===route.source_id);return !!session&&!!source&&/^[a-f0-9]{64}$/.test(source.source_sha256);});}
function paperWorkView(routeId){
 const run=state.current,r=content.routes.find(x=>x.id===routeId),source=content.sources.find(x=>x.source_id===r.source_id),session=journeyRoute(run,routeId);
 if(run.journeyVersion!==1)return '';
 if(run.route!==routeId)return `<section class="paper-work"><span class="eyebrow">本篇实验</span><h3>${session?'继续这篇实验':'从这篇开始实验'}</h3><p>先读原理和方法，再按计划操作并分析结果。${session?'此前的草稿和操作记录已保存。':'你可以自行决定三篇的完成顺序。'}</p><button class="button primary" data-paper-start="${routeId}">${session?'继续本篇':'选择这篇文献'} →</button></section>`;
 const n=run.notebook,reading=n.reading,done=journeyRouteComplete(run,routeId),canResult=run.operation==='sampled';
 const task=(id)=>{
  const item=PAPER_TASKS[id],entry=reading[id],ready=id!=='results'||canResult;
  const matchingReview=entry.review&&entry.draft.includes(entry.review.evidence)&&(entry.review.steps||[]).every(step=>entry.draft.includes(step));
  const status=matchingReview?`可选 AI 摘录核对记录已保存 · PDF 第 ${entry.review.pages.join('、')} 页；请回到原文自行对照。`:entry.review?'已有 AI 摘录记录；请按当前摘录自行核对。':entry.reviewHistory?.length?`${entry.reviewHistory.length} 条较早的 AI 摘录核对记录保存在历史中；当前流程不受影响。`:'摘录核对为可选工具，可跳过继续。';
  return `<section class="paper-task"><div class="paper-task-head"><h4>${item.title}</h4><span>${id==='results'&&!canResult?'待取样':entry.draft?'已记录摘录':'可选'}</span></div><p>${item.hint}</p><p class="paper-task-locator">阅读定位：${e(PAPER_LOCATIONS[routeId]?.[id]||source.source_locator)}</p>${ready?`<label class="field"><span>可选：记录本篇 PDF 原文摘录</span><textarea data-paper-excerpt="${id}" rows="4" maxlength="4000" placeholder="从左侧 PDF 复制一段连续原文（可跳过）">${e(entry.draft)}</textarea></label><div class="actions"><button class="button secondary" data-paper-review="${id}">可选：AI 核对这段摘录</button><button class="text-button" data-paper-hint="${id}">问 AI 如何查找</button></div><p class="paper-review-status" role="status" data-paper-review-status="${id}">${status}</p>${id==='scheme'&&matchingReview&&entry.review.steps?.length?`<details><summary>查看 AI 提取的原文片段</summary><ol>${entry.review.steps.map(step=>`<li>${e(step)}</li>`).join('')}</ol></details>`:''}`:`<p class="paper-task-locked">完成本篇器材操作并取样后，可继续整理结果。</p>`}</section>`;
 };
 const plan=n.plan,groups=content.notebook.condition_groups.filter(g=>g.route===routeId),benchGroups=new Set(['R1-STD','R2-STD','R3-FEED-4','R3-FEED-10']);
 const planField=(key,label,unit='')=>`<label class="field"><span>${label}${unit?' / '+unit:''}</span><input data-nb="plan.${key}" value="${e(plan[key]||'')}" maxlength="2000"></label>`;
 const planForm=`<section class="paper-plan"><h4>核对实验数据</h4><p>选择同一文献实验组，系统带入已登记的条件；请核对单位与冲突。取样是计划，尚不是实际操作。</p><label class="field"><span>文献实验组</span><select data-nb="plan.conditionGroupId"><option value="">请选择</option>${groups.map(g=>`<option value="${e(g.id)}" ${plan.conditionGroupId===g.id?'selected':''}>${e(g.label)} · ${benchGroups.has(g.id)?'可演练':'研究设想'}</option>`).join('')}</select></label>${plan.conditionGroupId?`<div>${!benchGroups.has(plan.conditionGroupId)?'<p>此实验组目前只支持作为研究设想，尚无对应器材演练；要完成本篇操作，请选择标注“可演练”的实验组。</p>':''}${routeId==='R2'?'<p>本计划先采用方法与图注中的 5% DMSO；正文另有 0.5% 的表述，冲突仍需复核。</p>':''}<p>预设探究：${e(plan.hypothesis)}</p><div class="paper-plan-grid">${planField('volume','反应体积','mL')}${planField('concentration',routeId==='R3'?'槲皮素投料浓度':'底物浓度',routeId==='R3'?'g/L':'mmol/L')}${planField('temperature','温度','°C')}${planField('ph','pH')}${planField('duration','反应或培养时间','min')}${planField('samples','计划取样时点','min')}</div><label class="field"><span>计划对照</span><select data-nb="plan.control"><option value="">请选择对照</option>${[['negative','阴性对照'],['blank','空白对照'],['both','阴性与空白对照']].map(([id,label])=>`<option value="${id}" ${plan.control===id?'selected':''}>${label}</option>`).join('')}</select></label><details><summary>查看其余条件与修改说明</summary><div class="paper-plan-grid">${['R1','R2'].includes(routeId)?planField(routeId==='R1'?'ugtActivity':'enzymeActivity',routeId==='R1'?'UGT 活性':'水解酶活性','mU/mL'):''}${routeId==='R1'?planField('susActivity','GmSUS 活性','mU/mL'):''}${planField('dmso','DMSO','%')}${planField('strain','菌株')}</div><label class="field"><span>已确认计划的修改原因</span><input id="nb-deviation" maxlength="2000"></label>${routeId==='R2'?'<p>文献中 DMSO 0.5% 与 5% 存在冲突，请回原文核对；不会自动裁定。</p>':''}</details></div>`:'<p>选择文献实验组后，可查看登记条件并填写计划。</p>'}<button class="button primary" data-action="nb-confirm">${benchGroups.has(plan.conditionGroupId)?'确认计划，进入操作台 →':'保存研究设想 →'}</button></section>`;
 const analysis=canResult?paperAnalysisView(run,source):'';
 const follow=done?`<div class="paper-next"><strong>本篇已完成</strong><p>${journeyComplete(run)?'三篇实验均已完成，可以回到报告比较结果。':'继续选择尚未完成的文献。'}</p><div class="actions">${content.routes.filter(x=>!journeyRouteComplete(run,x.id)).map(x=>`<button class="button secondary" data-paper-start="${x.id}">${e(content.sources.find(s=>s.source_id===x.source_id).label)} →</button>`).join('')}<button class="text-button" data-notebook="report">回到总报告</button></div></div>`:'';
 return `<section class="paper-work"><span class="eyebrow">文献探索 · ${e(source.label)}</span><h3>边读文献，边完成实验</h3><p>按原文定位阅读并记录来源；摘录 AI 核对可选，不影响方案、分析或报告进度。</p>${task('principle')}${task('scheme')}${planForm}${task('results')}${analysis}${follow}</section>`;
}
function paperAnalysisView(run,source){
 const n=run.notebook,d=n.analysisDraft,items=literatureCatalog.evidence.filter(x=>x.source_id===source.source_id&&x.usage==='core');
 const chosen=items.find(x=>x.evidence_id===d.evidenceId)||items[0];if(!chosen)return '';
 const formulas=CALC_WHITELIST.filter(x=>x.evidenceIds.includes(chosen.evidence_id)),formula=formulas.find(x=>x.id===d.calculationId);
 const result=formula?compute(formula.id,Object.fromEntries(content.data_query.records.map(x=>[x.id,x]))):null;
 return `<section class="paper-analysis"><h4>整理本篇数据与分析</h4><p>先核对产物鉴定证据，再选择一项可计算的数据。系统整理来源与解释，你可以修改后写入报告。比较其他文献组时请保留组别，不要把它当作本次样品结果。</p><label class="field"><span>选择原文图表或方法</span><select data-paper-evidence>${items.map(x=>`<option value="${e(x.evidence_id)}" ${x.evidence_id===chosen.evidence_id?'selected':''}>${e(x.figure||x.kind)} ${e(x.panel||'')} · ${e(x.evidence_id)}</option>`).join('')}</select></label><p>${e(chosen.locator)} · ${e(chosen.analysis_task)}</p><button class="text-button" data-paper-summarize>整理这项证据的已登记内容</button><form id="nb-analysis" data-evidence="${e(chosen.evidence_id)}"><label class="field"><span>文献数据与来源</span><textarea data-nb="analysis.extraction" rows="3" maxlength="8000">${e(analysisReferenceValue(n,chosen,'extraction'))}</textarea></label><label class="field"><span>文献数据计算</span><select data-nb="analysis.calculationId"><option value="">不计算 / 说明缺失前提</option>${formulas.map(f=>`<option value="${e(f.id)}" ${d.calculationId===f.id?'selected':''}>${e(f.title)}</option>`).join('')}</select></label>${result?`<p class="paper-calculation">${e(result.expression)}：${result.result===null?'不可计算':e(result.result)+' '+e(result.unit)}。${e(result.note)}（文献派生计算）</p>`:''}<label class="field"><span>解释与证据边界</span><textarea data-nb="analysis.interpretation" rows="3" maxlength="8000">${e(analysisReferenceValue(n,chosen,'interpretation'))}</textarea></label><button class="button secondary" type="submit">写入这项分析</button></form><p>已写入 ${n.analysis.entries.filter(x=>x.sourceId===source.source_id).length} 项；原文值不等于本次样品观测。</p><button class="button primary" data-action="nb-to-final">完成本篇，继续下一篇 →</button></section>`;
}
function summarizePaperEvidence(){
 const n=state.current.notebook,id=n.analysisDraft.evidenceId||document.querySelector('[data-paper-evidence]')?.value,x=literatureCatalog.evidence.find(row=>row.evidence_id===id);
 if(!x||x.source_id!==content.routes.find(r=>r.id===state.current.route)?.source_id)return;
 const records=x.dq_refs.map(id=>content.data_query.records.find(r=>r.id===id)).filter(Boolean);
 NB.saveAnalysisDraft(n,{evidenceId:id,extraction:`${x.evidence_id} · ${x.locator}。${records.map(r=>`${r.value}；${r.conditions}`).join(' ')}`,interpretation:`支持：${x.supports} 不可支持：${x.cannot_support}`});save();notebook?.refresh();
}
function planFromGroup(run,id){
 const g=content.notebook.condition_groups.find(x=>x.id===id&&x.route===run.route),record=content.data_query.records.find(x=>x.id===g?.recordId),v=record?.condition_group;if(!v)return null;
 const patch=Object.fromEntries(NB.PLAN_FIELDS.map(k=>[k,'']));
 Object.assign(patch,{conditionGroupId:id,volume:v.reaction_volume_ml!=null?String(v.reaction_volume_ml):run.route==='R3'?'unknown':'',concentration:v.substrate_mm!=null?String(v.substrate_mm):'',temperature:v.temperature_c!=null?String(v.temperature_c):'',ph:v.ph!=null?String(v.ph):run.route==='R3'?'unknown':'',duration:v.duration_min!=null?String(v.duration_min):'',samples:v.duration_min!=null?String(v.duration_min):'',scale:v.scale||'',feedSchedule:v.feedSchedule||'',buffer:v.buffer||'',strain:v.strain||'',sourceLocator:record.location||'',dmso:v.dmso||'',hypothesis:'核对这一路线的文献证据，考察所选体系能否得到目标产物。'});
 if(v.ugtActivity!=null)patch.ugtActivity=String(v.ugtActivity);if(v.susActivity!=null)patch.susActivity=String(v.susActivity);if(v.enzyme_activity_units_ml!=null)patch.enzymeActivity=String(v.enzyme_activity_units_ml*1000);
 if(run.route==='R2'&&id==='R2-STD'&&v.conflicts?.some(x=>x.field==='dmso'&&x.values.includes('5')))patch.dmso='5';
 const feed=/^quercetin_(\d+(?:_\d+)?)g_l_after_12h$/.exec(v.feedSchedule||'');if(feed)patch.concentration=feed[1].replace('_','.');
 return patch;
}
const paperReviews=new Map();
async function reviewPaperExcerpt(section,button){
 const run=state.current,n=run.notebook,entry=n.reading?.[section],excerpt=entry?.draft||'',revision=run.contextRevision,routeId=run.route;
 if(!excerpt.trim()){toast('先从左侧 PDF 复制一段原文。',true);return;}
 const status=document.querySelector(`[data-paper-review-status="${section}"]`),controller=new AbortController();paperReviews.get(section)?.abort();paperReviews.set(section,controller);button.disabled=true;if(status)status.textContent='正在核对原文与阅读任务…';
 const timeout=setTimeout(()=>controller.abort(),55000);
 try{
  const response=await fetch('./api/tutor',{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({kind:'paper_review',route:routeId,section,excerpt})}),data=await response.json();
  if(state.current!==run||run.notebook!==n||run.route!==routeId||run.contextRevision!==revision||n.reading[section].draft!==excerpt){if(status?.isConnected)status.textContent='摘录或路线已变化，这次结果未保存；仍可继续实验。';return;}
  if(!response.ok)throw Error(data.error||'AI 核对暂不可用；摘录已保留，可自行对照并继续实验。');
  if(data.mode!=='model'||!data.accepted){if(status)status.textContent=`可选核对未通过：${data.answer||'请回到 PDF 原文自行核对。'} 当前流程不受影响。`;return;}
  const source=content.sources.find(x=>x.source_id===data.source_id);if(!source||source.source_sha256!==data.source_sha256)throw Error('来源指纹未匹配，未保存这次核对结果。');
  NB.acceptPaperReview(n,section,data);save();notebook?.refresh();toast('已保存 AI 摘录核对记录；不影响方案与报告进度。');
 }catch(error){if(status)status.textContent=error.name==='AbortError'?'AI 核对请求已取消或超时；摘录已保留，可自行对照并继续实验。':error.message;}
 finally{clearTimeout(timeout);if(paperReviews.get(section)===controller)paperReviews.delete(section);if(button.isConnected)button.disabled=false;}
}
function notebookEntry(run){
 if(run.scoringVersion!=='notebook-100-v1')return legacyNotebookEntry();
 if(run.journeyVersion===1&&run.stage===4){const r=content.routes.find(x=>x.id===run.route);return `<section class="nb-entry"><span class="eyebrow">文献结果与分析</span><h1>回到这篇文献，整理实验结果</h1><p>在 PDF 旁找到结果和鉴定证据，回看原文中的结果与鉴定证据，再整理文献数据。操作台没有生成本次样品的实测结果。</p><button class="button primary" data-notebook="${e(r.source_id)}">继续阅读 ${e(content.sources.find(s=>s.source_id===r.source_id).label)} →</button></section>`;}
 if(developerMode&&run.stage===5)return `<section class="nb-entry"><span class="eyebrow">开发预览</span><h1>预览综合实验报告</h1><p>当前为临时预览，实验和文献记录仍以实际保存内容为准。</p><button class="button primary" data-notebook="report">打开综合实验报告 →</button></section>`;
 if(run.journeyVersion===1&&run.stage===5)return `<section class="nb-entry"><span class="eyebrow">三篇实验已完成</span><h1>比较三篇研究的结果</h1><p>查看报告中各篇的实验记录、文献数据和适用范围，再核对系统整理的比较与结论。</p><button class="button primary" data-notebook="report">打开综合实验报告 →</button></section>`;
 if(run.journeyVersion===1&&run.stage===0){
  return `<div class="task-view first-experiment"><section class="task-narrative nb-entry"><span class="eyebrow">Stage One · 文献探索</span><h1>从三篇研究开始</h1><p>围绕同一个目标，先比较三条路线，再逐篇完成阅读、方案核对和实验。三篇的记录会汇入同一份实验报告。</p><div class="actions preparation-entry"><button class="button primary" data-notebook="report">打开实验笔记本 →</button></div><section class="preparation-steps" aria-labelledby="preparation-title"><div><span class="eyebrow">开始之前</span><h2 id="preparation-title">这一阶段要做什么</h2></div><ol><li><strong>比较三条路线</strong><span>查看底物、催化方式和文献条件，选择任意一篇作为起点。</span></li><li><strong>阅读并核对实验原理</strong><span>打开论文并按阅读定位对照原文；记录摘录和使用 AI 辅助核对均为可选。</span></li><li><strong>阅读方法并确认方案</strong><span>随后可摘录方法并自愿使用 AI 核对；选择可演练的文献实验组，核对条件和对照。</span></li><li><strong>进入操作台</strong><span>确认计划后依次配制、设置设备和操作取样；之后回到文献页分析结果，再继续另外两篇。</span></li></ol></section><details class="preparation-example" open><summary>操作指导示例：从 Pei 2019 开始</summary><ol><li><strong>打开笔记本。</strong>点击上方“打开实验笔记本”，首先看到实验报告；左侧图标依次通往论文对照和三篇论文，悬停可查看名称。</li><li><strong>找到 Pei 2019。</strong>点击左侧 Pei 2019 图标。左侧为论文 PDF，右侧为阅读任务；如出现“选择这篇文献”，点击后开始本篇实验。可展开“论文简介与解读”了解研究思路。</li><li><strong>核对实验原理。</strong>根据右侧“实验原理”的阅读定位，在左侧 PDF 中选中并复制一段相关的连续原文，粘贴到对应输入框，可选点击“AI 核对这段摘录”，也可跳过。若需帮助，可点击“问 AI 如何查找”。</li><li><strong>核对实验方法。</strong>继续按“实验方案”的阅读定位查看方法原文，并据此选择文献实验组、核对条件和对照。摘录检查可随时跳过，不影响后续操作。</li><li><strong>确认实验方案。</strong>在“核对实验数据”中选择标注“可演练”的文献实验组，查看系统带入的条件、单位和取样时点，选择计划对照；核对后点击“确认计划，进入操作台”。</li><li><strong>完成本篇并继续。</strong>在操作台完成体系配制、设备设置、操作与取样；回到本篇文献页核对结果、整理文献数据并写入分析，再选择其余两篇。三篇均完成后，回到报告进行比较。</li></ol><p>以上仅为操作顺序示例，摘录应由你从论文中选择；三篇文献可按任意顺序完成。</p></details></section><aside class="task-rail first-experiment-guide"><span class="intro-guide-step">实验历程 · 01</span><h3>先读，再核对</h3><p>在文献中定位原理与方法并记录来源。摘录 AI 核对可选；每完成一篇，再继续探索另外两篇。</p></aside></div>`;
 }
 const final=run.analysisReviewed||!!run.notebook.finalSubmission;
 const body=`<section class="nb-entry"><h1>${final?'完成实验报告':'从文献到你的实验计划'}</h1><p>${final?'在实验笔记本的第一页续写讨论、结论与改进，提交同一份报告。':'打开实验笔记本的第一页填写七节预习报告。可切换到文献页核对原文，确认计划后进入操作台演练。'}</p><button class="button primary" data-notebook="report">${final?'续写实验报告':'填写预习报告'} →</button></section>`;
 return !final&&run.stage===0?`<div class="task-view first-experiment"><div class="task-narrative">${body}</div><aside class="task-rail first-experiment-guide"><span class="intro-guide-step">实验历程 · 01</span><h3>预习与路线</h3><p>从笔记本中的三篇文献开始，比较制备路线，记录思考并设计你的实验方案。</p></aside></div>`:body;
}

function notebookPlanSummary(run){
 return `<section class="nb-plan-summary"><h2>已确认的执行计划</h2><p>${e(run.notebook.confirmedVersion?.id||'待确认')} · ${e(run.plan.conditionGroupId)}</p><dl>${Object.entries(run.plan).filter(([,v])=>v).map(([k,v])=>`<div><dt>${e(k)}</dt><dd>${e(v)}</dd></div>`).join('')}</dl><p>${e(run.planEvidenceMatch?.summary||'')}</p><a class="button secondary" href="#/notebook">回笔记本修改条件与记录偏差</a></section>`;
}
function notebookChanged(run,oldRevision,beforeEdit=null){
 if(run.notebook.revision!==oldRevision){
  run.contextRevision++;run.completed=false;
  if(run.planConfirmed&&!run.notebook.confirmedVersion){
   state.records=[{...copy(beforeEdit||run),id:`${run.id}-before-edit-${Date.now()}`,savedAt:new Date().toISOString(),teacher_approved:false},...state.records].slice(0,12);
   run.planConfirmed=false;run.assemblyConfirmed=false;run.routeConfirmed=false;run.operation='idle';run.samples=[];run.analysisReviewed=false;delete run.benchV53;run.stage=0;
  }
  if(run.journeyVersion===1&&run.stage===5&&!journeyComplete(run)){run.stage=4;page={kind:'stage',stage:4};history.replaceState(history.state,'','#/stage/5');}
 }
 save();
}
document.addEventListener('input',event=>{
 const el=event.target,run=state.current,n=run.notebook,root=el.closest('#paper-notebook .notebook-paper')||el.closest('#notebook-page-report')||main;
 if(!root.contains(el))return;
 if(el.dataset.paperExcerpt){try{const previous=n.revision;NB.updateReadingDraft(n,el.dataset.paperExcerpt,el.value);notebookChanged(run,previous);const entry=n.reading[el.dataset.paperExcerpt],status=root.querySelector(`[data-paper-review-status="${el.dataset.paperExcerpt}"]`);if(status&&entry.review)status.textContent='此前的 AI 核对记录已保留；当前摘录变化不影响方案、分析或报告。';}catch(error){toast(error.message,true);}return;}
 if(el.hasAttribute('data-paper-evidence')){NB.saveAnalysisDraft(n,{evidenceId:el.value});save();notebook?.refresh();return;}
 if(el.matches('[data-nb-search]')){for(const d of root.querySelectorAll('details.nb-section'))d.hidden=!d.textContent.toLowerCase().includes(el.value.toLowerCase());return;}
 if(el.matches('[data-evidence-search]')){for(const b of root.querySelectorAll('[data-evidence-id]'))b.hidden=!b.textContent.toLowerCase().includes(el.value.toLowerCase());return;}
 if(!el.dataset.nb||run.scoringVersion!=='notebook-100-v1')return;
 const [group,key]=el.dataset.nb.split('.'),previous=n.revision,beforeEdit=run.planConfirmed&&['sections','sources','plan','inquiry','checks','calculation'].includes(group)?copy(run):null;
 try{
  const list=()=>[...root.querySelectorAll(`[data-nb="${el.dataset.nb}"]:checked`)].map(x=>x.value);
  if(group==='sections')NB.updateSection(n,key,{text:el.value});
  if(group==='reportInfo')NB.updateReportInfo(n,{[key]:el.value});
  if(group==='sources')NB.updateSection(n,key,{sourceIds:list()});
  if(group==='plan')NB.updatePlan(n,key==='conditionGroupId'&&run.journeyVersion===1&&el.value?(planFromGroup(run,el.value)||{[key]:el.value}):{[key]:el.value},root.querySelector('#nb-deviation')?.value||'');
  if(group==='inquiry')NB.updateInquiry(n,{[key]:el.value});
  if(group==='inquiryResponse')NB.updateInquiryResponse(n,el.value);
  if(group==='calculation')NB.updateCalculation(n,{[key]:el.value});
  if(group==='final')NB.updateFinal(n,{[key]:el.value});
  if(group==='analysis')NB.saveAnalysisDraft(n,{evidenceId:root.querySelector('#nb-analysis')?.dataset.evidence||n.analysisDraft.evidenceId,[key]:el.value});
  if(group==='checks')NB.updateChecks(n,{[key]:el.type==='checkbox'?key==='purposeProduct'?(el.checked?'isoquercitrin':''):list():el.value});
  notebookChanged(run,previous,beforeEdit);
  if(el.type!=='checkbox')for(const other of root.querySelectorAll(`[data-nb="${el.dataset.nb}"]`))if(other!==el){
    if(other.tagName==='SELECT'&&el.value&&![...other.options].some(option=>option.value===el.value))other.add(new Option(el.value,el.value));
    other.value=el.value;
  }
  if(group==='sections'){const summary=el.closest('details')?.querySelector('summary span');if(summary)summary.textContent=el.value.trim()?'已填写':'待填写';}
  if(group==='analysis'&&key==='calculationId')render();
  if(group==='plan'&&key==='conditionGroupId'&&run.journeyVersion===1)notebook?.refresh();
 }catch(error){if(group==='plan')el.value=n.plan[key];toast(error.message,true);}
});
const notebookComments=new Map();
async function requestNotebookComment(sectionId,button){
 const run=state.current,n=run.notebook,revision=n.revision;
 if(!n.sections[sectionId]?.text.trim()){toast('先填写本节内容，再请求批注。',true);return;}
 button.disabled=true;button.textContent='正在请求批注…';
 const aborter=new AbortController(),timeout=setTimeout(()=>aborter.abort(),55000);
 notebookComments.get(sectionId)?.abort();notebookComments.set(sectionId,aborter);const cancel=document.querySelector(`#notebook-page-report [data-nb-cancel="${sectionId}"]`);if(cancel)cancel.hidden=false;
 try{
  const response=await fetch('./api/tutor',{method:'POST',headers:{'Content-Type':'application/json'},signal:aborter.signal,body:JSON.stringify({kind:'notebook',section:sectionId,route:run.route,text:n.sections[sectionId].text+'\n本节结构化记录（学生填写）：'+JSON.stringify(sectionId==='conditions'?{plan:n.plan,calculation:n.calculation}:sectionId==='reactionSystem'?{group:n.plan.conditionGroupId,sourceLocator:n.plan.sourceLocator,originalUnits:n.plan.originalUnits}:sectionId==='questions'?n.inquiry:sectionId==='procedure'?{samples:n.plan.samples,control:n.plan.control,hypothesis:n.plan.hypothesis}:n.checks),sourceIds:n.sections[sectionId].sourceIds})});
  const data=await response.json();if(!response.ok||data.mode!=='model'||typeof data.answer!=='string')throw Error('批注服务暂不可用，正文已保留。');
  if(state.current!==run||run.notebook!==n||n.revision!==revision){toast('正文已修订，本次批注未关联新版本。');return;}
  NB.addAnnotation(n,{sectionId,annotationId:crypto.randomUUID(),text:data.answer});save();
  const host=document.querySelector(`#notebook-page-report [data-nb-annotation="${sectionId}"]`);if(host)host.innerHTML=`<p class="nb-annotation">${e(data.answer)}</p>`;
 }catch(error){toast(error.name==='AbortError'?'批注请求超时，正文已保留。':error.message,true);}
 finally{clearTimeout(timeout);if(notebookComments.get(sectionId)===aborter)notebookComments.delete(sectionId);if(cancel)cancel.hidden=true;button.disabled=false;button.textContent='请求本节批注';}
}
let notebookGrading=false,notebookGradeController=null;
async function gradeNotebook(){
 if(notebookGrading)return;
 const run=state.current,n=run.notebook,final=n.finalSubmission;
 if(!final)return;
 notebookGrading=true;toast('正在评价终稿，报告已保存；可继续查看。');
 try{
  for(const id of NB.SMART_TASK_IDS){
   if(n.aiGrades[id]?.revision===final.revision)continue;
   if(state.current!==run||run.notebook!==n||n.finalSubmission?.fingerprint!==final.fingerprint)return;
   const payload={kind:'notebook',route:run.route,section:'grade',taskId:id,reportFingerprint:final.fingerprint,text:notebookGradeText(n,id)};
   const aborter=new AbortController(),timeout=setTimeout(()=>aborter.abort(),55000);
   let data,response;notebookGradeController=aborter;
   try{response=await fetch('./api/tutor',{method:'POST',headers:{'Content-Type':'application/json'},signal:aborter.signal,body:JSON.stringify(payload)});data=await response.json();}finally{clearTimeout(timeout);}
   if(state.current!==run||run.notebook!==n||n.finalSubmission?.fingerprint!==final.fingerprint)return;
   if(!response.ok||data.mode!=='model'||!data.grading||data.reportFingerprint!==final.fingerprint)throw Error('智能评价暂未完成，保持待评分，可稍后重试。');
   NB.recordSmartGrade(n,id,data.grading);save();
  }
  toast('智能评价已完成，人工终评独立录入。');
 }catch(error){toast(error.name==='AbortError'?'智能评价超时，报告保持待评分。':error.message,true);}
 finally{notebookGrading=false;notebookGradeController=null;if(state.current===run)notebook?.refresh();}
}
function notebookGradeText(n,id){
 const text={
  '04':n.sections.comparison.text,
  '06':n.sections.principle.text+'\n'+n.sections.reactionSystem.text,
  '09':n.sections.questions.text+'\n'+JSON.stringify(n.inquiry),
  '12':n.sections.procedure.text+'\n'+JSON.stringify({samples:n.plan.samples,control:n.plan.control,hypothesis:n.plan.hypothesis}),
  '13':n.sections.procedure.text+'\n'+n.sections.conditions.text+'\n'+JSON.stringify({checks:n.checks,conditionGroupId:n.plan.conditionGroupId,sourceLocator:n.plan.sourceLocator,deviations:n.deviations}),
  '18':n.analysis.entries.map(x=>`${x.evidenceId} ${x.extraction} ${x.interpretation}`).join('\n'),
  '20':n.analysis.entries.map(x=>`${x.evidenceId} ${x.extraction} ${x.interpretation}`).join('\n')+'\n'+n.final.mechanism
 }[id];if(text.length>7500)throw Error('关联评价文本超出有界服务上限，请精简本目标的解释后重试；完整报告已保存。');return text;
}
function handleNotebookAction(action){
 const run=state.current,n=run.notebook;
 if(developerMode && ['nb-submit','nb-export-report','nb-print','nb-review-export','nb-grade'].includes(action)){toast('开发预览是临时副本，请关闭开发模式后提交或导出。',true);return;}
 if(action==='nb-upgrade'){const old=copy(run);state.records=[{...old,id:old.id+'-legacy-'+Date.now(),savedAt:new Date().toISOString(),teacher_approved:false},...state.records].slice(0,12);state.current=freshRun();state.current.paperNotes=copy(old.paperNotes||{});if(old.notebook?.reportInfo)state.current.notebook.reportInfo=copy(old.notebook.reportInfo);state.current.exploration={step:4,papers:[]};save();if(location.hash==='#/notebook'){render();notebook?.open('report');}else location.hash='/notebook';return;}
 if(action==='nb-resources'){notebook?.open('compare');return;}
 if(action==='intro-next'){const next=Math.min(3,(page.act||1)+1);run.exploration={...(run.exploration||{}),step:Math.max(introProgress(run).step,next)};save();location.hash=`/intro/${next}`;return;}
 if(action==='nb-export-report'){download('FlavoGlycoLab-实验报告.md',reportMarkdown(run,content),'text/markdown;charset=utf-8');return;}
 if(action==='nb-print'){document.querySelector('.nb-print-view')?.remove();const article=document.createElement('article');article.className='nb-print-view';article.innerHTML=reportPrintView(run,content);document.body.append(article);window.print();return;}
 if(action==='nb-grade-cancel'){notebookGradeController?.abort();return;}
 if(action==='nb-review-export'){download('FlavoGlycoLab-离线评阅包.json',JSON.stringify({...NB.notebookReviewPackage(n,run),scoring:scoreRun(run)},null,2),'application/json');return;}
 if(action==='nb-grade'){gradeNotebook();return;}
 guard(()=>{
  if(action==='nb-confirm'){confirmNotebookPlan(run,content);n.execution=null;notebook?.close();view='workbench';activeTask=null;page={kind:'stage',stage:run.stage};toast(run.planCapability==='instrument'?'预习版本已冻结，按计划开始实际器材演练。':'研究设想已保存，进入文献分析；该条件暂无器材执行映射。');}
  if(action==='nb-to-final'){
   const entries=n.analysis.entries,mainSource=content.routes.find(r=>r.id===run.route)?.source_id;
   const sourceOf=id=>literatureCatalog.evidence.find(x=>x.evidence_id===id)?.source_id;
   const own=entries.filter(x=>sourceOf(x.evidenceId)===mainSource);
   if(!own.some(x=>NB.IDENTIFICATION_EVIDENCE[run.route].includes(x.evidenceId)))throw Error('请先分析所选路线的标准品、色谱或质谱鉴定证据。');
   if(!own.some(x=>x.calculationVerified||/不可计算/.test(x.interpretation)))throw Error('请对所选路线完成一项有依据的计算，或说明当前指标不可计算及所缺前提。');
   if(run.journeyVersion===1){
    if(!NB.hasVerifiedAnalysisCalculation(n))throw Error('请选择已登记计算；无法计算时请说明真实缺失的前提。');
    if(run.operation!=='sampled')throw Error('请先完成本篇器材演练和取样。');
    run.analysisReviewed=true;
    if(journeyComplete(run)){run.stage=5;page={kind:'stage',stage:5};toast('三篇实验均已完成，可以比较结果。');}
    else{run.stage=4;page={kind:'stage',stage:4};toast('本篇已完成，请继续另外的文献实验。');}
    log(run,'完成本篇文献实验',run.route);return;
   }
   if(!['Pei2019','Zhang2015','Niu2024'].every(id=>entries.some(x=>sourceOf(x.evidenceId)===id&&literatureCatalog.evidence.find(e=>e.evidence_id===x.evidenceId)?.usage==='core')))throw Error('请各提取另外两条路线的一条核心证据，写入三路线比较。');
   run.analysisReviewed=true;run.stage=5;page={kind:'stage',stage:5};
  }
  if(action==='nb-submit'){
   if(run.operation!=='sampled'||!run.analysisReviewed)throw Error('请先完成器材演练和三路线文献分析。');
   if(run.journeyVersion===1&&(!journeyComplete(run)||!journeySourcesMatch(run)))throw Error('请先完成三篇文献实验，并核对各篇来源指纹。');
   n.execution={plan:copy(run.plan),bench:copy(run.benchV53),samples:copy(run.samples),observations:[],quantitative_result:null};
   if(run.journeyVersion===1){
    n.execution.journey=Object.fromEntries(['R1','R2','R3'].map(id=>{const s=journeyRoute(run,id);return [id,{plan:copy(s.plan),bench:copy(s.benchV53),samples:copy(s.samples),reading:copy(s.notebook.reading),analysis:copy(s.notebook.analysis.entries),confirmedFingerprint:s.notebook.confirmedVersion?.fingerprint||null}];}));
    n.execution.summaryKind='source_grounded_template';
    NB.updateFinal(n,{conclusion:'三项研究分别采用酶促糖基化、选择性水解和工程菌转化制备异槲皮苷。比较时应核对实验组、测量口径和证据局限；文献结果不代表本次样品实测。'});
   }
   NB.submitNotebook(n);run.completed=true;log(run,'提交综合实验报告',n.finalSubmission.fingerprint);
   state.records=[{...copy(run),id:`${run.id}-${n.finalSubmission.id}`,savedAt:new Date().toISOString(),teacher_approved:false},...state.records.filter(x=>x.id!==`${run.id}-${n.finalSubmission.id}`)].slice(0,12);
   toast('终稿已保存；评分可在后续完成。');
  }
 });
 if(action==='nb-to-final'&&run.journeyVersion===1&&run.analysisReviewed)notebook?.open(journeyComplete(run)?'report':content.routes.find(r=>r.id===run.route).source_id);
 else if(action==='nb-to-final'&&run.stage===5)notebook?.open('report');
 if(action==='nb-submit'&&n.finalSubmission&&run.journeyVersion!==1)gradeNotebook();
}
