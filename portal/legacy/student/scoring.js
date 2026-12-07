import {CALC_WHITELIST, sampleTimeValues} from './analysis-engine.js';
import {BENCH_ENGINE as E} from './bench/engine.js';
import {validBenchState} from './bench/state.js';
import {notebookScoreStatus, IDENTIFICATION_EVIDENCE, validSmartGrade, hasVerifiedAnalysisCalculation} from './notebook-state.js';

export const SCORING_VERSION = 'notebook-100-v1';
export const LEGACY_SCORING_VERSION = 'practice-100-v1';
export const SEMANTIC_VERSION = 'semantic-v1';
export const TASK_POINTS = Object.freeze({
  '01': [2, 0, 0], '02': [2, 0, 0], '03': [2, 0, 0], '04': [1, 1, 0],
  '05': [2, 0, 0], '06': [1, 1, 0], '07': [3, 0, 0], '08': [6, 0, 0],
  '09': [4, 2, 0], '10': [5, 0, 0], '11': [5, 0, 0], '12': [4, 1, 0],
  '13': [3, 1, 0], '14': [5, 0, 0], '15': [5, 0, 0], '16': [5, 0, 0],
  '17': [5, 0, 0], '18': [2, 2, 0], '19': [4, 0, 0], '20': [0, 4, 0],
  '21': [0, 0, 4], '22': [0, 0, 4], '23': [0, 0, 4], '24': [0, 0, 10]
});
Object.values(TASK_POINTS).forEach(Object.freeze);
export const LEGACY_TASK_POINTS = Object.freeze({
  '01': [0, 2], '02': [2, 1], '03': [2, 1], '04': [0, 3], '05': [1, 1], '06': [1, 1], '07': [1, 1], '08': [1, 1],
  '09': [0, 3], '10': [2, 1], '11': [2, 1], '12': [2, 1], '13': [0, 2], '14': [0, 1], '15': [0, 1], '16': [0, 2],
  '17': [2, 1], '18': [2, 1], '19': [2, 1], '20': [0, 3], '21': [0, 3], '22': [0, 3], '23': [0, 3], '24': [0, 2]
});
export const OPERATION_ITEMS = Object.freeze([
  ['O1', '取用本路线容器'], ['O2', '加入基础组分'], ['O3', '加入催化体系／培养后投料'], ['O4', '放入设备并保存有效条件'],
  ['O5', '按顺序启动并完成反应演练'], ['O6', '反应完成后取样'], ['O7', '完成本路线样品前处理'], ['O8', '样品交接并核查分析数据']
].map(([id, title]) => Object.freeze({id, title, max: 5})));
const round = n => Math.round((n + Number.EPSILON) * 100) / 100;
const sum = xs => round(xs.reduce((a, b) => a + b, 0));
const item = (id, kind, max, earned, status, reason) => ({id, kind, max, earned, status, reason});
export function validSemanticGrade(g) {
  return !!g && g.version === SEMANTIC_VERSION && [0, 0.25, 0.5, 0.75, 1].includes(g.ratio) && Number.isInteger(g.hitCount) &&
    Number.isInteger(g.criteriaCount) && g.criteriaCount > 0 && g.criteriaCount <= 20 && g.hitCount >= 0 && g.hitCount <= g.criteriaCount &&
    typeof g.reason === 'string' && g.reason.length <= 1000;
}
function operationChecks(run) {
  const s = run.benchV53, p = E.routes[run.route], valid = !!s && !!p && validBenchState(s, run.route);
  const added = ids => ids.every(id => Object.hasOwn(s.added, id));
  const base = valid && s.ready && added(p.base), catalyst = base && (run.route === 'R3' ? s.grown && added(['qfeed']) : added(p.enzymes));
  const finished = catalyst && s.started && s.finished && (run.route !== 'R3' || s.conversionStarted), sampled = finished && s.sampleTaken;
  const processed = sampled && s.processed && (run.route === 'R1' ? s.terminated : run.route === 'R2' ? s.terminated && s.cooled && s.extracted && s.dried && s.redissolved && s.filtered : true);
  return {s, valid, base, catalyst, finished, sampled, processed, placed: valid && s.placed && (s.settings.configured || s.grown), handed: processed && s.racked && s.submitted && s.checked};
}
export function operationScores(run) {
  const o = operationChecks(run), checks = [o.valid && o.s?.ready, o.base, o.catalyst, o.placed, o.finished, o.sampled, o.processed, o.handed];
  return OPERATION_ITEMS.map((r, i) => ({...item(r.id, 'operation', r.max, checks[i] ? r.max : 0, checks[i] ? 'graded' : 'unanswered', checks[i] ? '流程检查通过' : o.valid ? '尚未正确完成此项' : o.s ? '操作记录无效，不能计分' : '尚无操作台记录'), title: r.title}));
}
function legacyTaskScore(run, id) {
  const points = LEGACY_TASK_POINTS[id];
  if(!points) return [];
  const entry = run.learning?.entries?.[id], recorded = entry?.status === 'recorded' && (['01', '02', '03'].includes(id) || entry.route === run.route);
  const override = recorded && (entry.note?.trim() === 'admin7' || entry.eval?.mode === 'admin_override'), rows = [];
  if(points[0]) rows.push(item(id, 'choice', points[0], recorded && !override && entry.matches === true ? points[0] : 0, override ? 'excluded' : recorded ? 'graded' : 'unanswered', override ? '通行词不计分' : recorded ? (entry.matches === true ? '选择正确' : '选择错误，得0分') : '尚未提交'));
  const ev = entry?.eval, g = ev?.grading;
  if(override) rows.push(item(id, 'text', points[1], 0, 'excluded', '通行词不计分'));
  else if(!recorded) rows.push(item(id, 'text', points[1], 0, 'unanswered', '尚未提交；编辑后需重新提交评分'));
  else if(ev?.mode === 'model' && ['passed', 'failed'].includes(ev.state) && validSemanticGrade(g)) rows.push(item(id, 'text', points[1], round(points[1] * g.ratio), 'graded', g.reason));
  else rows.push(item(id, 'text', points[1], null, 'pending', ev?.state === 'evaluating' ? 'AI导师正在评分' : '待AI评分，请重新提交或稍后重试'));
  return rows;
}
function legacyScoreRun(run) {
  const rows = [...Object.keys(LEGACY_TASK_POINTS).sort().flatMap(id => legacyTaskScore(run, id)), ...operationScores(run)];
  const categories = ['choice', 'text', 'operation'].map(kind => {
    const items = rows.filter(x => x.kind === kind);
    return {kind, max: sum(items.map(x => x.max)), earned: sum(items.map(x => x.earned ?? 0)), pending: sum(items.filter(x => x.status === 'pending').map(x => x.max))};
  });
  const pending = sum(categories.map(x => x.pending));
  return {version: LEGACY_SCORING_VERSION, kind: 'formative_practice', max: 100, earned: sum(categories.map(x => x.earned)), pending, status: pending ? 'pending' : rows.some(x => x.status === 'unanswered') ? 'in_progress' : 'graded', teacherApproved: false, categories, items: rows};
}
const ROUTE_SOURCE = {R1: 'Pei2019', R2: 'Zhang2015', R3: 'Niu2024'};
const has = (list, value) => Array.isArray(list) && list.includes(value);
const sourceFor = (run, n) => n.sections.reactionSystem.sourceIds.includes(ROUTE_SOURCE[run.route]);
const nonEmpty = value => typeof value === 'string' && value.trim().length > 0;
const meaningful = value => nonEmpty(value) && !['admin7', '略', '无', '同上', '不知道'].includes(value.trim());
function sourceAlignment(run) {
  const match = run.planEvidenceMatch;
  if(!match || ['unmapped', 'mismatch'].includes(match.status)) return false;
  if(match.status === 'match') return true;
  if(match.status === 'incomplete') {
    if(!match.explicitId) return false;
    return (match.fields || []).every(field => field.status !== '△' && !(field.status === '—' && field.refValue !== null && field.refValue !== undefined));
  }
  if(match.status === 'conflict') {
    const acknowledgement = run.plan.conflictAcknowledgement || '';
    if(!meaningful(acknowledgement) || !/冲突|并列|待核/.test(acknowledgement)) return false;
    return (match.fields || []).filter(field => field.reason === '原文条件冲突，未擅自选定标准答案').every(field => String(field.refValue).split('/').map(x => x.trim()).every(value => acknowledgement.includes(value)));
  }
  return false;
}
function deviceMatchesPlan(run, o) {
  if(!o.s?.settings?.configured) return false;
  const expected = run.route === 'R3' ? Number(run.plan.duration) / 60 : Number(run.plan.duration);
  return Number(o.s.settings.temp) === Number(run.plan.temperature) && Number(o.s.settings.duration) === expected;
}
function samplePlanValid(value) {
  const times = sampleTimeValues(value);
  return times.length > 0 && times.length <= 8 && times.every((n, i) => Number.isFinite(n) && n >= 0 && (i === 0 || n > times[i - 1]));
}
function calculationValid(run, n) {
  if(run.route === 'R3') return n.calculation.mode === 'uncomputable' && meaningful(n.calculation.gap);
  const expected = Number(n.plan.volume) * Number(n.plan.concentration), actual = Number(n.calculation.value);
  return n.calculation.mode === 'amount' && Number.isFinite(expected) && expected > 0 && Number.isFinite(actual) && Math.abs(actual - expected) <= Math.max(0.0001, expected * 0.001) && n.calculation.unit === 'μmol';
}
function systemScore(run, id) {
  const n = run.notebook, c = n.checks, o = operationChecks(run), entries = n.analysis.entries;
  const recipe = {R1: ['quercetin', 'ugt', 'regeneration'], R2: ['rutin', 'rhamnosidase', 'none'], R3: ['quercetin', 'cells', 'cellular']}[run.route];
  const material = (kind, index) => !!recipe && run.materials?.[kind] === recipe[index];
  const counts = parts => parts.filter(Boolean).length, aligned = sourceAlignment(run);
  switch(id) {
    case '01': return counts([c.purposeProduct === 'isoquercitrin', has(c.purposeEvidence, 'identity') && has(c.purposeEvidence, 'process')]);
    case '02': return counts([c.structureChange === (run.route === 'R2' ? 'remove-terminal-rhamnose' : 'add-3-o-glucose'), c.structureSite === '3-o-beta']);
    case '03': return counts([['R1', 'R2', 'R3'].every(r => has(c.comparisonRoutes, r)), ['Pei2019', 'Zhang2015', 'Niu2024'].every(s => has(c.comparisonSources, s))]);
    case '04': return Number(!!ROUTE_SOURCE[run.route] && n.sections.comparison.sourceIds.includes(ROUTE_SOURCE[run.route]));
    case '05': return counts([o.valid && o.s?.ready, run.planConfirmed]);
    case '06': return Number(sourceFor(run, n));
    case '07': return counts([sourceFor(run, n) && n.sections.conditions.sourceIds.includes(ROUTE_SOURCE[run.route]), meaningful(n.plan.originalUnits) && meaningful(n.plan.sourceLocator), o.base]);
    case '08': return counts([material('substrate', 0), material('catalyst', 1), material('donor', 2), meaningful(n.sections.reactionSystem.text), aligned, run.planConfirmed && ['instrument', 'research'].includes(run.planCapability)]);
    case '09': return counts([meaningful(n.inquiry.groupId) && n.inquiry.groupId === n.plan.conditionGroupId && aligned, meaningful(n.inquiry.variable), meaningful(n.inquiry.metric), meaningful(n.inquiry.criterion)]);
    case '10': {
      const basis = run.route === 'R3' ? meaningful(n.plan.concentration) && ((n.plan.volume === 'unknown' && /体积|装液/.test(n.calculation.gap)) || Number(n.plan.volume) > 0) : aligned && nonEmpty(n.plan.volume) && nonEmpty(n.plan.concentration);
      return counts([aligned && n.sections.conditions.sourceIds.includes(ROUTE_SOURCE[run.route]), basis, calculationValid(run, n), calculationValid(run, n), calculationValid(run, n) && (run.route === 'R3' ? /体积|装液/.test(n.calculation.gap) && meaningful(n.calculation.gap) : n.calculation.unit === 'μmol')]);
    }
    case '11': return counts([meaningful(n.plan.temperature), meaningful(n.plan.ph), meaningful(n.plan.duration), aligned, deviceMatchesPlan(run, o)]);
    case '12': return counts([['negative', 'blank', 'both'].includes(n.plan.control), meaningful(n.plan.hypothesis), samplePlanValid(n.plan.samples), samplePlanValid(n.plan.samples) && sampleTimeValues(run.plan.samples).includes(Number(run.plan.duration))]);
    case '13': return counts([['route', 'conditions', 'controls'].every(key => has(c.reviewChecklist, key)), ['confirmed', 'corrected'].includes(c.reviewOutcome), !!run.planEvidenceMatch]);
    case '14': return counts([o.valid && o.s?.ready, o.base, o.catalyst, o.s?.lastBatch?.items?.length > 0 && o.s.lastBatch.items.every(x => x.amount !== undefined && x.unit), o.s?.logs?.some(x => /一次加入|取用并加入|移液器排液/.test(x.action))]);
    case '15': return counts([o.placed, o.s?.settings?.configured, deviceMatchesPlan(run, o), o.s?.started && (run.route !== 'R3' || o.s?.conversionStarted), o.finished]);
    case '16': return counts([o.sampled, o.s?.terminated, o.processed, o.s?.racked && o.s?.submitted, o.s?.checked]);
    case '17': return counts([o.sampled, o.handed, entries.some(x => !!x.sourceId), entries.some(x => x.conditionGroupIds?.length > 0), entries.some(x => meaningful(x.extraction))]);
    case '18': return 2 * Number(Boolean(IDENTIFICATION_EVIDENCE[run.route]?.includes(c.identificationEvidence)) && entries.some(x => x.evidenceId === c.identificationEvidence));
    case '19': return 4 * Number(hasVerifiedAnalysisCalculation(n));
    default: return 0;
  }
}
const SYSTEM_REASON = { '01': '目标分子与证据要素核对', '02': '结构变化与连接位点核对', '03': '三路线与来源比较', '04': '路线与文献来源匹配', '05': '容器取用与计划一致', '06': '催化体系来源对应', '07': '组分、原用量与配置记录', '08': '反应体系六要素一致', '09': '实验组、变量、指标与判据', '10': '来源、投料计算与分母', '11': '条件组与设备设置', '12': '对照、时点与编号计划', '13': '方案复核与确认', '14': '实际定量配制动作', '15': '条件、计时与启动', '16': '取样、终止与路线前处理', '17': '样品与文献溯源', '18': '鉴定图谱对应', '19': '数据提取与有效计算'};
function notebookTaskScore(run, id) {
  const points = TASK_POINTS[id], n = run.notebook;
  if(!points || !n) return [];
  const rows = [], final = n.finalSubmission;
  if(points[0]) {
    const earned = systemScore(run, id), max = points[0];
    rows.push(item(id, 'system', max, earned, earned === max ? 'graded' : 'unanswered', SYSTEM_REASON[id] || '结构化证据核对'));
  }
  if(points[1]) {
    const grade = n.aiGrades[id], valid = validSmartGrade(grade) && (!final || grade.revision === final.revision);
    if(valid) rows.push(item(id, 'smart', points[1], round(points[1] * grade.ratio), 'graded', grade.reason));
    else rows.push(item(id, 'smart', points[1], final ? null : 0, final ? 'pending' : 'unanswered', final ? '待有效智能评价' : '尚未完成本目标'));
  }
  if(points[2]) {
    const review = n.manualReviews.find(x => x.active && final && x.reportFingerprint === final.fingerprint);
    if(review) rows.push(item(id, 'manual', points[2], review.scores[id], 'graded', review.rationale));
    else rows.push(item(id, 'manual', points[2], final ? null : 0, final ? 'pending' : 'unanswered', final ? '待人工终评' : '终稿提交后人工评价'));
  }
  return rows;
}
export function taskScore(run, id) {
  return run.scoringVersion === LEGACY_SCORING_VERSION ? legacyTaskScore(run, id) : notebookTaskScore(run, id);
}
export function scoreRun(run) {
  if(run.scoringVersion === LEGACY_SCORING_VERSION || !run.notebook) return legacyScoreRun(run);
  if(run.journeyVersion === 1 && run.notebook.guidedReading) return {version: 'three-paper-pending-v1', kind: 'three_paper_journey', max: null, earned: null, pending: null, status: 'pending_review', teacherApproved: false, reason: '当前三篇流程暂无评分规则，尚未计算成绩。', categories: [], items: []};
  const rows = Object.keys(TASK_POINTS).sort().flatMap(id => notebookTaskScore(run, id));
  const categories = ['system', 'smart', 'manual'].map(kind => {
    const items = rows.filter(x => x.kind === kind);
    return {kind, max: sum(items.map(x => x.max)), earned: sum(items.map(x => x.earned ?? 0)), pending: sum(items.filter(x => x.status === 'pending').map(x => x.max))};
  });
  const lifecycle = notebookScoreStatus(run.notebook), pending = sum(categories.map(x => x.pending));
  return {version: SCORING_VERSION, kind: 'experiment_notebook', max: 100, earned: sum(categories.map(x => x.earned)), pending, status: lifecycle === 'graded' ? 'graded' : pending ? 'pending' : 'in_progress', teacherApproved: false, categories, items: rows};
}
function legacyScoringMarkdown(run) {
  const s = legacyScoreRun(run), names = {choice: '选择题', text: '填空／简答', operation: '实验操作'};
  return `## 实验评分（历史形成性练习）\n\n已得 ${s.earned} / 100 分；待评分 ${s.pending} 分。规则：${s.version}。\n\n| 项目 | 得分 / 满分 | 状态与依据 |\n| --- | --- | --- |\n${s.items.map(x=>`| ${x.id} ${x.title||names[x.kind]} | ${x.earned??'待评'} / ${x.max} | ${x.reason.replaceAll('|','／').replaceAll('\n',' ')} |`).join('\n')}\n`;
}
export function scoringMarkdown(run, {detailed = false} = {}) {
  if(run.scoringVersion === LEGACY_SCORING_VERSION || !run.notebook) return legacyScoringMarkdown(run);
  const s = scoreRun(run), status = s.status === 'graded' ? `最终总分：${s.earned} / 100` : '最终成绩：待评分（智能评价或人工终评尚未完成）';
  if(s.version === 'three-paper-pending-v1') return '## 实验报告成绩\n\n当前三篇流程暂无评分规则，尚未计算成绩。\n\n';
  const header = `## 实验报告成绩\n\n${status}。评分版本：${s.version}；本地形成性评价。\n`;
  if(!detailed) return `${header}\n`;
  return `${header}\n| 目标 | 方式 | 得分 / 满分 | 状态与依据 |\n| --- | --- | --- | --- |\n${s.items.map(x=>`| ${x.id} | ${x.kind} | ${x.earned??'待评'} / ${x.max} | ${x.reason.replaceAll('|','／').replaceAll('\n',' ')} |`).join('\n')}\n`;
}
