import {validBenchState} from './bench/state.js';
import {compute, CALC_WHITELIST} from './analysis-engine.js';
export const NOTEBOOK_VERSION = 1;
export const SECTION_IDS = ['purpose', 'principle', 'comparison', 'reactionSystem', 'questions', 'conditions', 'procedure'];
export const SMART_TASK_IDS = ['04', '06', '09', '12', '13', '18', '20'];
export const IDENTIFICATION_EVIDENCE = {R1: ['PEI2019-TEXT-IDENT', 'PEI2019-F01B'], R2: ['ZHANG2015-F04A', 'ZHANG2015-F04B', 'ZHANG2015-F04C', 'ZHANG2015-F04D'], R3: ['NIU24-F02-A-HPLC', 'NIU24-F02-B-LCMS']};
export const FINAL_FIELDS = ['comparison', 'mechanism', 'improvement', 'conclusion', 'reflection'];
export const PLAN_FIELDS = ['volume', 'concentration', 'temperature', 'ph', 'duration', 'samples', 'control', 'hypothesis', 'conditionGroupId', 'ugtActivity', 'susActivity', 'enzymeActivity', 'scale', 'feedSchedule', 'buffer', 'dmso', 'strain', 'sourceLocator', 'originalUnits', 'substrateUnit'];
const SOURCES = new Set(['Pei2019', 'Zhang2015', 'Niu2024', 'Niu2024-SI1']);
const ROUTES = new Set(['R1', 'R2', 'R3']);
const copy = value => structuredClone(value);
const text = (value, max = 8000) => typeof value === 'string' && value.length <= max ? value : '';
const cleanText = (value, field, max = 8000) => {
  if (typeof value !== 'string' || value.length > max) throw Error(`${field}输入无效。`);
  return value;
};
const sourceList = value => Array.isArray(value) ? [...new Set(value.filter(id => SOURCES.has(id)))].slice(0, 8) : [];
const emptyPlan = () => Object.fromEntries(PLAN_FIELDS.map(key => [key, '']));
const emptyFinal = () => Object.fromEntries(FINAL_FIELDS.map(key => [key, '']));
const emptyDraft = () => ({evidenceId: '', extraction: '', calculationId: '', interpretation: ''});

export function freshNotebook(route = null, guidedReading = false) {
  return {
    version: NOTEBOOK_VERSION,
    route: ROUTES.has(route) ? route : null,
    guidedReading,
    reading: Object.fromEntries(['principle', 'scheme', 'results'].map(id => [id, {draft: '', review: null, reviewHistory: []}])),
    revision: 0,
    reportInfo: {name: '', studentId: '', date: ''},
    sections: Object.fromEntries(SECTION_IDS.map(id => [id, {text: '', sourceIds: [], updatedAt: null}])),
    inquiry: {groupId: '', variable: '', metric: '', criterion: ''},
    inquiryResponse: '',
    calculation: {mode: 'amount', value: '', unit: 'μmol', gap: ''},
    plan: emptyPlan(),
    final: emptyFinal(),
    checks: {},
    annotations: {},
    analysisDraft: emptyDraft(),
    analysisDrafts: {},
    analysis: {entries: []},
    aiGrades: {},
    execution: null,
    deviations: [],
    confirmedVersion: null,
    finalSubmission: null,
    versions: [],
    manualReviews: []
  };
}

function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stable(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}
export function notebookFingerprint(value) {
  const input=typeof value === 'string' ? value : stable(value);
  let hash=0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(input)) {
    hash=(hash^BigInt(byte))*0x100000001b3n & 0xffffffffffffffffn;
  }
  return `fnv1a64:${hash.toString(16).padStart(16,'0')}`;
}
function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}
function invalidate(n, plan = false) {
  n.revision += 1;
  n.finalSubmission = null;
  n.aiGrades = {};
  for (const review of n.manualReviews) review.active = false;
  if (plan) n.confirmedVersion = null;
}
function assignSection(n, id, patch) {
  if (!SECTION_IDS.includes(id) || !patch || typeof patch !== 'object') throw Error('报告章节无效。');
  const current = n.sections[id];
  const next = {
    text: patch.text === undefined ? current.text : cleanText(patch.text, '章节正文'),
    sourceIds: patch.sourceIds === undefined ? current.sourceIds : sourceList(patch.sourceIds),
    updatedAt: new Date().toISOString()
  };
  if (current.text === next.text && stable(current.sourceIds) === stable(next.sourceIds)) return;
  n.sections[id] = next;
  invalidate(n, true);
}
export function updateSection(n, id, patch) { assignSection(n, id, patch); }
export function updateReadingDraft(n, id, value) {
  if(!['principle', 'scheme', 'results'].includes(id)) throw Error('阅读任务无效。');
  const next = cleanText(value, '原文摘录', 4000), entry = n.reading[id];
  if(entry.draft === next) return;
  if(entry.review && !entry.reviewHistory.some(item => item.review?.at === entry.review.at)) entry.reviewHistory.push({draft: entry.draft, review: copy(entry.review)});
  entry.review = null;
  entry.draft = next;
}
export function acceptPaperReview(n, id, response) {
  const entry = n.reading?.[id], source = {R1: 'Pei2019', R2: 'Zhang2015', R3: 'Niu2024'}[n.route];
  if(!entry || response?.mode !== 'model' || response.accepted !== true || response.source_id !== source ||
     !/^[a-f0-9]{64}$/.test(response.source_sha256) || typeof response.evidence !== 'string' ||
     response.evidence.length < 20 || !entry.draft.includes(response.evidence) ||
     !Array.isArray(response.pages) || !response.pages.length || response.pages.some(p => !Number.isInteger(p) || p < 1 || p > 1000)) throw Error('AI摘录核对信息不完整；原文和练习记录已保留。');
  const steps = response.steps ?? [];
  if(!Array.isArray(steps) || steps.length > 5 || steps.some(x => typeof x !== 'string' || x.length < 10 || x.length > 500 || !entry.draft.includes(x))) throw Error('AI提取的步骤无法在所贴原文中定位；不影响继续实验。');
  if(entry.review && entry.review.sourceId === source && entry.review.sourceSha256 === response.source_sha256 && entry.review.evidence === response.evidence && stable(entry.review.pages) === stable(response.pages) && stable(entry.review.steps || []) === stable(steps)) return;
  if(entry.review && !entry.reviewHistory.some(item => item.review?.at === entry.review.at)) entry.reviewHistory.push({draft: entry.draft, review: copy(entry.review)});
  entry.review = {sourceId: source, sourceSha256: response.source_sha256, pages: response.pages.slice(0, 20), evidence: response.evidence.slice(0, 1000), steps: copy(steps), at: new Date().toISOString(), teacherApproved: false};
}
export function updateReportInfo(n, patch) {
  const next = {...n.reportInfo};
  for(const key of ['name', 'studentId', 'date']) if(patch[key] !== undefined) next[key] = cleanText(patch[key], key, 120);
  if(stable(next) === stable(n.reportInfo)) return;
  n.reportInfo = next;
  invalidate(n, false);
}
const CHECK_KEYS = new Set(['purposeProduct', 'purposeEvidence', 'structureChange', 'structureSite', 'comparisonRoutes', 'comparisonSources', 'catalysisEvidence', 'reviewChecklist', 'reviewOutcome', 'identificationEvidence', 'comparisonEvidence']);
function cleanChecks(value) {
  const result = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return result;
  for (const [key, item] of Object.entries(value)) {
    if (!CHECK_KEYS.has(key)) continue;
    if (Array.isArray(item)) result[key] = [...new Set(item.filter(x => typeof x === 'string').map(x => x.slice(0, 200)))].slice(0, 12);
    else if (typeof item === 'string') result[key] = item.slice(0, 200);
  }
  return result;
}
export function updateChecks(n, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch) || Object.keys(patch).some(key => !CHECK_KEYS.has(key))) throw Error('结构化核对字段无效。');
  if (patch.purposeProduct !== undefined && !['', 'isoquercitrin'].includes(patch.purposeProduct)) throw Error('目标分子核对不匹配。');
  if (patch.purposeEvidence !== undefined && (!Array.isArray(patch.purposeEvidence) || patch.purposeEvidence.some(id => !['identity', 'process'].includes(id)))) throw Error('目标证据核对不匹配。');
  const next = {...n.checks, ...cleanChecks(patch)};
  if (stable(next) === stable(n.checks)) return;
  n.checks = next;
  invalidate(n, !Object.keys(patch).every(key => ['identificationEvidence', 'comparisonEvidence'].includes(key)));
}
export function updateInquiry(n, patch) {
  const next = {...n.inquiry};
  for (const key of ['groupId', 'variable', 'metric', 'criterion']) if (patch[key] !== undefined) next[key] = cleanText(patch[key], key, 1000);
  if (stable(next) === stable(n.inquiry)) return;
  n.inquiry = next;
  invalidate(n, true);
}
export function updateInquiryResponse(n, value) {
  const next = cleanText(value, '回应初始问题', 8000);
  if(next === n.inquiryResponse) return;
  n.inquiryResponse = next;
  invalidate(n, false);
}
export function updateCalculation(n, patch) {
  const next = {...n.calculation};
  for (const key of ['mode', 'value', 'unit', 'gap']) if (patch[key] !== undefined) next[key] = cleanText(patch[key], key, 1000);
  if (!['amount', 'uncomputable'].includes(next.mode)) throw Error('计算类型无效。');
  if (stable(next) === stable(n.calculation)) return;
  n.calculation = next;
  invalidate(n, true);
}
export function updatePlan(n, patch, deviationReason = '') {
  const next = {...n.plan};
  for (const key of PLAN_FIELDS) if (patch[key] !== undefined) next[key] = cleanText(patch[key], key, 2000);
  if (stable(next) === stable(n.plan)) return;
  const changed = PLAN_FIELDS.filter(key => next[key] !== n.plan[key]);
  const baseline = n.confirmedVersion || n.versions.findLast(v => v.kind === 'confirmed');
  if (baseline && changed.length) {
    const reason = cleanText(deviationReason, '偏差原因', 2000).trim();
    if (!reason) throw Error('修改已确认计划时必须填写偏差原因。');
    for (const field of changed) n.deviations.push({field, from: n.plan[field], to: next[field], reason, sourceFingerprint: baseline.fingerprint, at: new Date().toISOString()});
    n.deviations = n.deviations.slice(-40);
  }
  n.plan = next;
  invalidate(n, true);
}
export function updateFinal(n, patch) {
  const next = {...n.final};
  for (const key of FINAL_FIELDS) if (patch[key] !== undefined) next[key] = cleanText(patch[key], key);
  if (stable(next) === stable(n.final)) return;
  n.final = next;
  invalidate(n, false);
}
export function saveAnalysisDraft(n, patch) {
  if(patch.evidenceId !== undefined && patch.evidenceId !== n.analysisDraft.evidenceId) {
    const previous = n.analysisDraft;
    if(previous.evidenceId && (previous.extraction || previous.interpretation)) n.analysisDrafts[previous.evidenceId] = copy(previous);
    n.analysisDraft = Object.hasOwn(n.analysisDrafts, patch.evidenceId) ? copy(n.analysisDrafts[patch.evidenceId]) : emptyDraft();
    delete n.analysisDrafts[patch.evidenceId];
  }
  const next = {...n.analysisDraft};
  for (const key of ['evidenceId', 'extraction', 'calculationId', 'interpretation']) if (patch[key] !== undefined) next[key] = cleanText(patch[key], key);
  n.analysisDraft = next;
  const fields = ['extraction', 'interpretation'].filter(key => patch[key] !== undefined).map(key => 'analysis.' + next.evidenceId + '.' + key);
  if(fields.length) n.referenceDraftFields = [...new Set([...(n.referenceDraftFields || []), ...fields])].slice(-512);
}
export function addAnnotation(n, {sectionId, annotationId, text: body, mode = 'model'}) {
  if (!SECTION_IDS.includes(sectionId) && !['analysis', 'final'].includes(sectionId)) throw Error('批注章节无效。');
  const id = cleanText(annotationId, '批注ID', 120), content = cleanText(body, '批注', 3000).trim();
  if (!id || !content) throw Error('批注内容为空。');
  n.annotations[id] = {sectionId, text: content, mode: mode === 'model' ? 'model' : 'system', revision: n.revision, at: new Date().toISOString()};
  n.annotations = Object.fromEntries(Object.entries(n.annotations).slice(-40));
  return n.annotations[id];
}
export function validSmartGrade(g) {
  return !!g && [0, 0.25, 0.5, 0.75, 1].includes(g.ratio) && typeof g.reason === 'string' && g.reason.length <= 1000 && Number.isInteger(g.hitCount) && Number.isInteger(g.criteriaCount) && g.criteriaCount >= 1 && g.criteriaCount <= 20 && g.hitCount >= 0 && g.hitCount <= g.criteriaCount;
}
export function recordSmartGrade(n, id, grade) {
  if (!SMART_TASK_IDS.includes(id)) throw Error('该目标不使用智能评分。');
  if (!grade || ![0, 0.25, 0.5, 0.75, 1].includes(grade.ratio) || typeof grade.reason !== 'string') throw Error('智能评分无效。');
  const hitCount = grade.hitCount ?? 0, criteriaCount = grade.criteriaCount ?? 1;
  if (!Number.isInteger(hitCount) || !Number.isInteger(criteriaCount) || criteriaCount < 1 || criteriaCount > 20 || hitCount < 0 || hitCount > criteriaCount) throw Error('智能评分要点无效。');
  n.aiGrades[id] = {ratio: grade.ratio, reason: grade.reason.slice(0, 1000), hitCount, criteriaCount, revision: n.revision, at: new Date().toISOString()};
}
function requirePlan(n, route) {
  if(n.guidedReading) {
    if(!ROUTES.has(route) || n.route !== route) throw Error('报告路线与当前选择不一致。');
    for(const key of ['volume', 'concentration', 'temperature', 'ph', 'duration', 'samples', 'control', 'conditionGroupId']) if(!String(n.plan[key]).trim()) throw Error(`计划缺少 ${key}。`);
    return;
  }
  for (const id of SECTION_IDS) {
    if (!n.sections[id].text.trim()) throw Error(`请先完成预习报告章节：${id}。`);
  }
  for (const id of ['reactionSystem', 'conditions']) if (!n.sections[id].sourceIds.includes({R1: 'Pei2019', R2: 'Zhang2015', R3: 'Niu2024'}[route])) throw Error('反应体系与条件必须关联原文来源。');
  for (const key of ['groupId', 'variable', 'metric', 'criterion']) if (!n.inquiry[key].trim()) throw Error('请完成实验组、变量、指标和判据。');
  for (const key of ['volume', 'concentration', 'temperature', 'ph', 'duration', 'samples', 'control', 'conditionGroupId']) if (!String(n.plan[key]).trim()) throw Error(`计划缺少 ${key}。`);
  if (n.calculation.mode === 'amount') {
    if (!Number.isFinite(Number(n.calculation.value)) || Number(n.calculation.value) <= 0 || !n.calculation.unit.trim()) throw Error('请填写计算结果与单位；缺条件时改为不可计算并说明缺口。');
  } else if (!n.calculation.gap.trim()) throw Error('不可计算时必须说明缺失前提。');
  if (!ROUTES.has(route) || n.route !== route) throw Error('报告路线与当前选择不一致。');
}
export function confirmNotebook(n, route) {
  requirePlan(n, route);
  const snapshot = {route, sections: copy(n.sections), inquiry: copy(n.inquiry), calculation: copy(n.calculation), plan: copy(n.plan), ...(n.guidedReading ? {reading: copy(n.reading)} : {})};
  const fingerprint = notebookFingerprint(snapshot);
  if (n.confirmedVersion?.fingerprint === fingerprint) return n.confirmedVersion;
  const version = {id: `notebook-v${n.versions.length + 1}`, kind: 'confirmed', version: n.versions.length + 1, revision: n.revision, fingerprint, at: new Date().toISOString(), ...snapshot};
  deepFreeze(version);
  n.versions.push(version);
  n.confirmedVersion = version;
  return version;
}
export function recordAnalysis(n, entry, context = null) {
  const evidenceId = cleanText(entry?.evidenceId, '证据ID', 120).trim();
  const calculationId = cleanText(entry?.calculationId ?? '', '计算ID', 120).trim();
  const interpretation = cleanText(entry?.interpretation, '分析解释').trim();
  const extraction = cleanText(entry?.extraction ?? n.analysisDraft.extraction ?? '', '数据提取');
  if (!evidenceId || !interpretation) throw Error('请选择证据并写明解释与边界。');
  let calculationVerified = false, calculationStatus = calculationId ? 'unchecked' : 'not_applicable', calculationReceipt = null, evidence = null;
  if(context) {
    evidence = context.catalog.evidence.find(x => x.evidence_id === evidenceId);
    if(!evidence) throw Error('未知文献证据。');
    if(calculationId) {
      const formula = CALC_WHITELIST.find(x => x.id === calculationId);
      if(!formula?.evidenceIds.includes(evidenceId)) throw Error('计算与证据不匹配。');
      const result = compute(calculationId, context.records);
      calculationVerified = result.result !== null;
      calculationStatus = result.result === null ? 'uncomputable' : 'verified';
      calculationReceipt = {id: result.id, expression: result.expression, substituted: result.substituted, result: result.result, unit: result.unit, note: result.note, dataNature: result.dataNature, source_id: evidence.source_id, source_sha256: evidence.source_sha256, locator: evidence.locator};
    }
  }
  const formulaAvailable = CALC_WHITELIST.some(formula => formula.evidenceIds.includes(evidenceId));
  n.analysis.entries.push({evidenceId, sourceId: evidence?.source_id ?? null, conditionGroupIds: copy(evidence?.condition_group_ids ?? []), formulaAvailable, calculationVerified, calculationStatus, calculationReceipt, calculationId: calculationId || null, extraction, interpretation, at: new Date().toISOString()});
  n.analysis.entries = n.analysis.entries.slice(-60);
  n.analysisDraft = emptyDraft();
  invalidate(n, false);
  return n.analysis.entries.at(-1);
}
export function hasVerifiedAnalysisCalculation(n) {
  return n.analysis.entries.some(x => {
    const gap = /不可计算|缺.+前提|缺.+条件|缺.+时间窗|缺.+体积/.test(x.interpretation);
    return x.calculationVerified === true || (x.calculationStatus === 'uncomputable' && gap) || (!x.calculationId && x.formulaAvailable === false && gap);
  });
}
function requireFinal(n) {
  if (!n.confirmedVersion) throw Error('请先确认预习报告与实验计划。');
  if (!n.analysis.entries.length) throw Error('请先把至少一条文献分析写入报告。');
  if (!hasVerifiedAnalysisCalculation(n)) throw Error('请完成一项登记计算，或对有真实缺口的条目说明不可计算。');
  if(n.guidedReading) {
    if(!n.final.conclusion.trim()) throw Error('请写出综合实验结论。');
    return;
  }
  if (!n.inquiryResponse.trim()) throw Error('请直接回应第九步的初始问题，再提交终稿。');
  for (const key of FINAL_FIELDS) if (!String(n.final[key]).trim()) throw Error(`最终报告缺少 ${key}。`);
}
export function submitNotebook(n, finalPatch = null) {
  if (finalPatch) {
    updateFinal(n, finalPatch);
  }
  requireFinal(n);
  const snapshot = {
    route: n.route, reportInfo: copy(n.reportInfo), confirmedFingerprint: n.confirmedVersion.fingerprint, final: copy(n.final), analysis: copy(n.analysis.entries),
    responseToInquiry: n.inquiryResponse, deviations: copy(n.deviations), execution: copy(n.execution), gradingRevision: n.revision
  };
  const version = {
    id: `notebook-v${n.versions.length + 1}`, kind: 'final', version: n.versions.length + 1, revision: n.revision,
    fingerprint: notebookFingerprint(snapshot), at: new Date().toISOString(), ...snapshot
  };
  if(n.finalSubmission?.fingerprint === version.fingerprint) return n.finalSubmission;
  deepFreeze(version);
  n.versions.push(version);
  n.finalSubmission = version;
  return version;
}
export function addManualReview(n, review) {
  if (!n.finalSubmission || review?.reportFingerprint !== n.finalSubmission.fingerprint) throw Error('人工终评与终稿指纹不匹配。');
  const scores = review.scores ?? {};
  if (Object.keys(scores).sort().join(',') !== ['21', '22', '23', '24'].join(',')) throw Error('人工终评须包含21—24四项分值。');
  for (const id of ['21', '22', '23', '24']) {
    const max = id === '24' ? 10 : 4, value = scores[id];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max || Math.round(value * 4) !== value * 4) throw Error(`人工终评分值无效：${id}。`);
  }
  if(review.reportBreakdown) {
    const b = review.reportBreakdown;
    for(const [key, max] of Object.entries({conclusion: 6, format: 2, reflection: 1, engineering: 1})) {
      if(typeof b[key] !== 'number' || b[key] < 0 || b[key] > max) throw Error('第24项细分分值无效。');
    }
    if(Object.values(b).reduce((a, v) => a + v, 0) !== scores['24']) throw Error('第24项细分与总值不一致。');
  }
  const reviewer = cleanText(review.reviewer, '录入人自述', 200).trim(), rationale = cleanText(review.rationale, '评分依据', 4000).trim();
  if (!reviewer || !rationale) throw Error('人工终评需要录入人自述和评分依据。');
  for (const item of n.manualReviews) item.active = false;
  const saved = {reportFingerprint: review.reportFingerprint, reviewer, rationale, scores: copy(scores), reportBreakdown: review.reportBreakdown ? copy(review.reportBreakdown) : null, at: new Date().toISOString(), active: true, authenticated: false, teacherApproved: false};
  n.manualReviews.push(saved);
  n.manualReviews = n.manualReviews.slice(-12);
  return saved;
}
export function notebookScoreStatus(n) {
  if (!n.finalSubmission) return 'in_progress';
  const smartComplete = SMART_TASK_IDS.every(id => validSmartGrade(n.aiGrades[id]) && n.aiGrades[id].revision === n.finalSubmission.revision);
  if (!smartComplete) return 'pending_smart';
  const manual = n.manualReviews.some(review => review.active && review.reportFingerprint === n.finalSubmission.fingerprint);
  return manual ? 'graded' : 'pending_manual';
}
function hydrateCalculationReceipt(value, id) {
  if(value == null) return null;
  if(value.id !== id || !CALC_WHITELIST.some(x => x.id === id) || !SOURCES.has(value.source_id) || !(/^[a-f0-9]{64}$/).test(value.source_sha256) || !(value.result === null || typeof value.result === 'number' && Number.isFinite(value.result)) || value.dataNature !== (value.result === null ? 'uncomputable' : 'derived_from_literature')) throw Error('文献计算记录损坏。');
  return Object.fromEntries(['id', 'expression', 'substituted', 'result', 'unit', 'note', 'dataNature', 'source_id', 'source_sha256', 'locator'].map(key => [key, key === 'result' ? value.result : cleanText(value[key], `计算记录${key}`, 2000)]));
}
function validateExecution(value, route) {
  if(value == null) return;
  if(!Array.isArray(value.observations) || value.observations.length || value.quantitative_result !== null || !Array.isArray(value.samples) || value.samples.some(x => x.observation !== null || x.quantitative_result !== null) || !validBenchState(value.bench, route)) throw Error('报告执行快照包含不支持的观测或损坏动作。');
  if(value.journey !== undefined) {
    if(!value.journey || typeof value.journey !== 'object' || Array.isArray(value.journey) || Object.keys(value.journey).sort().join(',') !== 'R1,R2,R3') throw Error('三篇实验快照损坏。');
    for(const id of ['R1', 'R2', 'R3']) {
      const part = value.journey[id];
      if(!part || !part.plan || !validBenchState(part.bench, id) || !Array.isArray(part.samples) || part.samples.some(x => x.observation !== null || x.quantitative_result !== null) || !Array.isArray(part.analysis) || !part.analysis.length || !/^fnv1a64:[0-9a-f]{16}$/.test(part.confirmedFingerprint || '')) throw Error('单篇实验快照损坏或包含不支持的观测。');
    }
  }
}
function hydrateReadingReview(review, route, draft, requireExcerptMatch = false) {
  const source = {R1: 'Pei2019', R2: 'Zhang2015', R3: 'Niu2024'}[route], steps = review?.steps ?? [];
  if(!review || review.sourceId !== source || !/^[a-f0-9]{64}$/.test(review.sourceSha256) || typeof review.evidence !== 'string' || review.evidence.length < 20 ||
     !Array.isArray(review.pages) || !review.pages.length || review.pages.length > 20 || review.pages.some(p => !Number.isInteger(p) || p < 1 || p > 1000) ||
     !Array.isArray(steps) || steps.length > 5 || steps.some(x => typeof x !== 'string' || x.length < 10 || x.length > 500) ||
     requireExcerptMatch && (!draft.includes(review.evidence) || steps.some(x => !draft.includes(x)))) throw Error('AI摘录核对审计记录损坏。');
  return {...copy(review), sourceId: source, sourceSha256: review.sourceSha256, pages: review.pages.slice(), evidence: review.evidence.slice(0, 1000), steps: copy(steps), at: text(review.at, 40), teacherApproved: false};
}
function hydrateVersion(value, kind) {
  if (!value || value.kind !== kind || typeof value.fingerprint !== 'string' || !Number.isInteger(value.revision)) return null;
  if(value.kind === 'final') validateExecution(value.execution, value.route);
  return deepFreeze(copy(value));
}
export function hydrateNotebook(value, route = null) {
  const n = freshNotebook(ROUTES.has(route) ? route : null);
  if (value === undefined || value === null) return n;
  if (!value || value.version !== NOTEBOOK_VERSION || typeof value !== 'object' || Array.isArray(value)) throw Error('实验笔记本版本不支持。');
  n.route = ROUTES.has(value.route) ? value.route : n.route;
  n.guidedReading = value.guidedReading === true;
  for(const id of ['principle', 'scheme', 'results']) {
    const input = value.reading?.[id];
    if(!input) continue;
    if(typeof input.draft !== 'string' || input.draft.length > 4000) throw Error('文献摘录损坏。');
    n.reading[id].draft = input.draft;
    if(input.review) n.reading[id].review = hydrateReadingReview(input.review, n.route, input.draft);
    if(input.reviewHistory !== undefined) {
      if(!Array.isArray(input.reviewHistory)) throw Error('AI摘录核对历史记录损坏。');
      n.reading[id].reviewHistory = input.reviewHistory.map(item => {
        if(!item || typeof item.draft !== 'string' || item.draft.length > 4000) throw Error('AI摘录核对历史记录损坏。');
        return {draft: item.draft, review: hydrateReadingReview(item.review, n.route, item.draft, true)};
      });
    }
  }
  if(Array.isArray(value.referenceDraftFields)) n.referenceDraftFields = [...new Set(value.referenceDraftFields.filter(x => typeof x === 'string' && x.length <= 250))].slice(-512);
  n.revision = Number.isSafeInteger(value.revision) && value.revision >= 0 ? value.revision : 0;
  for(const key of ['name', 'studentId', 'date']) n.reportInfo[key] = text(value.reportInfo?.[key], 120);
  for (const id of SECTION_IDS) {
    const section = value.sections?.[id];
    if (!section || typeof section.text !== 'string' || section.text.length > 8000) throw Error('实验笔记本章节损坏。');
    n.sections[id] = {text: section.text, sourceIds: sourceList(section.sourceIds), updatedAt: typeof section.updatedAt === 'string' ? section.updatedAt : null};
  }
  for (const key of ['groupId', 'variable', 'metric', 'criterion']) n.inquiry[key] = text(value.inquiry?.[key], 1000);
  n.inquiryResponse = text(value.inquiryResponse);
  const mode = value.calculation?.mode;
  n.calculation = {mode: ['amount', 'uncomputable'].includes(mode) ? mode : 'amount', value: text(value.calculation?.value, 1000), unit: text(value.calculation?.unit, 1000) || 'μmol', gap: text(value.calculation?.gap, 1000)};
  for (const key of PLAN_FIELDS) n.plan[key] = text(value.plan?.[key], 2000);
  for (const key of FINAL_FIELDS) n.final[key] = text(value.final?.[key]);
  n.checks = cleanChecks(value.checks);
  n.execution = value.execution ? copy(value.execution) : null;
  validateExecution(n.execution, n.route);
  n.annotations = copy(value.annotations ?? {});
  const draft = value.analysisDraft ?? {};
  n.analysisDraft = {evidenceId: text(draft.evidenceId, 120), extraction: text(draft.extraction), calculationId: text(draft.calculationId, 120), interpretation: text(draft.interpretation)};
  n.analysisDrafts = Object.fromEntries(Object.entries(value.analysisDrafts || {}).slice(-88).filter(([key, x]) => typeof key === 'string' && x && typeof x === 'object').map(([key, x]) => [key, {evidenceId: key.slice(0, 120), extraction: text(x.extraction), calculationId: text(x.calculationId, 120), interpretation: text(x.interpretation)}]));
  const entries = Array.isArray(value.analysis?.entries) ? value.analysis.entries : [];
  n.analysis.entries = entries.slice(-60).filter(entry => entry && typeof entry.evidenceId === 'string' && typeof entry.interpretation === 'string').map(entry => ({
    evidenceId: entry.evidenceId.slice(0, 120),
    sourceId: typeof entry.sourceId === 'string' ? entry.sourceId : null,
    conditionGroupIds: Array.isArray(entry.conditionGroupIds) ? entry.conditionGroupIds.filter(x => typeof x === 'string').slice(0, 20) : [],
    formulaAvailable: entry.formulaAvailable === true,
    calculationId: typeof entry.calculationId === 'string' ? entry.calculationId.slice(0, 120) : null,
    extraction: text(entry.extraction),
    calculationVerified: entry.calculationVerified === true,
    calculationReceipt: hydrateCalculationReceipt(entry.calculationReceipt, entry.calculationId),
    calculationStatus: ['verified', 'uncomputable', 'unchecked', 'not_applicable'].includes(entry.calculationStatus) ? entry.calculationStatus : entry.calculationVerified === true ? 'verified' : 'not_applicable',
    interpretation: entry.interpretation.slice(0, 8000),
    at: text(entry.at, 40)
  }));
  for (const id of SMART_TASK_IDS) {
    const grade = value.aiGrades?.[id];
    if (validSmartGrade(grade) && Number.isSafeInteger(grade.revision)) n.aiGrades[id] = {ratio: grade.ratio, reason: text(grade.reason, 1000), hitCount: grade.hitCount, criteriaCount: grade.criteriaCount, revision: grade.revision, at: text(grade.at, 40)};
  }
  n.deviations = (Array.isArray(value.deviations) ? value.deviations : []).slice(-40).filter(item => item && PLAN_FIELDS.includes(item.field) && typeof item.reason === 'string').map(item => ({field: item.field, from: text(item.from, 2000), to: text(item.to, 2000), reason: item.reason.slice(0, 2000), sourceFingerprint: text(item.sourceFingerprint, 120), at: text(item.at, 40)}));
  n.routeHistory = (Array.isArray(value.routeHistory) ? value.routeHistory : []).slice(-3).map(item => {
    const result = copy(item);
    delete result.routeHistory;
    return result;
  });
  n.versions = (Array.isArray(value.versions) ? value.versions : []).slice(-40).filter(item => item && ['confirmed', 'final'].includes(item.kind)).map(copy);
  n.confirmedVersion = hydrateVersion(value.confirmedVersion, 'confirmed');
  n.finalSubmission = hydrateVersion(value.finalSubmission, 'final');
  if(n.route !== route && route !== null) throw Error('笔记本与当前路线不一致。');
  if(n.finalSubmission && n.finalSubmission.revision !== n.revision) throw Error('终稿与当前报告修订号不一致。');
  n.manualReviews = (Array.isArray(value.manualReviews) ? value.manualReviews : []).slice(-12).filter(item => item && typeof item.reportFingerprint === 'string').map(item => {
    for(const id of ['21', '22', '23', '24']) {
      const score = item.scores?.[id];
      if(typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > (id === '24' ? 10 : 4)) throw Error('人工终评记录损坏。');
    }
    return {...copy(item), active: item.active === true && item.reportFingerprint === n.finalSubmission?.fingerprint, authenticated: false, teacherApproved: false};
  });
  return n;
}
export function notebookReviewPackage(n, run = null) {
  if (!n.finalSubmission) throw Error('尚未提交终稿。');
  return copy({schema: 'flavoglycolab.notebook-review.v1', execution: run ? {plan: run.plan, bench: run.benchV53, samples: run.samples} : n.execution, report: n.finalSubmission, sections: n.sections, inquiry: n.inquiry, calculation: n.calculation, analysis: n.analysis.entries, aiGrades: n.aiGrades, manualReviews: n.manualReviews, teacherApproved: false});
}
