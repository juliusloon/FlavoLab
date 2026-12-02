import type {
  AdditionPreview, ContainerLedger, EvidenceKind, LedgerPolicy, LedgerReadouts,
  LedgerTransfer, ReagentLot, ScientificValue, ValidationIssue, WithdrawalPreview,
} from './types.ts'

type Values = Record<string, ScientificValue>
type Limits = Pick<ContainerLedger, 'id' | 'runId' | 'groupId' | 'capacityUl' | 'maxWorkingVolumeUl' | 'targetVolumeUl'>
const DMSO = 'DMSO'
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
const nonnegative = (n: unknown): n is number => finite(n) && n >= 0
const own = <T>(map: Record<string, T>, id: string): T | undefined =>
  Object.hasOwn(map, id) ? map[id] : undefined
function put<T>(map: Record<string, T>, key: string, value: T): void {
  Object.defineProperty(map, key, { value, enumerable: true, configurable: true, writable: true })
}
const exceeds = (a: number, b: number): boolean => a > b + 1e-12 * Math.max(1, Math.abs(a), Math.abs(b))
const unique = (values: string[]): string[] => [...new Set(values)]
function value(n: number | null, unit: string, reasons: string[] = [], deps: string[] = [],
  kind: EvidenceKind = 'nominal', status: ScientificValue['status'] = 'missing'): ScientificValue {
  const valid = n !== null && finite(n)
  return {
    value: valid ? n : null, unit, status: valid ? 'known' : n !== null ? 'invalid' : status,
    kind, reasonCodes: unique([...reasons, ...(n !== null && !valid ? ['numeric.non_finite'] : [])]),
    dependsOn: unique(deps), asOfVirtualMs: null,
  }
}
function usable(v: ScientificValue): boolean {
  return v.status === 'known' && nonnegative(v.value)
}
function derive(inputs: ScientificValue[], unit: string, fn: (numbers: number[]) => number,
  extraReasons: string[] = []): ScientificValue {
  const reasons = unique([...inputs.flatMap(v => v.reasonCodes), ...extraReasons])
  const deps = inputs.flatMap(v => v.dependsOn)
  const kind = inputs.some(v => v.kind === 'teaching_fixture') ? 'teaching_fixture' : 'nominal'
  if (extraReasons.length || inputs.some(v => !usable(v))) {
    return value(null, unit, reasons.length ? reasons : ['input.unknown'], deps, kind,
      inputs.some(v => v.status === 'invalid') ? 'invalid' : 'missing')
  }
  return value(fn(inputs.map(v => v.value as number)), unit, reasons, deps, kind)
}
function clean(v: ScientificValue): ScientificValue {
  return derive([v], v.unit, ([n]) => n)
}
function empty(unit: string): ScientificValue { return value(0, unit) }
function add(a: ScientificValue, b: ScientificValue): ScientificValue {
  return derive([a, b], a.unit, ([x, y]) => x + y)
}
function ratio(a: ScientificValue, volume: ScientificValue, unit: string, multiplier = 1): ScientificValue {
  return derive([a, volume], unit, ([amount, v]) => amount / v * multiplier,
    volume.value === 0 ? ['volume.zero'] : [])
}
function mapValues(map: Values, fn: (v: ScientificValue, id: string) => ScientificValue): Values {
  return Object.fromEntries(Object.entries(map).map(([id, v]) => [id, fn(v, id)]))
}
function unknown(v: ScientificValue, reason: string): ScientificValue {
  return value(null, v.unit, [...v.reasonCodes, reason], v.dependsOn, v.kind)
}
function allValues(ledger: ContainerLedger): ScientificValue[] {
  return [ledger.nominalVolumeUl, ...Object.values(ledger.soluteAmountsNmol),
    ...Object.values(ledger.solventVolumesUl), ...Object.values(ledger.enzymeActivitiesMu)]
}
function refreshComposition(ledger: ContainerLedger): void {
  if (ledger.compositionStatus !== 'reaction_unknown') {
    ledger.compositionStatus = ledger.unknownSolventComposition || allValues(ledger).some(v => !usable(v))
      ? 'partly_unknown' : 'known'
  }
}
function issue(issues: ValidationIssue[], ruleId: string, message: string,
  severity: ValidationIssue['severity'] = 'block'): void {
  issues.push({ ruleId, severity, message })
}
function checkLedger(ledger: ContainerLedger, issues: ValidationIssue[]): void {
  for (const [id, n] of Object.entries({
    capacityUl: ledger.capacityUl, maxWorkingVolumeUl: ledger.maxWorkingVolumeUl,
    targetVolumeUl: ledger.targetVolumeUl,
  })) if (!finite(n) || n <= 0) issue(issues, 'ledger.invalid_limit', `${id} 必须为有限正数。`)
  if (ledger.maxWorkingVolumeUl > ledger.capacityUl || ledger.targetVolumeUl > ledger.maxWorkingVolumeUl) {
    issue(issues, 'ledger.invalid_limits', '工作体积不能超过容器容量，方案目标不能超过工作体积。')
  }
  if (!Number.isSafeInteger(ledger.revision) || ledger.revision < 0) {
    issue(issues, 'ledger.invalid_revision', '账本 revision 无效。')
  }
  for (const v of allValues(ledger)) {
    if ((v.value !== null && !nonnegative(v.value)) || v.status === 'invalid' ||
        (v.status === 'known' && v.value === null)) {
      issue(issues, 'ledger.invalid_value', '账本含负数、非有限值或无效 ScientificValue。')
    }
  }
  if (!usable(ledger.nominalVolumeUl)) issue(issues, 'ledger.volume_unknown', '名义体积未知，无法执行体积转移。')
  const v = ledger.nominalVolumeUl.value
  if (v !== null && (exceeds(v, ledger.capacityUl) || exceeds(v, ledger.maxWorkingVolumeUl))) {
    issue(issues, 'ledger.volume_exceeded', '现有体积已超过容器容量或工作体积。')
  }
  if (ledger.dmsoBudgetUl !== null && !nonnegative(ledger.dmsoBudgetUl)) {
    issue(issues, 'policy.invalid_budget', 'DMSO 预算必须为有限非负数或 null。')
  }
  const solvents = Object.values(ledger.solventVolumesUl)
  if (v !== null && solvents.every(usable) &&
      exceeds(solvents.reduce((sum, item) => sum + (item.value ?? 0), 0), v)) {
    issue(issues, 'ledger.solvent_volume_exceeded', '已知溶剂体积之和超过名义总体积。')
  }
}
function checkTransfer(ledger: ContainerLedger, volumeUl: number, policy: LedgerPolicy,
  issues: ValidationIssue[]): void {
  checkLedger(ledger, issues)
  if (!finite(volumeUl) || volumeUl <= 0) issue(issues, 'transfer.invalid_volume', '转移体积必须为有限正数。')
  if (!finite(policy.minTransferUl) || policy.minTransferUl <= 0 ||
      !finite(policy.maxTransferUl) || policy.maxTransferUl < policy.minTransferUl) {
    issue(issues, 'transfer.invalid_range', '必须提供有效的移液量程。')
  } else if (volumeUl < policy.minTransferUl || volumeUl > policy.maxTransferUl) {
    issue(issues, 'transfer.out_of_range', `转移体积不在 ${policy.minTransferUl}–${policy.maxTransferUl} μL 量程内。`)
  }
  if (policy.dmsoBudgetUl !== null && !nonnegative(policy.dmsoBudgetUl)) {
    issue(issues, 'policy.invalid_budget', 'DMSO 预算必须为有限非负数或 null。')
  }
}
function blocked(issues: ValidationIssue[]): boolean { return issues.some(i => i.severity === 'block') }

// Explicit v1 defaults: empty, unmixed, unreacted; no assumed experimental recipe.
// Physical limits and instrument range are always supplied by the caller.
export function createContainerLedger(config: Limits & { dmsoBudgetUl?: number | null }): ContainerLedger {
  const ledger: ContainerLedger = {
    ...config, schemaVersion: 1, dmsoBudgetUl: config.dmsoBudgetUl ?? null,
    nominalVolumeUl: empty('μL'), soluteAmountsNmol: {}, solventVolumesUl: { DMSO: empty('μL') },
    enzymeActivitiesMu: {}, cumulativeInputs: [], cumulativeOutputs: [], mixed: false,
    compositionStatus: 'known', revision: 0, unknownSolventComposition: false,
    cumulativeSoluteInputsNmol: {}, cumulativeEnzymeInputsMu: {}, activityDefinitions: {}, transfers: [],
  }
  const issues: ValidationIssue[] = []
  checkLedger(ledger, issues)
  if (blocked(issues)) throw new LedgerCommitError(issues)
  return ledger
}

export function calculateLedgerReadouts(ledger: ContainerLedger): LedgerReadouts {
  const volume = clean(ledger.nominalVolumeUl)
  const reaction = ledger.compositionStatus === 'reaction_unknown'
  const dmso = ledger.unknownSolventComposition
    ? unknown(own(ledger.solventVolumesUl, DMSO) ?? empty('μL'), 'solvent.composition_unknown')
    : clean(own(ledger.solventVolumesUl, DMSO) ?? empty('μL'))
  const target = value(ledger.targetVolumeUl > 0 ? ledger.targetVolumeUl : null, 'μL', ['plan.target_volume'])
  const remaining = (limit: number): ScientificValue =>
    derive([value(nonnegative(limit) ? limit : null, 'μL'), volume], 'μL', ([l, v]) => l - v)
  const budget = value(ledger.dmsoBudgetUl, 'μL',
    ledger.dmsoBudgetUl === null ? ['dmso.budget_unset'] : [])
  return {
    nominalVolumeUl: volume,
    soluteConcentrationsMm: mapValues(ledger.soluteAmountsNmol, v =>
      ratio(reaction ? unknown(v, 'reaction.actual_balance_unknown') : v, volume, 'mM')),
    enzymeActivityConcentrationsMuPerMl: mapValues(ledger.enzymeActivitiesMu, v =>
      ratio(reaction ? unknown(v, 'reaction.activity_unknown') : v, volume, 'mU/mL', 1000)),
    dmsoVolumeUl: dmso,
    dmsoPercent: ratio(dmso, volume, '%', 100),
    dmsoPercentAtTarget: ratio(dmso, target, '%', 100),
    dmsoBudgetUl: budget,
    dmsoBudgetRemainingUl: derive([budget, dmso], 'μL', ([b, d]) => b - d),
    capacityRemainingUl: remaining(ledger.capacityUl),
    workingVolumeRemainingUl: remaining(ledger.maxWorkingVolumeUl),
    targetVolumeRemainingUl: remaining(ledger.targetVolumeUl),
  }
}

function checkLot(lot: ReagentLot, volumeUl: number, issues: ValidationIssue[]): void {
  if (lot.physicalForm !== 'solution') {
    issue(issues, 'lot.unsupported_form', '固体、悬液和预制材料需要专用定量方法，不能按溶液移液计算。')
  }
  if (lot.availableVolumeUl === null) issue(issues, 'lot.stock_unknown', '库存未知，不能确认本次转移。')
  else if (!nonnegative(lot.availableVolumeUl)) issue(issues, 'lot.invalid_stock', '库存必须为有限非负数。')
  else if (volumeUl > lot.availableVolumeUl) issue(issues, 'lot.insufficient_stock', '母液库存不足。')
  const checkEntries = (entries: Array<{ id: string; n: number | null }>, fractions = false): void => {
    const ids = new Set<string>()
    for (const { id, n } of entries) {
      if (!id.trim() || ids.has(id)) issue(issues, 'lot.invalid_component_id', '组分编号为空或重复。')
      ids.add(id)
      if (n !== null && (!nonnegative(n) || (fractions && n > 1))) {
        issue(issues, 'lot.invalid_parameter', '母液参数含负数、非有限值或超范围体积分数。')
      }
    }
  }
  checkEntries(lot.solutes.map(s => ({ id: s.substanceId, n: s.concentrationMm })))
  checkEntries(lot.solvents.map(s => ({ id: s.solventId, n: s.volumeFraction })), true)
  checkEntries(lot.activities.map(s => ({ id: s.enzymeId, n: s.activityMuPerMl })))
  if (lot.activities.some(a => !a.activityDefinitionId.trim())) {
    issue(issues, 'lot.activity_definition_missing', '酶活必须明确测定定义。')
  }
  const knownSum = lot.solvents.reduce((sum, s) => sum + (s.volumeFraction ?? 0), 0)
  if (exceeds(knownSum, 1)) issue(issues, 'lot.invalid_solvent_sum', '已声明溶剂体积分数之和大于 1。')
  if (!lot.approvedForQuantitativeUse) {
    issue(issues, 'lot.unapproved', '此批次未经定量批准，参数仅保留为未知。', 'warning')
  }
}
function solventKnown(lot: ReagentLot): boolean {
  return lot.approvedForQuantitativeUse && lot.solvents.length > 0 &&
    lot.solvents.every(s => s.volumeFraction !== null) &&
    Math.abs(lot.solvents.reduce((sum, s) => sum + (s.volumeFraction ?? 0), 0) - 1) <= 1e-12
}
function component(lot: ReagentLot, n: number | null, multiplier: number, unit: string,
  reason: string): ScientificValue {
  return value(lot.approvedForQuantitativeUse && n !== null ? n * multiplier : null, unit,
    !lot.approvedForQuantitativeUse ? ['lot.unapproved_for_quantitation'] : n === null ? [reason] : [],
    [`lot:${lot.id}`], lot.sourceKind)
}
function merge(map: Values, deltas: Values, unit: string, priorUnknown = false): Values {
  const result = structuredClone(map)
  for (const [id, delta] of Object.entries(deltas)) {
    const prior = own(map, id) ?? (priorUnknown ? value(null, unit, ['prior.composition_unknown']) : empty(unit))
    put(result, id, add(prior, delta))
  }
  return result
}
function buildAddition(ledger: ContainerLedger, lot: ReagentLot, volumeUl: number, policy: LedgerPolicy): ContainerLedger {
  const next = structuredClone(ledger)
  const solutes = Object.fromEntries(lot.solutes.map(s =>
    [s.substanceId, component(lot, s.concentrationMm, volumeUl, 'nmol', 'stock.concentration_unknown')]))
  const activities = Object.fromEntries(lot.activities.map(s =>
    [s.enzymeId, component(lot, s.activityMuPerMl, volumeUl / 1000, 'mU', 'stock.activity_unknown')]))
  const knownSolvent = solventKnown(lot)
  const solventIds = unique([...Object.keys(ledger.solventVolumesUl), ...lot.solvents.map(s => s.solventId), DMSO])
  const solvents: Values = Object.fromEntries(solventIds.map(id => {
    const fraction = lot.solvents.find(s => s.solventId === id)?.volumeFraction ?? 0
    return [id, knownSolvent ? component(lot, fraction, volumeUl, 'μL', 'solvent.fraction_unknown')
      : value(null, 'μL', ['solvent.composition_unknown'], [`lot:${lot.id}`], lot.sourceKind)]
  }))
  next.nominalVolumeUl = add(ledger.nominalVolumeUl, value(volumeUl, 'μL', [], [`lot:${lot.id}`], lot.sourceKind))
  next.soluteAmountsNmol = merge(ledger.soluteAmountsNmol, solutes, 'nmol')
  next.solventVolumesUl = merge(ledger.solventVolumesUl, solvents, 'μL', ledger.unknownSolventComposition)
  next.enzymeActivitiesMu = merge(ledger.enzymeActivitiesMu, activities, 'mU')
  next.cumulativeSoluteInputsNmol = merge(ledger.cumulativeSoluteInputsNmol, solutes, 'nmol')
  next.cumulativeEnzymeInputsMu = merge(ledger.cumulativeEnzymeInputsMu, activities, 'mU')
  for (const activity of lot.activities) put(next.activityDefinitions, activity.enzymeId, activity.activityDefinitionId)
  if (ledger.compositionStatus === 'reaction_unknown') {
    next.soluteAmountsNmol = mapValues(next.soluteAmountsNmol, v => unknown(v, 'reaction.actual_balance_unknown'))
    next.enzymeActivitiesMu = mapValues(next.enzymeActivitiesMu, v => unknown(v, 'reaction.activity_unknown'))
  }
  next.unknownSolventComposition ||= !knownSolvent
  next.dmsoBudgetUl = policy.dmsoBudgetUl ?? ledger.dmsoBudgetUl
  next.mixed = false
  next.revision++
  const id = `${ledger.id}:input:${next.revision}`
  next.cumulativeInputs.push(id)
  next.transfers.push({ id, direction: 'input', lotId: lot.id, volumeUl,
    soluteAmountsNmol: solutes, solventVolumesUl: solvents, enzymeActivitiesMu: activities })
  refreshComposition(next)
  return next
}

function checkCandidate(next: ContainerLedger, issues: ValidationIssue[]): number | null {
  // Arithmetic overflow is invalid, never silently rendered as zero.
  if (allValues(next).some(v => v.status === 'invalid') ||
      [...Object.values(next.cumulativeSoluteInputsNmol), ...Object.values(next.cumulativeEnzymeInputsMu)]
        .some(v => v.status === 'invalid')) {
    issue(issues, 'numeric.overflow', '计算超出有限数值范围。')
  }
  const volume = next.nominalVolumeUl.value
  if (volume !== null) {
    if (exceeds(volume, next.capacityUl)) issue(issues, 'container.capacity_exceeded', '超过容器物理容量。')
    if (exceeds(volume, next.maxWorkingVolumeUl)) issue(issues, 'container.working_volume_exceeded', '超过最大工作体积。')
    if (exceeds(volume, next.targetVolumeUl)) {
      issue(issues, 'plan.target_exceeded', '超过方案目标体积；尚未超过容量不代表满足方案目标。', 'warning')
    }
  }
  const reads = calculateLedgerReadouts(next)
  const derivedValues = [...Object.values(reads.soluteConcentrationsMm),
    ...Object.values(reads.enzymeActivityConcentrationsMuPerMl), reads.dmsoPercent, reads.dmsoPercentAtTarget]
  if (derivedValues.some(v => v.status === 'invalid')) {
    issue(issues, 'numeric.readout_overflow', '派生读数超出有限数值范围。')
  }
  if (next.dmsoBudgetUl !== null) {
    if (reads.dmsoVolumeUl.value === null) {
      issue(issues, 'dmso.budget_unverifiable', '溶剂组成未知，无法确认最终 DMSO 预算。')
      return null
    }
    const excess = Math.max(0, reads.dmsoVolumeUl.value - next.dmsoBudgetUl)
    if (exceeds(reads.dmsoVolumeUl.value, next.dmsoBudgetUl)) {
      issue(issues, 'dmso.budget_exceeded', `超过方案最终 DMSO 预算 ${excess} μL。`)
    }
    return excess
  }
  return null
}

export function previewAddition(ledger: ContainerLedger, lot: ReagentLot, volumeUl: number,
  policy: LedgerPolicy): AdditionPreview {
  const issues: ValidationIssue[] = []
  checkTransfer(ledger, volumeUl, policy, issues)
  checkLot(lot, volumeUl, issues)
  for (const activity of lot.activities) {
    const existing = own(ledger.activityDefinitions, activity.enzymeId)
    if (existing && existing !== activity.activityDefinitionId) {
      issue(issues, 'activity.definition_mismatch', '相同酶的不同活力定义不能直接相加。')
    }
  }
  const before = calculateLedgerReadouts(ledger)
  const next = blocked(issues) ? null : buildAddition(ledger, lot, volumeUl, policy)
  const excess = next ? checkCandidate(next, issues) : null
  if (next && next.compositionStatus !== 'known') {
    issue(issues, 'composition.unknown', '部分实际余额或组成未知；受影响读数为 null。', 'warning')
  }
  const canCommit = !blocked(issues)
  return {
    operation: 'addition', ledgerId: ledger.id, expectedRevision: ledger.revision,
    beforeFingerprint: JSON.stringify(ledger), volumeUl, policy: structuredClone(policy),
    before, after: next ? calculateLedgerReadouts(next) : structuredClone(before), issues, canCommit,
    dmsoBudgetExcessUl: excess, lot: structuredClone(lot),
    lotAfter: canCommit ? { ...structuredClone(lot), availableVolumeUl: (lot.availableVolumeUl as number) - volumeUl } : null,
  }
}

function buildWithdrawal(ledger: ContainerLedger, volumeUl: number, policy: LedgerPolicy): {
  next: ContainerLedger; withdrawn: LedgerTransfer
} {
  const next = structuredClone(ledger)
  const total = ledger.nominalVolumeUl.value as number
  const fraction = volumeUl / total
  // Only a known, homogeneous and unreacted composition supports proportional
  // material balances. Nominal volume remains measurable even when chemistry is unknown.
  const quantifiable = ledger.mixed && !ledger.unknownSolventComposition &&
    ledger.compositionStatus === 'known' && allValues(ledger).every(usable)
  const partition = (map: Values, amountFraction: number): Values => mapValues(map, v =>
    quantifiable ? derive([v], v.unit, ([n]) => n * amountFraction)
      : unknown(v, ledger.mixed ? 'withdrawal.composition_unknown' : 'withdrawal.not_mixed'))
  const withdrawn: LedgerTransfer = {
    id: `${ledger.id}:output:${ledger.revision + 1}`, direction: 'output', lotId: null, volumeUl,
    soluteAmountsNmol: partition(ledger.soluteAmountsNmol, fraction),
    solventVolumesUl: partition(ledger.solventVolumesUl, fraction),
    enzymeActivitiesMu: partition(ledger.enzymeActivitiesMu, fraction),
  }
  next.nominalVolumeUl = derive([ledger.nominalVolumeUl], 'μL', ([v]) => v - volumeUl)
  next.soluteAmountsNmol = partition(ledger.soluteAmountsNmol, 1 - fraction)
  next.solventVolumesUl = partition(ledger.solventVolumesUl, 1 - fraction)
  next.enzymeActivitiesMu = partition(ledger.enzymeActivitiesMu, 1 - fraction)
  next.unknownSolventComposition ||= !quantifiable
  next.dmsoBudgetUl = policy.dmsoBudgetUl ?? ledger.dmsoBudgetUl
  next.cumulativeOutputs.push(withdrawn.id)
  next.transfers.push(withdrawn)
  next.revision++
  refreshComposition(next)
  return { next, withdrawn }
}
export function previewWithdrawal(ledger: ContainerLedger, volumeUl: number,
  policy: LedgerPolicy): WithdrawalPreview {
  const issues: ValidationIssue[] = []
  checkTransfer(ledger, volumeUl, policy, issues)
  const total = ledger.nominalVolumeUl.value
  if (total !== null && volumeUl > total) issue(issues, 'withdrawal.insufficient_volume', '取样体积超过容器现有体积。')
  const result = blocked(issues) ? null : buildWithdrawal(ledger, volumeUl, policy)
  const before = calculateLedgerReadouts(ledger)
  if (result && result.next.compositionStatus !== 'known') {
    issue(issues, 'withdrawal.balance_unknown', '组成未知或未混匀，只扣名义体积；实际物料余额标为未知。', 'warning')
  }
  // Taking a sample cannot be blocked by an existing DMSO budget overrun:
  // it removes material. An unknown composition remains explicitly unknown.
  return {
    operation: 'withdrawal', ledgerId: ledger.id, expectedRevision: ledger.revision,
    beforeFingerprint: JSON.stringify(ledger), volumeUl, policy: structuredClone(policy),
    before, after: result ? calculateLedgerReadouts(result.next) : structuredClone(before),
    issues, canCommit: !blocked(issues), dmsoBudgetExcessUl: null,
    withdrawn: result ? structuredClone(result.withdrawn) : null,
  }
}

export class LedgerCommitError extends Error {
  readonly issues: ValidationIssue[]
  constructor(issues: ValidationIssue[]) {
    super(issues.map(i => i.message).join('; '))
    this.name = 'LedgerCommitError'
    this.issues = structuredClone(issues)
  }
}
function assertFresh(ledger: ContainerLedger, preview: AdditionPreview | WithdrawalPreview): void {
  if (ledger.id !== preview.ledgerId || ledger.revision !== preview.expectedRevision ||
      JSON.stringify(ledger) !== preview.beforeFingerprint) {
    throw new LedgerCommitError([{ ruleId: 'ledger.stale_preview', severity: 'block', message: '账本已变化，请重新预览。' }])
  }
}

// Recompute from request data: a modified canCommit/after cannot bypass checks.
// Both functions are pure and return detached proposals, never mutate inventory.
// The Store can atomically install the returned ledger and preview.lotAfter.
export function commitAddition(ledger: ContainerLedger, preview: AdditionPreview): ContainerLedger {
  assertFresh(ledger, preview)
  if (!preview.canCommit) throw new LedgerCommitError(preview.issues)
  const checked = previewAddition(ledger, preview.lot, preview.volumeUl, preview.policy)
  if (!checked.canCommit) throw new LedgerCommitError(checked.issues)
  return buildAddition(ledger, checked.lot, checked.volumeUl, checked.policy)
}
export function commitWithdrawal(ledger: ContainerLedger, preview: WithdrawalPreview): ContainerLedger {
  assertFresh(ledger, preview)
  if (!preview.canCommit) throw new LedgerCommitError(preview.issues)
  const checked = previewWithdrawal(ledger, preview.volumeUl, preview.policy)
  if (!checked.canCommit) throw new LedgerCommitError(checked.issues)
  return buildWithdrawal(ledger, checked.volumeUl, checked.policy).next
}

export function markLedgerMixed(ledger: ContainerLedger): ContainerLedger {
  return { ...structuredClone(ledger), mixed: true, revision: ledger.revision + 1 }
}
export function markReactionStarted(ledger: ContainerLedger, productIds: readonly string[] = []): ContainerLedger {
  const next = structuredClone(ledger)
  for (const id of productIds) if (!own(next.soluteAmountsNmol, id)) put(next.soluteAmountsNmol, id, empty('nmol'))
  next.soluteAmountsNmol = mapValues(next.soluteAmountsNmol, v => unknown(v, 'reaction.actual_balance_unknown'))
  next.enzymeActivitiesMu = mapValues(next.enzymeActivitiesMu, v => unknown(v, 'reaction.activity_unknown'))
  next.compositionStatus = 'reaction_unknown'
  next.revision++
  return next
}
