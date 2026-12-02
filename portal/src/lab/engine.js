import {TASK_REFERENCES} from '../services/referenceAnswers.js';
import { createWorkspaceStore } from '../stores/workspace.js';
import {notebookView,notebookMarkdown,reportMarkdown,reportPrintView} from '@lab/experiment-notebook.js';
import * as NB from '@lab/notebook-state.js';
import {scoreRun} from '@lab/scoring.js';
import { taskScoreView } from '@lab/views/scoring.js';
import { hasBenchStage, benchSidebar, mountBenchSteps, benchWorkspace, mountBenchWorkspace, advanceBench, benchPlanValues } from '@lab/bench-workspace.js';
import { validBenchState } from '@lab/bench/state.js';
import { mountPaperNotebook } from '../notebook/controller.js';
import { mountRetroImport } from '@lab/retro-import.js';
import { escapeHTML as e } from '@lab/ui.js';
import { STORAGE_KEY, STAGES, freshRun, log, clearDownstream, selectRoute, journeyRoute, journeyRouteComplete, journeyComplete, confirmRoute, confirmNotebookPlan, addMaterial, confirmAssembly, confirmPlan, operate, canVisit, completeRun, exportPayload, markdownRecord, introProgress, answerIntroAct, recordIntroPaper, enterGuided, enterOpen, completeGuided, openWarnings, guidedPlanIssues, redoStageMode, copy } from '@lab/lab-state.js';
import { amountPreview } from '@lab/views/workbench.js';
import { draftLearning, checkLearning, isAdminPass, validAnswer } from '@lab/learning-state.js';
import { questProgress, canOpenTask, taskPassed } from '@lab/quest-state.js';
import { bindTaskNarrative, IDENTITY_MODELS, identityDetail } from '@lab/views/inquiry.js';
import { compute, CALC_WHITELIST, comparePlanToRecord } from '@lab/analysis-engine.js';
import { bindInquiryTools } from '@lab/views/inquiry-tools.js';
import { mountMolecule } from '@lab/molecule-viewer.js';
import { updateSiteNavigation, syncSidebarPanels, setBenchSidebarMode, bindReturnNavigation, pageHeader } from '@lab/components.js';
import { parsePage, pageAccess, resumePage, LAST_PAGE_KEY } from '@lab/navigation.js';
import { pageHost } from './pageHost.js';
import { analysisBlocks } from '../services/analysisBlocks.js';
import { tutor as tutorStore, tutorTouch } from '../stores/tutor.js';
import { dock } from '../stores/dock.js';
import { COURSE_TUTOR_SUGGESTION, INTRO_TITLES } from '../services/courseJourney.js';
import { evidence } from '../stores/evidence.js';

// TASK-124: 按需页面 chunk 在引擎求值时并行预加载，导航到达前通常已就绪；
// 未就绪时 pageHost.sync 返回 Promise，render() 将后渲染钩子门控到挂载之后。
pageHost.preload();
// The site chrome markup is rendered by Vue (SiteControls/WorkspaceMenu/
// SettingsDialog/HomeConfirmDialog); only the interaction bindings stay here.
bindSiteChrome();
function bindSiteChrome() {
  const menu = document.querySelector('#workspace-menu');
  const homeLink = document.querySelector('#nav-home');
  const moreBtn = document.querySelector('#workspace-more');
  const homeDialogEl = document.querySelector('#home-confirm-dialog');
  // The parity harness boots the engine without the site chrome; skip bindings.
  if (!menu || !homeLink || !moreBtn || !homeDialogEl) return;
  const home = homeLink, more = moreBtn, homeDialog = homeDialogEl;
  const dialog = document.querySelector('#settings-dialog');
  const opener = document.querySelector('#settings-button');
  home.addEventListener('click', event => {
    event.preventDefault();
    if (document.body.classList.contains('fg-learning-page') && document.body.classList.contains('fg-sidebar-collapsed')) {
      document.querySelector('[data-toggle-sidebar="bottom"]')?.click(); return;
    }
    if (!homeDialog.open) { homeDialog.returnValue = ''; homeDialog.showModal(); }
  });
  homeDialog.addEventListener('close', () => { if (homeDialog.returnValue === 'confirm') location.href = home.href; });
  const closeMenu = (restoreFocus = false) => { if (menu.matches(':popover-open')) menu.hidePopover(); if (restoreFocus) more.focus(); };
  menu.addEventListener('click', event => { if (event.target.closest('[role="menuitem"]')) closeMenu(true); }, true);
  if (opener && dialog) opener.onclick = () => { if (!dialog.open) dialog.showModal(); };
  menu.addEventListener('toggle', () => more.setAttribute('aria-expanded', String(menu.matches(':popover-open'))));
  more.addEventListener('keydown', event => {
    if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault(); if (!menu.matches(':popover-open')) menu.showPopover();
    const items = menu.querySelectorAll('[role="menuitem"]'); items[event.key === 'ArrowUp' ? items.length - 1 : 0]?.focus();
  });
  menu.addEventListener('keydown', event => {
    const items = [...menu.querySelectorAll('[role="menuitem"]')], index = items.indexOf(document.activeElement);
    if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
      event.preventDefault(); const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items[next].focus();
    } else if (event.key === 'Escape') { event.preventDefault(); closeMenu(true); }
    else if (event.key === 'Tab') { closeMenu(true); }
  });
  window.addEventListener('hashchange', () => closeMenu());
  document.addEventListener('click', event => {
    const toggle = event.target.closest('[data-toggle-sidebar]'); if (!toggle) return;
    if (!['quests', 'bottom'].includes(toggle.dataset.toggleSidebar)) return;
    setSidebarCollapsed(!document.body.classList.contains('fg-sidebar-collapsed'));
    syncSidebarPanels();
    if (innerWidth <= 760) {
      if (document.querySelector('.workspace')?.classList.contains('sidebar-collapsed')) window.scrollTo({ top: 0, behavior: 'instant' });
      else toggle.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  });
  if (dialog) dialog.addEventListener('click', event => { if (event.target.closest('[data-close-dialog]')) event.currentTarget.close(); }, true);
  updateSiteNavigation('home');
}

bindReturnNavigation();

const main = document.querySelector('#main-content'), benchSteps = document.querySelector('#bench-steps'), feedback = document.querySelector('#feedback');
const benchStepMenu = mountBenchSteps(benchSteps);
const question = document.querySelector('#question');
const evidenceDialog = document.querySelector('#evidence-dialog'), tutorPanel = document.querySelector('#tutor-panel'), tutorLauncher = document.querySelector('#tutor-launcher'), notebookLauncher = document.querySelector('#notebook-launcher');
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
const workspaceStore = createWorkspaceStore();
let state = workspaceStore.state, content, literatureCatalog, view = 'workbench', activeTask = null, selectedSample = '', compareId = '', toastTimer, runTimer, busy = false, modelConfigured = false, saveError = false, loadWarning = '', pendingRoute = null;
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
try { const stored = localStorage.getItem(STORAGE_KEY); if (stored) state = workspaceStore.hydrate(stored); } catch { loadWarning = '本机记录无法读取，已打开新的草稿；原存储未覆盖。请先导出备份或确认开始新实验。'; saveError = true; }
try { const prefs = JSON.parse(localStorage.getItem(PREFERENCES_KEY) || '{}'); if (typeof prefs.reducedMotion === 'boolean') reducedMotion = prefs.reducedMotion; } catch { }
document.documentElement.classList.toggle('reduce-motion', reducedMotion); const reduceMotionBox = document.querySelector('#reduce-motion'); if (reduceMotionBox) reduceMotionBox.checked = reducedMotion;
let notebook, benchController = null, benchLegacyVisible = false;
// Development browsing uses a disposable copy; the ordinary run is never overwritten.
let developerMode = false, normalState = null, normalLastPage = null;
const suggestions = ['读这三篇论文时，我先关注哪些内容？', '帮我检查当前路线需要哪些材料？', '我的假设和对照设计是否清楚？', '取样前我还应该核对什么？', '缺少哪些证据会影响定量分析？', '如何区分操作事实和未验证的结论？'];
function setSaveStatus(message, warning = false) {
  const saveStatusEl = document.querySelector('#save-status'); if (saveStatusEl) saveStatusEl.textContent = message;
  const homeStatus=document.querySelector('[data-home-save-status]');if(homeStatus){homeStatus.textContent=message;homeStatus.classList.toggle('warning',warning);}
  const more = document.querySelector('#workspace-more'); if (more) { more.classList.toggle('has-save-warning', warning); more.title = warning ? `更多 · ${message}` : '更多'; }
}
function save() {
  if (developerMode) { setSaveStatus('开发预览 · 不保存'); return; }
  if (activeRequest && (activeRequest.run !== state.current || activeRequest.revision !== (state.current.contextRevision ?? 0))) activeRequest.controller.abort();
  if (pendingEval && (pendingEval.sentRoute !== state.current.route || pendingEval.sentRevision !== (state.current.contextRevision ?? 0))) cancelEvaluation();
  state.updatedAt = new Date().toISOString();
  workspaceStore.notify();
  if (loadWarning) { setSaveStatus('原记录需处理', true); return; }
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); saveError = false; setSaveStatus('已保存于本机'); }
  catch { saveError = true; setSaveStatus('保存失败，请导出记录', true); }
}
function toast(message, error = false) { feedback.textContent = message; feedback.hidden = false; feedback.classList.toggle('error', error); clearTimeout(toastTimer); toastTimer = setTimeout(() => feedback.hidden = true, error ? 9000 : 4500); }
function guard(fn) { const oldStage = state.current.stage; try { fn(); if (oldStage !== state.current.stage) activeTask = null; save(); render(oldStage !== state.current.stage); } catch (err) { toast(err.message, true); } }
function refreshDocks() {
  main.querySelectorAll('[data-task-score]').forEach(el => { el.outerHTML = taskScoreView(state.current, el.dataset.taskScore); });
  dock.run = state.current; dock.content = content; dock.activeTask = activeTask; dock.developerMode = developerMode; dock.view = view; dock.revision++;
  const benchActive = view === 'workbench' && hasBenchStage(state.current)&&state.current.scoringVersion==='notebook-100-v1';
  setBenchSidebarMode(benchActive);
  benchStepMenu.close();
  dock.benchHtml = benchActive && benchLegacyVisible ? benchSidebar(state.current) : '';
  syncSidebarPanels();
  const reminder = main.querySelector('.stage-task-reminder p');
  if (reminder) { const p = questProgress(state.current, content); reminder.textContent = `${p.completed} / ${p.total} 项主线已核对 · ${p.allComplete ? '可以继续下一阶段' : '完成本阶段探究，再继续实验'}`; }
}
export function resetMoleculeView() { if (!molecule) return; molecule.reset(); }
export function selectIdentity(i) {
  if (!IDENTITY_MODELS[i]) return;
  molecule?.destroy(); molecule = null; highlighted = false;
  const viewer = main.querySelector('#molecule-viewer'); if (!viewer) return;
  viewer.dataset.moleculeId = IDENTITY_MODELS[i];
  viewer.closest('.molecule-stage')?.querySelector('.structure-source')?.remove();
  attachMolecule(++renderVersion);
}
async function attachMolecule(version) {
  const element = main.querySelector('#molecule-viewer'); if (!element) return;
  const moleculeId = element.dataset.moleculeId || 'isoquercitrin';
  try {
    const next = await mountMolecule(element, { reducedMotion, moleculeId }); if (version !== renderVersion || !element.isConnected) { next.destroy(); return; } molecule = next;
    element.closest('.molecule-stage').querySelector('.structure-source')?.remove();
    const highlight = element.closest('.molecule-stage').querySelector('[data-molecule="highlight"]');
    if (highlight) { highlight.disabled = next.data?.atom_groups.sugar.length === 0; highlight.setAttribute('aria-pressed', 'false'); }
    const inlineSource = view === 'home';
    const source = document.createElement(inlineSource ? 'div' : 'details'); source.className = 'structure-source';
    const label = document.createElement(inlineSource ? 'p' : 'summary'); label.textContent = '结构来源与 SMILES'; source.append(label);
    if (next.data) { const link = document.createElement('a'); link.href = next.data.source_url; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = [next.data.source_id, next.data.crosscheck_id].filter(Boolean).join(' · '); source.append(link); const code = document.createElement('code'); code.textContent = next.data.smiles; source.append(code); }
    const sourceHost = main.querySelector('#identity-detail [data-structure-source]') || main.querySelector('#identity-detail') || element.closest('.molecule-stage');
    sourceHost.append(source);
  } catch { toast('三维结构暂不可用，可继续查看案例与身份说明。', true); }
}
// TASK-086 SEAM: which Vue page (if any) owns #main-content for this render.
// Must mirror the legacy dispatch chain order in render() exactly.
function pageKey() {
  const run = state.current;
  if (view === 'course') return 'course';
  if (page.kind === 'intro' && view === 'workbench') return 'intro';
  if (view === 'home' || view === 'papers' || view === 'records' || view === 'notebook' || view === 'locked' || view === 'unknown') return view;
  if (view === 'workbench' && run.scoringVersion === 'practice-100-v1') return 'practice';
  if (view !== 'workbench' || run.scoringVersion !== 'notebook-100-v1') return '';
  if (page.kind === 'intro') return hasBenchStage(run) ? 'bench' : 'intro';
  if (hasBenchStage(run)) return 'bench';
  if (run.stage === 4 && run.journeyVersion !== 1) return 'analysis';
  if (run.stage === 0) return 'routeSelect';
  return activeTask ? 'task' : 'stage';
}
function render(moveFocus = false) {
  if (!content) return;
  introAssemblyCleanup?.();introAssemblyCleanup=null;finishIntroAnimation=null;
  notebookLauncher.classList.remove('intro-dock-arrived');tutorLauncher.classList.remove('intro-dock-arrived');
  const draftKey = main.dataset.analysisDraftKey;
  if (draftKey) { analysisSamplesOpen = main.querySelector('.analysis-samples')?.open ?? false; const drafts = {}; main.querySelectorAll('[data-ref-record] textarea,#boundary-note').forEach(el => drafts[el.closest('[data-ref-record]')?.dataset.refRecord || 'boundary'] = el.value); analysisDrafts.set(draftKey, drafts); if (analysisDrafts.size > 24) analysisDrafts.delete(analysisDrafts.keys().next().value); }

  const run = state.current;
  document.body.classList.toggle('fg-homepage',view==='home');
  if (view === 'home' && !tutorPanel.hidden) toggleTutor(false);
  const courseShell = ['home', 'intro', 'course'].includes(page.kind);
  dock.page = page; dock.courseShell = courseShell;
  document.body.classList.toggle('fg-course-shell', courseShell);
  if(run.scoringVersion==='notebook-100-v1')activeTask=null;
  if (activeTask && ((!developerMode && !canOpenTask(run, content, activeTask)) || !content.learning.steps.some(t => t.id === activeTask && t.stage === run.stage))) activeTask = null;
  molecule?.destroy(); molecule = null; highlighted = false; const version = ++renderVersion;
  refreshDocks();
  // TASK-086 SEAM: views migrated to Vue SFCs render through the page host;
  // the rebuild below mirrors the legacy `main.innerHTML = ...` replacement.
  // Dispatch keys: top-level views use their own name; workbench sub-views use
  // the pageKey() scheme. Unmigrated keys fall through to the legacy chain.
  const key = pageKey();
  benchLegacyVisible = false;
  dock.benchHtml = '';
  const mountBench = host => { benchController = mountBenchWorkspace(host, run, {
    panel: activeTask ? 'learning' : 'equipment', reducedMotion, plan:run.scoringVersion==='notebook-100-v1'?run.plan:null,
    onChange(snapshot) { if (version !== renderVersion || state.current !== run) return; if (!validBenchState(snapshot, run.route)) { toast('操作台记录校验未通过，未保存。', true); return; } const changed = JSON.stringify(run.benchV53?.logs.at(-1)) !== JSON.stringify(snapshot.logs.at(-1)); run.benchV53 = snapshot; if (changed) {run.contextRevision++;if(run.journeyVersion===1&&run.analysisReviewed){run.analysisReviewed=false;run.completed=false;}if(run.scoringVersion==='notebook-100-v1'&&run.notebook.finalSubmission){run.notebook.finalSubmission=null;run.notebook.aiGrades={};run.notebook.manualReviews.forEach(r=>r.active=false);run.completed=false;}} save(); refreshDocks(); },
    onLearning() { openTask(activeTask || main.querySelector('.bench-lesson [data-learning-card]').dataset.learningCard); }
  }); };
  const routingNow = routing;
  const ready = pageHost.sync(main, key || view, { state, compareId, content, page, activeTask, developerMode, selectedSample, literatureCatalog, introRetry, replayIntro, view, blockedReason, resume: resumePage(lastPage, run, content), onPaperOpen: id => { openPaper = id; renderTutor(); }, onSelectRecord: id => { compareId = id; render(); }, onLearningSubmit: form => submitLearning(form), onLearningInput: el => handleLearningInput(el), onIdentitySelect: selectIdentity, onChooseRoute: chooseRoute, onAskTaskTutor: askTaskTutor, onCompare: comparePapers, onAcceptScore: acceptScore, onStageWorkspace: goStageWorkspace, onNotebookToFinal: notebookToFinal, onIntroEnter: () => enterFromIntro(), onIntroNext: introNext, onIntroAdvance: introAdvance, onBeginQuest: beginQuest, onRecordCase: recordCase, onNotebookTab: openNotebookTab, onNewExperiment: () => { location.hash='/experiments'; }, onExportJson: exportRecordJson, onExportMd: exportRecordMd, onWorkbench: goWorkbench, onBenchContinue: benchContinue, onUpgradeLegacy: upgradeLegacyNotebook, onHomeSettings: () => document.querySelector('#settings-dialog')?.showModal(), onResetMolecule: resetMoleculeView, onRetroPapers: showRetroPapers, onRetroExport: exportRetroPacket, onEvidenceSelect: id => { NB.saveAnalysisDraft(state.current.notebook, { evidenceId: id }); save(); render(); }, onBenchMode: visible => { benchLegacyVisible = visible; refreshDocks(); }, onBenchMount: mountBench, onBenchUnmount: () => { benchController?.destroy(); benchController = null; }, onCompareTab: tab => { history.pushState({ fgNavigation: true }, '', `#/papers?stage=${page.stage}${tab === 'analysis' ? '&tab=analysis' : ''}`); route(true); }, showRetro: Boolean(run.retroImport && (view === 'workbench' || view === 'notebook')) });
  // TASK-124: 页面 chunk 未就绪时 sync 返回 Promise；后渲染钩子推迟到挂载后执行，
  // 已就绪页面仍同步执行（ready===true），保持既有钩子时序。
  const finishRender = () => {
  if(view==='home'){const homeStatus=main.querySelector('[data-home-save-status]');const saveStatusNow=document.querySelector('#save-status');if(homeStatus&&saveStatusNow){homeStatus.textContent=saveStatusNow.textContent;homeStatus.classList.toggle('warning',Boolean(loadWarning||saveError))}}
  if (view === 'workbench') {
    const path = run.scoringVersion==='notebook-100-v1'&&page.kind==='intro'?`/intro/${page.act}`:activeTask ? `/task/${activeTask}` : run.stage === 0 && main.querySelector('.exploration-scene') ? `/intro/${introShowAct ?? (page.kind === 'intro' ? page.act : Math.min(introProgress(run).step, 3))}` : `/stage/${run.stage + 1}`;
    if (location.hash !== `#${path}`) {
      if (routingNow) history.replaceState(history.state, '', `#${path}`);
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
  setIntroLaunchersLocked(introLocked && !courseShell);
  if(introLocked && !courseShell && !tutorPanel.hidden)toggleTutor(false);
  workspace.classList.toggle('has-integrated-bench', learning && hasBenchStage(run)&&run.scoringVersion==='notebook-100-v1');
  workspace.classList.toggle('fg-wide-page', !learning && !courseShell);
  workspace.classList.toggle('fg-reading-page', view === 'home' && !courseShell);
  document.querySelector('.left-dock').hidden = !courseShell && (!learning || introducing);
  main.dataset.page = page.kind;
  // TASK-026: 评价在途时禁用该任务提交按钮，防止双击重复评价。
  if (pendingEval && pendingEval.taskId === activeTask) { const submit = main.querySelector('.learning-form button[type="submit"]'); if (submit) submit.disabled = true; }
  updateSiteNavigation(view === 'workbench' && !courseShell ? 'bench' : view);
  document.title = `FlavoGlycoLab · ${{ home: '实验总览', records: '实验记录', papers: '论文对照', locked: '尚未解锁', unknown: '页面未找到' }[view] || `${STAGES[run.stage]}${activeTask ? ` · 任务 ${activeTask}` : ''}`}`;
  renderTutor(); attachMolecule(version);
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
  if (key !== 'task') bindTaskNarrative(main, main.querySelector('.bench-lesson [data-learning-card]')?.dataset.learningCard); // TASK-026: 叙事区分页纯 DOM 绑定，不参与 render()。
  alignTutorLauncher();
  if(introducing && page.act===3)startIntroAssembly(version);
  localizeValidation();
  notebook?.refresh();
  if (moveFocus && !document.querySelector('#paper-notebook[open]')) { main.scrollTo(0, 0); main.focus({ preventScroll: true }); if (innerWidth <= 620) window.scrollTo({ top: 0, behavior: 'instant' }); }
  };
  if (ready === true) finishRender();
  else ready.then(ok => { if (ok && version === renderVersion) finishRender(); });
}
function setIntroLaunchersLocked(locked){
  notebookLauncher.setAttribute('aria-controls', dock.courseShell ? 'course-notebook' : 'paper-notebook');
  for(const [button,label] of [[notebookLauncher,dock.courseShell ? '实验记录本' : '实验笔记本'],[tutorLauncher,'AI 实验导师']]){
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
    if(status)status.textContent='可从右下角打开文献和 AI 导师，或继续选择实验任务。';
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
export function enterFromIntro(openNotebook=false,openTutor=false){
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
function renderTutor() {
  tutorStore.run = state.current; tutorStore.content = content; tutorStore.openPaper = openPaper; tutorStore.activeTask = activeTask; tutorStore.analyzeMode = analyzeMode; tutorStore.revision++;
}
function route(moveFocus = true) {
  if (!content) return;
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close('cancel');
  page = parsePage(location.hash);
  const currentEntry = { papers: 'literature', records: 'history', notebook: 'tasks&notebook=1',
    stage: 'tasks', task: 'tasks', 'intro-legacy': 'tasks', resume: 'tasks' }[page.kind];
  if (currentEntry) {
    history.replaceState(history.state, '', `#/experiments?view=${currentEntry}`);
    route(moveFocus);
    return;
  }
  if (page.kind === 'redirect') {
    if (page.target.startsWith('./')) { location.replace(page.target); return; }
    history.replaceState(history.state, '', `#${page.target}`); route(moveFocus); return;
  }
  const access = pageAccess(page, state.current, content, developerMode);
  activeTask = null; introShowAct = null; replayIntro = false;
  if (!access.allowed) { view = page.kind === 'unknown' ? 'unknown' : 'locked'; blockedReason = access.reason; }
  else if (['home', 'records', 'papers','notebook','course'].includes(page.kind)) view = page.kind;
  else {
    view = 'workbench';
    const stage = page.kind === 'intro' ? 0 : access.stage;
    if (stage < 3 && state.current.operation === 'running') { clearTimeout(runTimer); state.current.operation = 'mixed'; log(state.current, '中断流程演练', '返回上游步骤'); }
    if (developerMode && stage > 0 && !state.current.route) selectRoute(state.current, 'R1');
    const changed = page.kind !== 'intro' && state.current.stage !== stage;
    if (changed) state.current.stage = stage;
    activeTask = page.kind === 'task' ? page.id : null;
    if (page.kind === 'intro') introShowAct = page.act;
    if (changed) save();
  }
  routing = true; render(moveFocus); routing = false;
  if(view==='notebook')notebook?.open('report');
  if (view === 'course' && new URLSearchParams(page.path.split('?')[1]).has('notebook')) {
    const url = new URL(location.href);
    const params = new URLSearchParams(page.path.split('?')[1]);
    params.delete('notebook');
    url.hash = '/experiments?' + params;
    history.replaceState(history.state, '', url);
    dock.notebookOpen = true;
  }
}
function goStage(stage) {
  if (!developerMode && !canVisit(state.current, stage)) throw Error('请先完成前面的必要操作。');
  if (!developerMode && state.current.scoringVersion!=='notebook-100-v1' && stage > state.current.stage && Array.from({ length: stage }, (_, i) => i).some(i => !questProgress(state.current, content, i).allComplete)) throw Error('请先完成前面阶段的主线探究。');
  if (stage < 3 && state.current.operation === 'running') { clearTimeout(runTimer); state.current.operation = 'mixed'; log(state.current, '中断流程演练', '返回上游步骤'); }
  if (developerMode && stage > 0 && !state.current.route) selectRoute(state.current, 'R1');
  state.current.stage = stage; replayIntro = false; activeTask = null; introShowAct = null; view = 'workbench'; page = { kind: 'stage', stage }; save(); render(true);
}
function openTask(id) { if (!developerMode && !introProgress(state.current).complete) throw Error('先完成导入三步，再开始主线探究。'); if (!developerMode && !canOpenTask(state.current, content, id)) throw Error('先完成当前任务，再继续下一项。'); activeTask = id; view = 'workbench'; introShowAct = null; page = { kind: 'task', id }; render(true); }
export function beginQuest() { replayIntro = false; const progress = questProgress(state.current, content), active = progress.tasks.find(t => t.id === activeTask); openTask(active && !taskPassed(state.current, active) ? active.id : progress.currentId || progress.tasks[0]?.id); }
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
export function submitLearning(form) {
  const run = state.current;
  const id = form.dataset.learningId;
  try {
    if (!canOpenTask(run, content, id)) throw Error('请先核对前面的任务。');
    const task = content.learning.steps.find(t => t.id === id), fields = collect(form);
    const override = isAdminPass(fields.note);
    if (pendingEval?.taskId === id) cancelEvaluation();
    if (id === '04' && !run.route) { main.querySelector('[data-route-choice]')?.focus(); throw Error('请先选择规划路线，再填写选择依据。'); }
    draftLearning(run, id, 'note', fields.note || ''); if (task.choices.length) draftLearning(run, id, 'choice', fields.choice || '');
    const entry=run.learning.entries[id],assisted=entry.referenceAssisted||form.dataset.referenceExample||fields.note===TASK_REFERENCES[id];
    const priorIndependent=run.learning.independent[id];
    checkLearning(run, task);
    if(assisted){entry.referenceAssisted=true;entry.answerSource='editable_teaching_reference';if(priorIndependent===undefined)delete run.learning.independent[id];else run.learning.independent[id]=priorIndependent;}

    if (override) log(run, '通行词放行', `任务${id} · admin_override`);
    if (id === '04') run.reason = run.learning.entries[id].note;
    log(run, '核对主线任务', `${id} ${task.title}；${taskPassed(run, task) ? task.choices.length ? '自查通过' : '思考已记录' : '需重新核对'}`);
    save();
    if (!override) maybeEvaluate(run, id, task); else render();
    const result = main.querySelector('.eval-panel,.learning-feedback'); if (result) { result.tabIndex = -1; result.focus({ preventScroll: true }); result.scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'instant' : 'smooth' }); } // 通行词在所有模型/评价状态下优先放行。
  } catch (err) { toast(err.message, true); }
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
  if (form.classList.contains('learning-form')) { submitLearning(form); return; }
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
  const form = event.target.closest('.material-form');
  if (form) { form.classList.remove('added'); form.querySelector('button').textContent = '加入体系'; form.querySelector('button').disabled = !event.target.value; form.querySelector('.material-status').textContent = event.target.value ? '已选择，点击旁边按钮加入体系' : '请选择材料'; }
});
export function handleLearningInput(el) {
  const run = state.current, form = el.closest('.learning-form');
  syncAnswerValidity(el);
  try {
    invalidateAfterTaskEdit(); draftLearning(run, form.dataset.learningId, el.name, el.value); if(form.dataset.referenceExample){run.learning.entries[form.dataset.learningId].referenceAssisted=true;run.learning.entries[form.dataset.learningId].referenceTouched=true;} save(); refreshDocks();
    const submit = form.querySelector('button[type="submit"]'); submit.disabled = false; submit.removeAttribute('aria-busy'); submit.textContent = '提交并自查';
    form.setAttribute('aria-busy', 'false');
    main.querySelectorAll('.learning-status').forEach(el => el.textContent = saveError ? '保存失败，请导出记录' : `任务 ${form.dataset.learningId} · 草稿已保存`);
    main.querySelector('.eval-panel')?.remove(); main.querySelector('.learning-feedback')?.remove();
    // Editing a checked answer revokes the old forward affordance immediately.
    main.querySelector('.task-actions button[data-task],.task-actions button[data-action="stage-workspace"]')?.remove();
  } catch (err) { toast(err.message, true); }
}
main.addEventListener('input', event => {
  const el = event.target, run = state.current, form = el.closest('.learning-form');
  if (form) { handleLearningInput(el); return; }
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
function showEvidence(id = null) {
  evidence.run = state.current; evidence.content = content; evidence.tab = id === 'analysis' ? 'analysis' : null; evidence.onPaperOpen = pid => { openPaper = pid; renderTutor(); }; evidence.open = true;
  if (!evidenceDialog.open) evidenceDialog.showModal();
}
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
export function chooseRoute(id) {
  if(state.current.journeyVersion===1){applyRoute(id);return;}
  if (id === state.current.route) { state.current.exploration = { ...(state.current.exploration || {}), revealed: true, routeChosen: true }; evidenceDialog.close(); save(); render(); toast('已确认这条规划路线。'); return; }
  if (state.current.routeConfirmed || state.current.stage > 0) { pendingRoute = id; evidenceDialog.close(); document.querySelector('#route-change-dialog').showModal(); }
  else applyRoute(id);
}
export function askTaskTutor(id) {
  const task = content.learning.steps.find(t => t.id === id);
  question.value = `我在做任务${id}「${task?.title || ''}」（${state.current.route}）：${task?.coach_question || task?.prompt || ''}\n我的当前想法：${state.current.learning.entries[id]?.note || '尚未填写'} `.slice(0, 2000); toggleTutor(true);
}
export function acceptScore(id) {
  const entry = state.current.learning.entries[id];
  if (entry?.status !== 'recorded') return;
  guard(() => { entry.scoreAccepted = true; log(state.current, '保留本次作答', `任务${id}；保留实际得分或待评分状态。`); });
}
export function comparePapers() { showEvidence(); }
export function goStageWorkspace() {
  replayIntro = false; activeTask = null; view = 'workbench'; introShowAct = null; page = { kind: 'stage', stage: state.current.stage }; render(true);
}
export function openNotebookTab(id) { if(!notebookLauncher.disabled) notebook?.open(id); }
export function exportReport() { download('FlavoGlycoLab-实验报告.md', reportMarkdown(state.current, content), 'text/markdown;charset=utf-8'); }
export function printReport() {
  document.querySelector('.nb-print-view')?.remove(); const article = document.createElement('article'); article.className = 'nb-print-view'; article.innerHTML = reportPrintView(state.current, content); document.body.append(article); window.print();
}
export function submitNotebookReport() { handleNotebookAction('nb-submit'); }
export function notebookToFinal() { handleNotebookAction('nb-to-final'); }
export function introAdvance() { introShowAct = Math.min(introProgress(state.current).step, 3); page = { kind: 'intro', act: introShowAct }; render(true); }
export function introNext() { handleNotebookAction('intro-next'); }
export function recordCase(routeId) {
  if (view === 'workbench' && state.current.stage === 0 && !activeTask) { recordIntroPaper(state.current, routeId); save(); }
  showEvidence(routeId);
}
export function startPaperExperiment(routeId) {
  const source = content.routes.find(r => r.id === routeId)?.source_id;
  applyRoute(routeId);
  if (source) notebook?.open(source);
}
export function askPaperHint(section) {
  const r = content.routes.find(x => x.id === state.current.route);
  openPaper = r?.source_id; tutorRole = 'literature_analyst';
  question.value = `我正在阅读${r?.name || '当前文献'}。请提示我从哪里寻找${{principle:'实验原理',scheme:'实验方法与步骤',results:'产物鉴定和实验结果'}[section]}的原文，不要替我编造内容。`;
  toggleTutor(true); renderTutor();
}
export function showRetroPapers() { showEvidence(); }
export function exportRetroPacket() { const value = state.current.retroImport; if (validImportRecord(value)) download('FlavoRetro-handoff.json', JSON.stringify(value.packet, null, 2), 'application/json'); }
export function exportRecordJson() { const payload = exportPayload(state); if (loadWarning) { try { payload.unreadableLocalBackup = localStorage.getItem(STORAGE_KEY); } catch { } } download('FlavoGlycoLab-实验记录.json', JSON.stringify(payload, null, 2), 'application/json'); }
export function exportRecordMd() { download('FlavoGlycoLab-实验记录.md', markdownRecord(state.current), 'text/markdown;charset=utf-8'); }
export function goWorkbench() { guard(() => { view = 'workbench'; activeTask = null; page = { kind: 'stage', stage: state.current.stage }; }); }
export function benchContinue() {
  if (developerMode) { goStage(Math.min(4, state.current.stage + 1)); return; }
  if (!requireQuests()) return;
  if (state.current.stage === 2) { if (state.current.scoringVersion === 'notebook-100-v1') { guard(() => state.current.stage = 3); return; } benchController?.showPanel('plan'); return; }
  const run = state.current; guard(() => advanceBench(run));
  if (run.journeyVersion === 1 && run.stage === 4 && run.operation === 'sampled') notebook?.open(content.routes.find(r => r.id === run.route).source_id);
}
export function upgradeLegacyNotebook() { handleNotebookAction('nb-upgrade'); }
// Keep the fixed tutor in the top layer and inside the active modal's focus scope.
function syncTutorLayer() {
  const modal = [...document.querySelectorAll('dialog[open]')].findLast(dialog => dialog.matches(':modal'));
  const parent = modal || document.body;
  if(feedback.parentElement!==parent)parent.append(feedback);
  for (const element of [tutorLauncher, tutorPanel]) {
    if (element.parentElement !== parent) { element.hidePopover(); parent.append(element); }
    if (!element.hidden && !element.matches(':popover-open')) element.showPopover();
  }
}
const tutorLayerObserver = new MutationObserver(syncTutorLayer);
for (const dialog of document.querySelectorAll('dialog')) tutorLayerObserver.observe(dialog, { attributes: true, attributeFilter: ['open'] });
syncTutorLayer();
function toggleTutor(open) {
  if (!open) tutorPanel.hidePopover();
  tutorPanel.hidden = !open; tutorLauncher.setAttribute('aria-expanded', String(open));
  syncTutorLayer();
  if (open) { renderTutor(); question.focus(); }
  else tutorLauncher.focus();
}
tutorPanel.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); toggleTutor(false); } });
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
  if (el.dataset.compareRoute) { showEvidence(el.dataset.compareRoute === 'all' ? null : el.dataset.compareRoute); return; }
  if (el.dataset.chooseRoute) { chooseRoute(el.dataset.chooseRoute); return; }
  if (el.dataset.molecule) { if (!molecule) return; if (el.dataset.molecule === 'reset') { molecule.reset(); highlighted = false; } else { highlighted = !highlighted; molecule.highlight(highlighted ? 'sugar' : null); } const button = main.querySelector('[data-molecule="highlight"]'); button?.setAttribute('aria-pressed', String(highlighted)); if (button) button.textContent = highlighted ? '糖基已高亮 · 取消' : '聚焦糖基'; return; }
  if (el.dataset.identity != null) {
    const i = Number(el.dataset.identity); if (!IDENTITY_MODELS[i]) return;
    main.querySelectorAll('[data-identity]').forEach(b => { b.classList.toggle('active', b === el); b.setAttribute('aria-pressed', String(b === el)); });
    main.querySelector('#identity-detail').innerHTML = identityDetail(content, i);
    selectIdentity(i); return;
  }
  if (el.dataset.benchLocate) { benchController?.select(el.dataset.benchLocate); return; }
  if (el.dataset.stage != null) { notebook?.close(); guard(() => goStage(Number(el.dataset.stage))); return; }
  if (el.dataset.remove) { guard(() => { clearDownstream(state.current, 1); delete state.current.materials[el.dataset.remove]; log(state.current, '移除材料', el.dataset.remove); }); return; }
  if (el.dataset.operate) { guard(() => { const run = state.current; operate(run, el.dataset.operate); if (el.dataset.operate === 'start') { clearTimeout(runTimer); runTimer = setTimeout(() => { if (state.current === run && run.operation === 'running') { operate(run, 'finish'); save(); render(); toast('流程演练就绪，可以建立取样记录。'); } }, 2200); } }); return; }
  if (el.dataset.sample) { selectedSample = el.dataset.sample; render(); return; }
  const action = el.dataset.action; if (!action) return;
  if (developerMode && ['export-json','export-md'].includes(action)) { toast('开发预览是临时副本，请关闭开发模式后导出真实记录。', true); return; }
  if (action === 'new') { location.hash='/experiments'; return; }
  if (action === 'home-settings') { document.querySelector('#settings-dialog')?.showModal(); return; }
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
    document.querySelector('#settings-dialog')?.close();
    if (location.hash === '#/intro/1') route(true);
    else location.hash = '/intro/1';
    return;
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
document.querySelector('#confirm-dialog').addEventListener('close', event => { if (event.target.returnValue !== 'confirm') return; clearTimeout(runTimer); if (!developerMode) loadWarning = ''; state.current = freshRun(); selectedSample = ''; activeTask = null; openPaper = null; introRetry = {}; introShowAct = 1; view = 'workbench'; page = { kind: 'intro', act: 1 }; tutorStore.error = ''; save(); render(true); toast('新实验已就绪，历史练习仍保留。'); });
evidenceDialog.addEventListener('close', () => {
  evidence.open = false; evidence.run = null;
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
notebookLauncher.addEventListener('click', event => {
  if (!dock.courseShell) return;
  event.stopImmediatePropagation();
  dock.notebookOpen = true;
}, {capture:true});
tutorLauncher.addEventListener('click', () => toggleTutor(tutorPanel.hidden)); document.querySelector('#close-tutor').addEventListener('click', () => toggleTutor(false));
document.querySelector('#developer-mode')?.addEventListener('change', event => {
  const enabled = event.target.checked;
  if (enabled === developerMode) return;
  activeRequest?.controller.abort(); cancelEvaluation(); clearTimeout(runTimer);
  for (const controller of paperReviews.values()) controller.abort();
  for (const controller of notebookComments.values()) controller.abort();
  notebookGradeController?.abort();
  if (enabled) { normalState = state; normalLastPage = lastPage; state = workspaceStore.replace(copy(state)); developerMode = true; }
  else { developerMode = false; state = workspaceStore.replace(normalState); lastPage = normalLastPage; normalState = null; normalLastPage = null; }
  activeTask = null; introShowAct = null; replayIntro = false;
  document.querySelector('#settings-dialog')?.close();
  view = 'home'; page = {kind:'home',path:'/home'};
  history.replaceState(history.state, '', '#/home');
  setSaveStatus(enabled ? '开发预览 · 不保存' : '已恢复本机记录');
  render(true);
  toast(enabled ? '开发预览已开启：阶段可直接访问，预览操作不会保存。' : '开发预览已关闭，恢复原实验记录。');
});
document.querySelector('#reduce-motion')?.addEventListener('change', event => { reducedMotion = event.target.checked; document.documentElement.classList.toggle('reduce-motion', reducedMotion); if(reducedMotion)finishIntroAnimation?.(); try { localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ reducedMotion })); } catch { toast('偏好未能保存，本次设置仍然有效。', true); } });
systemMotionPreference.addEventListener('change',event=>{if(event.matches)finishIntroAnimation?.();});
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !tutorPanel.hidden && !document.querySelector('dialog[open]')) { toggleTutor(false); event.preventDefault(); } });
document.querySelector('#suggest-question').addEventListener('click', () => { question.value = dock.courseShell ? COURSE_TUTOR_SUGGESTION : suggestions[state.current.stage]; question.focus(); });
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
  const analyze = analyzeMode && !dock.courseShell; analyzeMode = false; // TASK-027 L03: 一次性解析模式，发送后即复位。
  if (!modelConfigured) { tutorStore.error = '模型服务尚未就绪，请稍后刷新重试。实验台仍可继续操作。'; return; }
  busy = true; tutorStore.busy = true; tutorStore.error = analyze ? '解析员正在按四分区组织证据…' : '导师正在结合当前方案思考…';
  const run = state.current, sentRoute = run.route, sentStage = run.stage, sentRevision = run.contextRevision ?? 0;
  run.aiRequested = true;
  const course = dock.courseShell ? dock.course : null;
  const courseLabel = dock.courseShell ? (course?.title || INTRO_TITLES[dock.page?.act - 1] || '课程总览') : '';
  const context = courseLabel ? {
    courseTitle: courseLabel, stage: course?.stage ?? 0, operation: [courseLabel, course?.operation].filter(Boolean).join(' · '),
    plan: course?.taskTitle || '', paper: course?.sourceId ? { source_id: course.sourceId } : null,
  } : {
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
    if (state.current !== run || run.route !== sentRoute || (run.contextRevision ?? 0) !== sentRevision) { tutorStore.error = '实验上下文已改变，已舍弃上一方案的回复。'; return; }
    run.chat.push({ role: 'assistant', content: data.answer, mode: data.mode, model: data.model ?? null, analysis: data.analysis ?? null, at: new Date().toISOString(), contextStage: sentStage, contextSnapshot: context }); run.chat = run.chat.slice(-30); save(); renderTutor(); tutorStore.error = '';
  } catch (error) {
    if (state.current !== run || run.route !== sentRoute || (run.contextRevision ?? 0) !== sentRevision) { tutorStore.error = '方案已改变，已取消上一方案的请求。'; return; }
    tutorStore.error = error.name === 'AbortError' ? '模型响应超时，请稍后重试。' : (error.message || '网络暂时不可用，请重试。'); if (state.current === run && !question.value) question.value = text;
  }
  finally { clearTimeout(timeout); activeRequest = null; busy = false; tutorStore.busy = false; }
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
export async function startLab(catalogs) {
  content = catalogs.content; literatureCatalog = catalogs.literatureCatalog;
  try { route(false); save(); if (loadWarning) toast(loadWarning, true); if (saveError && !loadWarning) toast('浏览器未能保存记录，请使用导出功能保留本次操作。', true); }
  catch { main.innerHTML = '<div class="load-error"><h1>实验内容暂时无法加载</h1><p>检查网络连接后重试，本机记录不会被清空。</p><button class="button primary" data-action="reload">重新加载</button></div>'; return; }
  notebook = mountPaperNotebook({
    dialog: document.querySelector('#paper-notebook'), launcher: document.querySelector('#notebook-launcher'), content, getRun: () => state.current,
    onNote(id, note) { state.current.paperNotes ??= {}; state.current.paperNotes[id] = note.slice(0, 8000); save(); return !saveError && !loadWarning; },
    onRead(id) { openPaper = id; renderTutor(); },
    savePaperExcerpt,
    updatePlanInput:handleNotebookInput,
    exportReport,
    printReport,
    submitNotebookReport,
    notebookToFinal,
    startPaperExperiment,
    askPaperHint,
    reviewPaperExcerpt,
    summarizePaperEvidence,
    literatureCatalog,
    onReportRender:localizeValidation,
    renderReport() { return state.current.scoringVersion==='notebook-100-v1'?notebookView(state.current,content,{final:state.current.analysisReviewed||!!state.current.notebook.finalSubmission}):legacyNotebookEntry(); }
  });
  if(view==='notebook')notebook.open('report');
  // The retro importer binds #retro-import-button itself; provide an inert
  // stand-in when the settings dialog that normally hosts it is absent
  // (e.g. the parity harness boots the engine without the site chrome).
  if (!document.querySelector('#retro-import-button')) { const retroButton = document.createElement('button'); retroButton.id = 'retro-import-button'; retroButton.hidden = true; document.body.append(retroButton); }
  const retro = mountRetroImport({ content, getRun: () => state.current, attach(value) { state.current.retroImport = value; log(state.current, '接收逆合成来源', value.packet.selection.source_id); save(); render(); toast('计算来源已附到当前练习。'); }, onPapers: () => { showEvidence(); if (!introProgress(state.current).complete) for (const button of evidenceDialog.querySelectorAll('[data-choose-route]')) { button.disabled = true; button.textContent = '完成分子导入后选择路线'; } }, onExport: packet => download('FlavoRetro-handoff.json', JSON.stringify(packet, null, 2), 'application/json'), onError: message => toast(message, true) });
  if (incomingNew) { document.querySelector('#workspace-more')?.focus(); document.querySelector('#confirm-dialog').showModal(); }
  if (incomingRetro) { try { if (incomingRetro.length > 72000) throw Error(); await retro.receive(JSON.parse(decodeURIComponent(incomingRetro))); } catch { toast('交接链接无效，请使用导出的 JSON 文件。', true); } }
  try { const response = await fetch('./api/health', { signal: AbortSignal.timeout(6000) }); if (!response.ok) throw Error(); const data = await response.json(); modelConfigured = data.configured === true; document.querySelector('#ai-status').textContent = modelConfigured ? 'Qwen · 实时辅导' : '模型尚未配置 · 本机练习可继续'; }
  catch { document.querySelector('#ai-status').textContent = '模型连接不可用 · 实验台可继续'; tutorStore.error = '辅导服务不可用，实验操作仍可继续。'; }
}

function legacyNotebookEntry(){
 return `<section class="nb-entry"><h1>历史练习记录</h1><p>原作答、操作和阅读笔记已保留。开始报告流程前先保存历史快照。</p><button class="button primary" data-action="nb-upgrade">保留旧档，开始实验笔记本</button></section>`;
}
function journeySourcesMatch(run){return content.routes.every(route=>{const session=journeyRoute(run,route.id),source=content.sources.find(x=>x.source_id===route.source_id);return !!session&&!!source&&/^[a-f0-9]{64}$/.test(source.source_sha256);});}
export function summarizePaperEvidence(){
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
export async function reviewPaperExcerpt(section,button){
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
function savePaperExcerpt(id, value) {
 const run=state.current,n=run.notebook;
 try { const previous=n.revision;NB.updateReadingDraft(n,id,value);notebookChanged(run,previous);return n.reading[id].review ? '此前的 AI 核对记录已保留；当前摘录变化不影响方案、分析或报告。' : null; }
 catch(error){toast(error.message,true);return null;}
}
function handleNotebookInput(event){
 const el=event.target,run=state.current,n=run.notebook,root=el.closest('#paper-notebook .notebook-paper')||el.closest('#notebook-page-report')||main;
 if(!root.contains(el))return;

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
}
document.addEventListener('input',handleNotebookInput);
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
 if(action==='intro-next'){
  const act=page.act||1,next=Math.min(3,act+1);
  run.exploration={...(run.exploration||{}),step:Math.max(introProgress(run).step,next)};
  save();
  location.hash=act===2?'/experiments?view=retro&from=intro':`/intro/${next}`;
  return;
 }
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
