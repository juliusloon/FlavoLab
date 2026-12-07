import {notebookMarkdown} from './experiment-notebook.js';
import { scoreRun, scoringMarkdown } from './scoring.js';
import { validBenchState, rewindBench } from './bench/state.js';
import { validImportRecord } from './retro-import.js';
import { freshLearning, resetLearning, hydrateLearning, learningMarkdown, hasTutorInteraction, validAnswer } from './learning-state.js';
import { routeLearningGate } from './quest-state.js';
import { freshNotebook, hydrateNotebook, confirmNotebook } from './notebook-state.js';
import { comparePlanToRecord, sampleTimeValues } from './analysis-engine.js';
import { journeyComplete } from './journey-state.js';
export const STORAGE_KEY = 'flavoglycolab.workbench.v1';
export const STAGES = ['案例与路线', '配置反应体系', '设定实验方案', '操作与取样', '查看分析结果', '结论与反思'];
export const MATERIALS = {
  substrate: [{id: 'quercetin', label: '槲皮素'}, {id: 'rutin', label: '芦丁'}],
  catalyst: [{id: 'ugt', label: 'UGT 与蔗糖合酶'}, {id: 'rhamnosidase', label: 'α-L-鼠李糖苷酶'}, {id: 'cells', label: '工程化枯草芽孢杆菌'}],
  donor: [{id: 'regeneration', label: '供体与再生方案'}, {id: 'none', label: '不引入糖基化供体'}, {id: 'cellular', label: '细胞内供体供给方案'}],
};
export const RECIPES = {
  R1: {substrate: 'quercetin', catalyst: 'ugt', donor: 'regeneration', hint: '核对底物、糖基转移体系和供体再生是否配套。', control: '无酶对照'},
  R2: {substrate: 'rutin', catalyst: 'rhamnosidase', donor: 'none', hint: '这是选择性水解路线，需区分去糖和加糖。', control: '无酶对照'},
  R3: {substrate: 'quercetin', catalyst: 'cells', donor: 'cellular', hint: '使用外加槲皮素进行全细胞转化；供体供给属于细胞体系方案。', control: '无细胞对照'},
};
export const copy = value => structuredClone(value);
// 两阶段：参照练习（guided）与开放探究（open）。revision 复用既有 contextRevision。
export const STAGE_MODES = ['guided', 'open'];
export const PARAM_LABELS = {volume: '反应体积', concentration: '底物浓度', temperature: '计划温度', ph: '计划pH', duration: '计划时长', samples: '取样时点', control: '对照方案', hypothesis: '假设'};
export const ACTIVITY_FIELDS = {ugtActivity: 'UGT', susActivity: 'GmSUS', enzymeActivity: 'α-L-鼠李糖苷酶'};
// 结果分析台预留状态；分析结果依赖方案/材料，下游失效时一并重置。
export function freshAnalysis() { return {refRecords: [], comparisons: null, calculations: [], gaps: [], boundaryNote: '', boundaryDone: false}; }
export function freshRun() {
  return {id: globalThis.crypto?.randomUUID?.() || `run-${Date.now()}-${Math.random().toString(36).slice(2)}`, caseFlowVersion: 2, stage: 0, route: null, reason: '', routeConfirmed: false, materials: {}, assemblyConfirmed: false,
    plan: {volume: '', concentration: '', temperature: '', ph: '', duration: '', samples: '', control: '', hypothesis: '', ugtActivity: '', susActivity: '', enzymeActivity: ''}, planConfirmed: false,
    operation: 'idle', samples: [], analysis: freshAnalysis(), analysisReviewed: false, reflection: {conclusion: '', limitation: '', next: ''}, completed: false, events: [], chat: [], learning: freshLearning(), aiRequested: false, contextRevision: 0,
    stageMode: 'guided', guidedDone: {}, paperNotes: {}, notebook: freshNotebook(null, true), scoringVersion: 'notebook-100-v1', journeyVersion: 1, journeyRuns: {}};
}
export function freshState() { return {version: 1, current: freshRun(), records: [], updatedAt: null}; }
export function log(run, action, detail = '') {
  run.events.push({at: new Date().toISOString(), action, detail});
  run.events = run.events.slice(-200);
}
export function clearDownstream(run, from, learningFrom = from) {
  run.aiRequested = hasTutorInteraction(run);
  run.contextRevision = (run.contextRevision ?? 0) + 1;
  resetLearning(run, learningFrom);
  if(from > 0 && from <= 3 && run.benchV53?.started) {
    run.benchV53 = rewindBench(run.benchV53); run.operation = 'idle'; run.samples = [];
  }
  if(from <= 0) { run.routeConfirmed = false; run.materials = {}; delete run.benchV53; }
  if(from <= 1) { run.assemblyConfirmed = false; }
  if(from <= 2) { run.planConfirmed = false; run.operation = 'idle'; run.samples = []; }
  // 分析依赖方案/材料，n<=3 时一并重置。
  if(from <= 3) { run.analysisReviewed = false; run.analysis = freshAnalysis(); }
  run.reflection = {conclusion: '', limitation: '', next: ''};
  run.completed = false;
}
export { journeyRoute, journeyRouteComplete, journeyComplete } from './journey-state.js';
function journeySnapshot(run) {
  const value = copy(run);
  delete value.journeyRuns;
  delete value.journeyVersion;
  return value;
}
function switchJourneyRoute(run, id) {
  if(run.route === id) return;
  const archived = {...(run.journeyRuns || {})};
  if(run.route) archived[run.route] = journeySnapshot(run);
  const target = archived[id] ? copy(archived[id]) : freshRun();
  delete archived[id];
  const shared = {id: run.id, events: copy(run.events), chat: copy(run.chat), paperNotes: copy(run.paperNotes || {}),
    exploration: copy(run.exploration || {step: 4}), contextRevision: (run.contextRevision || 0) + 1,
    journeyVersion: 1, journeyRuns: archived};
  if(run.retroImport) shared.retroImport = copy(run.retroImport);
  const reportInfo = copy(run.notebook.reportInfo), final = copy(run.notebook.final);
  if(!target.route) { target.route = id; target.notebook = freshNotebook(id, true); }
  for(const key of Object.keys(run)) delete run[key];
  Object.assign(run, target, shared);
  run.notebook.reportInfo = reportInfo;
  run.notebook.final = final;
  run.exploration = {...run.exploration, routeChosen: true, revealed: true};
  log(run, '切换文献实验', id);
}
export function selectRoute(run, id) {
  if(!RECIPES[id]) throw Error('请选择已有路线。');
  if(run.journeyVersion === 1 && run.scoringVersion === 'notebook-100-v1' && run.notebook) { switchJourneyRoute(run, id); return; }
  if(id !== run.route) {
    const oldNotebook = run.notebook;
    const common = Object.fromEntries(Object.entries(run.learning?.entries ?? {}).filter(([key]) => ['01', '02', '03'].includes(key)));
    const note = run.learning?.entries['04']?.note, independent = copy(run.learning?.independent ?? {});
    clearDownstream(run, 0);
    Object.assign(run.learning.entries, common);
    run.learning.independent = independent;
    if(note) run.learning.entries['04'] = {choice: '', note, status: 'draft'};
    run.plan = freshRun().plan; run.reason = ''; run.route = id; run.stage = 0; run.stageMode = 'guided';
    log(run, '选择规划路线', id);
    if(run.scoringVersion === 'notebook-100-v1') {
      const prior = oldNotebook.routeHistory?.findLast(n => n.route === id);
      run.notebook = prior ? hydrateNotebook(prior, id) : freshNotebook(id);
      run.notebook.reportInfo = copy(oldNotebook.reportInfo || run.notebook.reportInfo);
      run.notebook.confirmedVersion = null; run.notebook.finalSubmission = null; run.notebook.aiGrades = {}; run.notebook.execution = null;
      delete run.planEvidenceMatch;
      for(const key of ['purpose', 'principle', 'comparison']) run.notebook.sections[key] = copy(oldNotebook.sections[key]);
      run.notebook.versions = copy(oldNotebook.versions);
      run.notebook.manualReviews = copy(oldNotebook.manualReviews).map(x => ({...x, active: false}));
      run.notebook.routeHistory = [...(oldNotebook.routeHistory || []), copy(oldNotebook)].slice(-3).map(n => { delete n.routeHistory; return n; });
    }
  }
  run.exploration = {...(run.exploration || {}), routeChosen: true};
}
export function confirmRoute(run, reason) {
  if(!RECIPES[run.route]) throw Error('请先选择规划路线。');
  if(!validAnswer(reason, 1)) throw Error('请说明你的路线选择依据。');
  if(run.routeConfirmed && run.reason !== reason.trim()) clearDownstream(run, 0, 1);
  run.reason = reason.trim().slice(0, 2000);
  run.routeConfirmed = true;
  run.stage = 1;
  log(run, '确认路线', `${run.route}：${run.reason}`);
}
export function addMaterial(run, kind, id) {
  if(!run.routeConfirmed) throw Error('请先确认路线。');
  if(RECIPES[run.route][kind] !== id) throw Error(`这项材料与当前路线摘要不匹配。${RECIPES[run.route].hint}请重新选择。`);
  // 装配编辑只失效下游阶段，永不清同阶段已完成记录。
  if(run.materials[kind] !== id) {
    clearDownstream(run, 2); // 材料实际变化：清 09 及以后，保留本阶段 05-08。
    run.materials[kind] = id;
    log(run, '加入体系', MATERIALS[kind].find(x => x.id === id).label);
  } else {
    run.contextRevision = (run.contextRevision ?? 0) + 1; // 材料未变：不清除任何记录，仅刷新 AI 上下文。
    log(run, '重复加入体系', `${MATERIALS[kind].find(x => x.id === id).label}（未变化）`);
  }
}
export function confirmAssembly(run) {
  if(!run.routeConfirmed || !Object.keys(MATERIALS).every(k => run.materials[k] === RECIPES[run.route][k])) throw Error('请先加入与当前路线匹配的底物、催化体系和供体方案。');
  run.assemblyConfirmed = true;
  run.stage = 2;
  log(run, '确认装配');
}
export function sampleTimes(plan) { return sampleTimeValues(plan.samples); }
export function validatePlan(plan, longHypothesis = true) {
  for(const key of Object.keys(ACTIVITY_FIELDS)) {
    const value = plan[key] ?? '';
    if(typeof value !== 'string' || (value.trim() !== '' && (!Number.isFinite(Number(value)) || Number(value) <= 0 || Number(value) > 1e9))) return `${ACTIVITY_FIELDS[key]}酶活性浓度须为正数，单位mU/mL；不明确时可留空。`;
  }
  const fields = [['volume', '反应体积', 0, 10000], ['concentration', '底物浓度', 0, 100000], ['temperature', '计划温度', -20, 150], ['ph', '计划pH', 0, 14], ['duration', '计划时长', 0, 10080]];
  for(const [k, label, min, max] of fields) {
    if(plan.strain && ['volume', 'ph'].includes(k) && plan[k] === 'unknown') continue;
    const n = Number(plan[k]);
    if(String(plan[k]).trim() === '' || !Number.isFinite(n) || n < min || n > max || (['volume', 'concentration', 'duration'].includes(k) && n === 0)) return `${label}输入无效。请填写合理格式的数值（仅检查输入，不判断化学适用性）。`;
  }
  const times = sampleTimes(plan);
  if(!times.length || times.length > 8 || times.some((t, i) => !Number.isFinite(t) || t < 0 || t > Number(plan.duration) || (i > 0 && t <= times[i - 1]))) return '请输入1—8个递增且不超过计划时长的取样时点，用逗号分隔。';
  if(!['negative', 'blank', 'both'].includes(plan.control)) return '请选择对照方案。';
  if(!(longHypothesis ? validAnswer(plan.hypothesis) : typeof plan.hypothesis === 'string' && plan.hypothesis.trim())) return '请至少用8个字写出可检验假设。';
  return null;
}
export function notebookInstrumentSupport(run, p) {
  const base = {R1: p.volume !== '' && Number(p.volume) === 0.1 && Number(p.ph) === 7.5 && p.scale === 'standard_100uL' && p.feedSchedule === 'none' && p.buffer === 'phosphate_50mM',
    R2: p.volume !== '' && Number(p.volume) === 10 && Number(p.ph) === 6.5 && p.scale === 'rutin_10mL' && p.feedSchedule === 'none' && p.buffer === 'phosphate_50mM',
    R3: p.scale === 'shake_flask' && p.strain === 'BS400G' && /^quercetin_\d+(?:_\d+)?g_l_after_12h$/.test(p.feedSchedule)}[run.route];
  const activities = run.route === 'R1' ? Number(p.ugtActivity) > 0 && Number(p.susActivity) > 0 : run.route === 'R2' ? Number(p.enzymeActivity) > 0 : true;
  return base && activities;
}
export function confirmNotebookPlan(run, content) {
  if(run.scoringVersion !== 'notebook-100-v1' || !RECIPES[run.route]) throw Error('请先选择实验路线。');
  const n = run.notebook, p = copy(n.plan), error = validatePlan(p, false);
  if(error) throw Error(error);
  if(n.guidedReading) {
    const sourceId = {R1: 'Pei2019', R2: 'Zhang2015', R3: 'Niu2024'}[run.route], source = content.sources.find(x => x.source_id === sourceId);
    if(!source || !/^[a-f0-9]{64}$/.test(source.source_sha256)) throw Error('当前路线缺少有效的原文来源登记。');
  }
  if(n.guidedReading && ['R1-STD', 'R2-STD'].includes(p.conditionGroupId) && (p.dmso.trim() === '' || !Number.isFinite(Number(p.dmso)) || Number(p.dmso) <= 0)) throw Error('当前器材演练需要核对并填写正数 DMSO 比例；原文不明时不能自动替代。');
  const group = content.notebook.condition_groups.find(x => x.id === p.conditionGroupId);
  if(group && group.route !== run.route) throw Error('条件组与路线不一致。');
  const record = content.data_query.records.find(r => r.id === group?.recordId);
  if(record?.route && record.route !== run.route) throw Error('文献记录与当前路线不一致。');
  const capability = notebookInstrumentSupport(run, p) ? 'instrument' : 'research';
  if(capability === 'instrument' && !sampleTimes(p).includes(Number(p.duration))) throw Error(`可执行计划的取样时点必须包含实际结束时长 ${p.duration} min；请先修正计划或明确记录偏差。`);
  const match = record ? comparePlanToRecord(p, record) : {status: 'unmapped', summary: '自拟条件仅为研究设想，无对应结果映射。'};
  confirmNotebook(n, run.route);
  if(JSON.stringify(run.plan) !== JSON.stringify(p)) {
    delete run.benchV53;
    run.samples = [];
    run.operation = 'idle';
    run.analysisReviewed = false;
    run.completed = false;
    run.analysis = freshAnalysis();
    run.contextRevision++;
  }
  const reason = capability === 'instrument' ? '当前字段在既有器材支持范围内；仍需实际执行。' : '当前补料/罐体/自拟或缺字段条件只保存为研究设想；不生成动作或预测。';
  run.plan = p;
  run.planEvidenceMatch = {...match, capability};
  run.planCapability = capability;
  run.planCapabilityReason = reason;
  run.materials = Object.fromEntries(['substrate', 'catalyst', 'donor'].map(k => [k, RECIPES[run.route][k]]));
  run.reason = n.sections.comparison.text.slice(0, 2000);
  run.routeConfirmed = true;
  run.assemblyConfirmed = capability === 'instrument';
  run.planConfirmed = true;
  run.stage = capability === 'instrument' ? 3 : 4;
  n.execution = {capability, reason};
  log(run, capability === 'instrument' ? '确认可执行计划' : '确认研究设想', `${n.confirmedVersion.id}；${match.summary}；${reason}`);
}
export function confirmPlan(run, plan, content = null) {
  if(!run.assemblyConfirmed) throw Error('请先完成体系装配。');
  const error = validatePlan(plan);
  if(error) throw Error(error);
  // 参照练习（guided）锁定有明确文献定位的关键条件；缺失/冲突参照不填默认值。
  const issue = (run.stageMode ?? 'guided') === 'guided' ? guidedPlanIssues(run, plan, content)[0] : null;
  if(issue) throw Error(issue.message);
  // 方案变化只失效下游阶段（13 及以后），保留本阶段 09-12 的记录。
  if(JSON.stringify(run.plan) !== JSON.stringify(plan)) clearDownstream(run, 3);
  clearDownstream(run, 2, 3);
  run.plan = copy(plan);
  run.planConfirmed = true;
  run.stage = 3;
  log(run, '保存实验方案', '条件均为学生设计，未核验适用域。');
}
// 反馈规则取用：只读 demo-content.json 的 feedback_rules，不复制到运行配置。
export function routeRules(content, routeId, stageMode = null) {
  return (Array.isArray(content?.feedback_rules) ? content.feedback_rules : []).filter(rule => rule?.route_id === routeId && (stageMode === null || rule.stage_mode === stageMode));
}
function referenceUnknown(rule) {
  const v = rule?.reference?.value;
  return v === undefined || v === null || v === 'unknown';
}
// 参照练习提交前检查：返回 [{rule,parameter,status:'unknown'|'missing'|'conflict',message}]。
export function guidedPlanIssues(run, plan, content) {
  if(!content) return [];
  const issues = [];
  for(const rule of routeRules(content, run.route, 'guided')) {
    if(rule.rule_kind !== 'locked_condition') continue;
    const label = PARAM_LABELS[rule.parameter] ?? rule.parameter;
    if(referenceUnknown(rule)) {
      issues.push({rule, parameter: rule.parameter, status: 'unknown', message: `「${label}」缺少可核验的文献参照条件，显示待补；本切片不填默认值，请暂缓提交该项。`});
      continue;
    }
    const value = String(plan?.[rule.parameter] ?? '').trim();
    if(value === '') {
      issues.push({rule, parameter: rule.parameter, status: 'missing', message: `参照练习要求按文献定位填写「${label}」，该项不能为空。`});
      continue;
    }
    if(String(rule.reference.value) !== value) issues.push({rule, parameter: rule.parameter, status: 'conflict', message: `「${label}」与本篇报告条件不同（${rule.feedback_text || '仅作参照提示，不推断后果'}）。参照练习请按文献定位条件填写。`});
  }
  return issues;
}
// 开放探究警告：只在 open 模式评估；参照值缺失的规则不触发数值警告（无证据不推断）。
export function openWarnings(run, plan, content) {
  if((run.stageMode ?? 'guided') !== 'open' || !content) return [];
  const warnings = [];
  for(const rule of routeRules(content, run.route)) {
    if(!['locked_condition', 'deviation_warning'].includes(rule.rule_kind)) continue;
    if(referenceUnknown(rule)) continue;
    const value = String(plan?.[rule.parameter] ?? '').trim();
    if(value !== '' && String(rule.reference.value) !== value) warnings.push({rule, parameter: rule.parameter, status: 'deviation', reference: rule.reference.value, text: rule.feedback_text || '与本篇报告条件不同；影响尚无对应证据，可作为待检验假设。'});
  }
  return warnings;
}
// 开放探究提交三选：继续（照常提交）/ 放弃本次（不改动任何状态）/ 重来（走 redoStageMode，由 UI 先确认）。
export function submitOpenPlan(run, plan, content, decision) {
  const warnings = openWarnings(run, plan, content);
  if(decision === 'abandon') return {abandoned: true, warnings}; // 放弃本次：旧方案与全部记录原样保留。
  if(warnings.length && decision !== 'continue') throw Error('条件与文献参照不同：请选择"警告后继续 / 放弃本次 / 重来"。');
  confirmPlan(run, plan, content);
  return {abandoned: false, warnings};
}
// 重来：先由 UI 明确提示影响；此处保存当前快照、递增修订号、只失效下游，同阶段输入与已完成记录保留。
export function redoStageMode(state) {
  const run = state.current, stage = run.stage ?? 0, revision = run.contextRevision ?? 0;
  const snapshot = {...copy(run), id: `${run.id}-redo-${Date.now().toString(36)}`, runId: run.id, savedAt: new Date().toISOString(), quantitative_result: null, teacher_approved: false};
  state.records = [snapshot, ...state.records].slice(0, 12);
  clearDownstream(run, stage, stage + 1); // revision+1：下游结果与旧 AI 回复按修订号失效；同阶段学习记录保留。
  log(run, '重来本阶段', `模式 ${run.stageMode ?? 'guided'}；已保留快照 ${snapshot.id}；下游按修订号 ${revision}→${run.contextRevision} 失效。`);
  return snapshot;
}
// 学习门禁与两阶段切换。进入参照练习要求本路线前置学习完成；开放探究要求本路线参照流程完成。
export function enterGuided(run, content) {
  const gate = routeLearningGate(run, content, run.route);
  if(!gate.complete) throw Error(`先完成本路线的前置学习（主线 01—04，${gate.completed}/${gate.total}），再进入参照练习。`);
  run.stageMode = 'guided';
  log(run, '进入参照练习', '关键条件按文献定位锁定。');
}
export function canEnterOpen(run) { return run.guidedDone?.[run.route] === true; }
export function enterOpen(run) {
  if(!canEnterOpen(run)) throw Error('先完成本路线的参照流程，再进入开放探究。');
  run.stageMode = 'open';
  log(run, '进入开放探究', '允许调整参数；偏差只作参照提示，不推断后果。');
}
export function completeGuided(run) {
  if((run.stageMode ?? 'guided') !== 'guided') throw Error('当前不在参照练习模式。');
  if(!run.analysisReviewed) throw Error('参照流程尚未走完：请先完成操作、取样与分析核对。');
  run.guidedDone ??= {};
  run.guidedDone[run.route] = true;
  run.stageMode = 'open';
  log(run, '完成参照练习', `解锁 ${run.route} 的开放探究。`);
}
export function operate(run, action) {
  if(!run.planConfirmed) throw Error('请先保存完整的实验方案。');
  const rules = {check: ['idle', 'checked', '核对方案与样品标签'], mix: ['checked', 'mixed', '混合操作演练'], start: ['mixed', 'running', '启动流程演练'], finish: ['running', 'ready', '流程演练就绪'], sample: ['ready', 'sampled', '建立取样记录']};
  const rule = rules[action];
  if(!rule || run.operation !== rule[0]) throw Error('请按检查、混合、启动、取样的顺序操作。');
  run.operation = rule[1];
  if(action === 'sample') run.samples = sampleTimes(run.plan).flatMap((at, i) => ['实验组', ...(run.plan.control === 'both' ? ['阴性对照', '空白对照'] : [run.plan.control === 'blank' ? '空白对照' : '阴性对照'])].map((group, j) => ({id: `S${String(i + 1).padStart(2, '0')}-${j + 1}`, group, plannedTime: at, observation: null, quantitative_result: null, status: 'awaiting_evidence'})));
  log(run, rule[2]);
}
export function canVisit(run, stage) {
  if(run.scoringVersion === 'notebook-100-v1') {
    if(stage === 0) return true;
    if(!run.planConfirmed || !run.notebook.confirmedVersion) return false;
    if([1, 2].includes(stage)) return true;
    if(stage === 3) return run.planCapability === 'instrument';
    if(stage === 4) return run.planCapability === 'research' || run.operation === 'sampled';
    if(stage === 5) return run.analysisReviewed && (run.journeyVersion !== 1 || journeyComplete(run));
  }
  return stage === 0 || (stage === 1 && run.routeConfirmed) || (stage === 2 && run.assemblyConfirmed) || (stage === 3 && run.planConfirmed) || (stage === 4 && run.operation === 'sampled') || (stage === 5 && run.analysisReviewed);
}
export function introProgress(run) {
 if(run.scoringVersion === 'notebook-100-v1') {
  const step = Math.min(4, Math.max(1, Number(run.exploration?.step) || 1));
  return {step, act1: null, act2: null, papers: run.exploration?.papers || [], complete: step === 4};
 }
 const ex = run?.exploration;
 if(!ex || typeof ex !== 'object' || Array.isArray(ex)) return {step: 1, act1: null, act2: null, papers: [], complete: false};
 if(ex.step === undefined) {
  if(ex.revealed || ex.routeChosen) return {step: 3, act1: 'legacy', act2: 'legacy', papers: ['R1', 'R2', 'R3'], complete: true};
  return {step: 1, act1: null, act2: null, papers: [], complete: false};
 }
 const papers = Array.isArray(ex.papers) ? ex.papers.filter(id => RECIPES[id]) : [];
 return {step: ex.step, act1: ex.act1 ?? null, act2: ex.act2 ?? null, papers, complete: ex.step === 3};
}
export function answerIntroAct(run, step, choiceId, correct) {
 const progress = introProgress(run);
 if(step !== progress.step) throw Error('请按顺序完成导入步骤。');
 const ex = run.exploration && typeof run.exploration === 'object' && !Array.isArray(run.exploration) ? run.exploration : (run.exploration = {});
 ex[`act${step}`] = choiceId;
 ex.step = correct ? Math.min(3, step + 1) : step;
 if(ex.step === 3) ex.revealed = true;
}
export function recordIntroPaper(run, routeId) {
 if(!RECIPES[routeId]) return;
 const ex = run.exploration && typeof run.exploration === 'object' && !Array.isArray(run.exploration) ? run.exploration : (run.exploration = {});
 if(!Array.isArray(ex.papers)) ex.papers = [];
 if(!ex.papers.includes(routeId)) ex.papers.push(routeId);
 ex.revealed = true;
}
export function completeRun(state, reflection) {
  const run = state.current;
  if(!run.analysisReviewed) throw Error('请先检查分析数据状态。');
  for(const k of ['conclusion', 'limitation', 'next']) if(!validAnswer(reflection[k])) throw Error('请分别填写结论、证据局限和下一步，每项至少8个字。');
  run.reflection = copy(reflection);
  run.completed = true;
  log(run, '保存练习记录', '形成性练习分按当前记录计算；未生成真实观测。');
  const snapshot = {...copy(run), id: `${run.id}-v${Date.now().toString(36)}`, runId: run.id, savedAt: new Date().toISOString(), quantitative_result: null, teacher_approved: false};
  state.records = [snapshot, ...state.records].slice(0, 12);
  return snapshot;
}
export function hydrate(text) {
  const s = JSON.parse(text);
  if(s?.version !== 1 || !s.current || !Array.isArray(s.records) || s.records.length > 12) throw Error('记录版本不支持');
  for(const r of [s.current, ...s.records]) {
    if(!(RECIPES[r.route] || r.route === null && r.stage === 0 && !r.routeConfirmed) || !Number.isInteger(r.stage) || r.stage < 0 || r.stage > 5 || typeof r.reason !== 'string' || !r.plan || !r.materials || !r.reflection || !Array.isArray(r.samples) || !Array.isArray(r.events) || !Array.isArray(r.chat)) throw Error('记录损坏');
    for(const key of Object.keys(ACTIVITY_FIELDS)) if(r.plan[key] === undefined) r.plan[key] = '';
    if(typeof r.id !== 'string' || r.reason.length > 2000 || Object.keys(freshRun().plan).some(k => typeof r.plan[k] !== 'string' || r.plan[k].length > 2000) || ['conclusion', 'limitation', 'next'].some(k => typeof r.reflection[k] !== 'string' || r.reflection[k].length > 2000) || r.events.length > 200 || r.events.some(x => !x || typeof x.at !== 'string' || typeof x.action !== 'string' || typeof x.detail !== 'string') || r.chat.some(x => !x || !['user', 'assistant'].includes(x.role) || typeof x.content !== 'string')) throw Error('记录字段无效');
    if(r.assemblyConfirmed && (!r.routeConfirmed || !Object.keys(MATERIALS).every(k => r.materials[k] === RECIPES[r.route][k]))) throw Error('装配顺序无效');
    if(r.planConfirmed && !r.assemblyConfirmed) throw Error('条件顺序无效');
    if(r.operation !== 'idle' && !r.planConfirmed) throw Error('操作顺序无效');
    if(r.analysisReviewed && r.operation !== 'sampled') throw Error('分析顺序无效');
    if(!['idle', 'checked', 'mixed', 'running', 'ready', 'sampled'].includes(r.operation)) throw Error('状态无效');
    if(r.samples.some(x => x.observation !== null || x.quantitative_result !== null)) throw Error('记录包含不支持的观测');
    if(r.planConfirmed && validatePlan(r.plan, r.scoringVersion !== 'notebook-100-v1')) throw Error('方案无效');
    if(!canVisit(r, r.stage)) throw Error('步骤顺序无效');
    if(r.operation === 'running') { r.operation = 'mixed'; log(r, '刷新中断演练', '请重新启动，不推断已完成。'); }
    if(r.retroImport !== undefined && !validImportRecord(r.retroImport)) throw Error('逆合成来源记录无效');
    if(!validBenchState(r.benchV53, r.route)) throw Error('操作台记录无效或包含不支持的观测');
    if(r.paperNotes === undefined) r.paperNotes = {};
    if(!r.paperNotes || typeof r.paperNotes !== 'object' || Array.isArray(r.paperNotes) || Object.entries(r.paperNotes).some(([id, note]) => !['Pei2019', 'Zhang2015', 'Niu2024'].includes(id) || typeof note !== 'string' || note.length > 8000)) throw Error('论文笔记无效');
    r.chat = r.chat.slice(-30);
    r.learning = hydrateLearning(r.learning);
    // 区分旧版流程的默认值与新流程中作出的决定。
    if(r.caseFlowVersion !== undefined && r.caseFlowVersion !== 2) throw Error('案例流程版本不支持');
    const legacyDecision = r.learning.entries['04']?.status === 'recorded' && r.learning.entries['04'].route === r.route;
    if(r.stage === 0 && !r.routeConfirmed && (r.exploration?.routeChosen !== true || r.caseFlowVersion === undefined && !legacyDecision)) r.route = null;
    r.caseFlowVersion = 2;
    if(!r.analysis || typeof r.analysis !== 'object' || Array.isArray(r.analysis)) r.analysis = freshAnalysis(); // 旧存档补默认分析状态。
    if(r.exploration !== undefined) {
      if(!r.exploration || typeof r.exploration !== 'object' || Array.isArray(r.exploration)) r.exploration = undefined;
      else {
        if(!Number.isInteger(r.exploration.step) || r.exploration.step < 1 || r.exploration.step > (r.scoringVersion === 'notebook-100-v1' ? 4 : 3)) delete r.exploration.step;
        if(Array.isArray(r.exploration.papers)) r.exploration.papers = r.exploration.papers.filter(id => RECIPES[id]); else delete r.exploration.papers;
        for(const k of ['act1', 'act2']) if(r.exploration[k] !== undefined && typeof r.exploration[k] !== 'string') delete r.exploration[k];
        if(typeof r.exploration.revealed !== 'boolean') delete r.exploration.revealed;
        if(typeof r.exploration.routeChosen !== 'boolean') delete r.exploration.routeChosen;
      }
    }
    if(r.aiRequested !== undefined && typeof r.aiRequested !== 'boolean') throw Error('AI请求记录无效');
    if(r.contextRevision !== undefined && (!Number.isSafeInteger(r.contextRevision) || r.contextRevision < 0 || r.contextRevision >= Number.MAX_SAFE_INTEGER)) throw Error('方案修订记录无效');
    r.aiRequested = hasTutorInteraction(r);
    r.contextRevision ??= 0;
    // 旧存档迁移：无 stage_mode/revision 概念时按默认值迁移，不丢旧答案与题目 ID。
    if(r.stageMode !== undefined && !STAGE_MODES.includes(r.stageMode)) throw Error('阶段模式无效');
    if(r.guidedDone !== undefined && (!r.guidedDone || typeof r.guidedDone !== 'object' || Array.isArray(r.guidedDone) || Object.entries(r.guidedDone).some(([k, v]) => !RECIPES[k] || v !== true))) throw Error('参照练习完成记录无效');
    r.stageMode ??= 'guided'; // 旧存档视为参照练习未完成（guidedDone 默认空）。
    r.guidedDone ??= {};
    const hasNotebook = r.notebook !== undefined;
    if(r.scoringVersion !== undefined && !['practice-100-v1', 'notebook-100-v1'].includes(r.scoringVersion)) throw Error('评分版本无效');
    r.scoringVersion = hasNotebook ? (r.scoringVersion ?? 'notebook-100-v1') : 'practice-100-v1';
    r.notebook = hydrateNotebook(r.notebook, r.route);
    // 空的旧版草稿可直接采用新呈现方式，不虚构任何阅读或执行记录。
    if(r === s.current && r.scoringVersion === 'notebook-100-v1' && r.journeyVersion === undefined && !r.notebook.guidedReading &&
       !r.planConfirmed && !r.routeConfirmed && r.operation === 'idle' && !r.benchV53 &&
       !Object.values(r.notebook.sections).some(x => x.text || x.sourceIds.length) &&
       !Object.values(r.notebook.plan).some(Boolean) && !r.notebook.analysis.entries.length &&
       !r.notebook.versions.length && !Object.keys(r.notebook.checks).length && !Object.values(r.notebook.final).some(Boolean)) {
      r.journeyVersion = 1;
      r.journeyRuns = {};
      r.notebook.guidedReading = true;
    }
    if(r.journeyVersion !== undefined) {
      if(r.journeyVersion !== 1 || !r.journeyRuns || typeof r.journeyRuns !== 'object' || Array.isArray(r.journeyRuns) || Object.keys(r.journeyRuns).some(id => !RECIPES[id] || id === r.route)) throw Error('三篇实验存档损坏。');
      const archived = {};
      for(const [id, value] of Object.entries(r.journeyRuns)) {
        if(!value || value.route !== id || value.journeyRuns !== undefined || value.journeyVersion !== undefined) throw Error('实验路线存档损坏。');
        archived[id] = hydrate(JSON.stringify({version: 1, current: value, records: []})).current;
        if(archived[id].route !== id) throw Error('实验路线存档不匹配。');
      }
      r.journeyRuns = archived;
    }
  }
  return s;
}
export function exportPayload(state) { return {schema: 'flavoglycolab.practice.v1', exportedAt: new Date().toISOString(), kind: 'student_process_practice', observations: [], quantitative_result: null, teacher_approved: false, current: {...copy(state.current), scoring: scoreRun(state.current)}, records: state.records.map(r => ({...copy(r), scoring: scoreRun(r)}))}; }
export function markdownRecord(run) {
  if(run.scoringVersion === 'notebook-100-v1') return notebookMarkdown(run) + `## 已确认执行计划\n\n${JSON.stringify(run.plan,null,2)}\n\n## 实际演练记录\n\n${(run.benchV53?.logs||[]).map(l=>`- ${l.at} ${l.action}：${l.detail}`).join('\n')}\n\n## 计划样品与本次观测\n\n${JSON.stringify(run.samples,null,2)}\n\nobservations=[]；quantitative_result=null；teacher_approved=false。\n\n${scoringMarkdown(run)}\n## 旧文献阅读笔记\n\n${Object.entries(run.paperNotes||{}).map(([id,text])=>`### ${id}\n\n${text}`).join('\n\n')}`;
  return `# 异槲皮苷实验练习记录\n\n记录：${run.id}\n\n路线：${run.route}\n\n独立依据：${run.reason}\n\n## 学生设计条件（非已测/推荐值）\n\n${Object.entries(run.plan).map(([k,v])=>`- ${k}: ${v}`).join('\n')}\n\n## 操作\n\n${run.events.map(e=>`- ${e.at} ${e.action} ${e.detail}`).join('\n')}\n\n${run.benchV53?`## 可视化操作台记录\n\n${run.benchV53.logs.map(x=>`- ${x.at} [${x.kind}] ${x.action}：${x.detail}`).join('\n')}\n\n学生备注：${run.benchV53.notes||'未填写'}\n\n`:''}## 分析结果\n\n无对应实验数据。observations=[]；quantitative_result=null；teacher_approved=false。\n\n${run.retroImport?`## 逆合成计算来源\n\n${run.retroImport.packet.selection.source_id} · ${run.retroImport.packet.selection.doi}\n\n计算候选，未独立复算；无实验观测。\n\n运行索引：${run.retroImport.packet.run.id}\n\n`:""}${scoringMarkdown(run)}\n${learningMarkdown(run)}\n## 论文阅读笔记（学生自述）\n\n${Object.entries(run.paperNotes||{}).map(([id,note])=>`### ${id}\n\n${note}`).join('\n\n')}\n\n## 学生结论\n\n${run.reflection.conclusion}\n\n证据局限：${run.reflection.limitation}\n\n下一步：${run.reflection.next}\n\n## AI 辅导记录\n\n${run.chat.map(m=>`${m.role==='user'?'学生':m.mode==='model'?'模型':'系统'}：${m.content}`).join('\n\n')}\n`;
}
