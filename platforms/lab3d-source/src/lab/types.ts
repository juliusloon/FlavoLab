// Schema v1 defaults are constructed by createRun/createLabStore; no scene state belongs here.
export type RouteMode =
  | 'R1_standard'
  | 'R1_fed_batch'
  | 'R2_hydrolysis'
  | 'R3_shake_flask'
  | 'R3_fermenter'

export type RunPhase =
  | 'draft'
  | 'assembling'
  | 'configuring'
  | 'ready'
  | 'running'
  | 'finished'
  | 'aborted'

export type EvidenceKind =
  | 'nominal'
  | 'observation'
  | 'literature'
  | 'prediction'
  | 'teaching_fixture'

export interface ScientificValue {
  value: number | null
  unit: string
  status: 'known' | 'missing' | 'stale' | 'invalid' | 'not_applicable'
  kind: EvidenceKind
  reasonCodes: string[]
  dependsOn: string[]
  asOfVirtualMs: number | null
}

export interface ValidationIssue {
  ruleId: string
  severity: 'info' | 'warning' | 'block'
  message: string
  targetId?: string
  suggestedActionId?: string
}

export type RunDataKind = 'nominal' | 'teaching_fixture'

export interface RunState {
  dataKind: RunDataKind
  id: string
  routeMode: RouteMode
  phase: RunPhase
  planVersion: number
  revision: number
  createdAt: string
  groupIds: string[]
}

export interface ActionEnvelope {
  id: string
  type: string
  runId: string
  expectedRevision: number
  payload: unknown
}

export interface DispatchResult {
  accepted: boolean
  issues: ValidationIssue[]
  resultingRevision: number
}

export type GroupKind = 'complete' | 'no_enzyme' | 'no_cells'

// Explicit recorded preparation facts, never inferred from rendering.
// Schema v1: every flag defaults to false, including controls.
export interface GroupPreparation {
  containerReady: boolean
  substratePresent: boolean
  conditionsConfigured: boolean
  enzymePresent: boolean
  cellsPresent: boolean
}

export interface ExperimentGroup {
  id: string
  runId: string
  kind: GroupKind
  preparation: GroupPreparation
}

export interface LabSnapshot {
  schemaVersion: 1
  runs: RunState[]
  groups: ExperimentGroup[]
  containers: ContainerLedger[]
  reagentLots: ReagentLot[]
  samples: SampleRecord[]
  sampleLedgers: ContainerLedger[]
  sampleProcessingSteps: SampleProcessingStep[]
  parallelSources: ParallelSampleSource[]
  analysisHandoffs: AnalysisHandoff[]
  rawChromatograms: RawChromatogramRecord[]
  calibrations: CalibrationRecord[]
  analysisResults: AnalysisResultRecord[]
  analysisEvidenceGaps: AnalysisEvidenceGap[]
  clocks: ExperimentClock[]
  timelineEvents: TimelineEvent[]
  timelineOperations: TimelineOperation[]
  ledgerPolicies: Record<string, LedgerPolicy>
  // Accepted operation receipts and audit trail; failed candidates never enter this array.
  operationHistory: LabOperationRecord[]
}

export type DeepReadonly<T> =
  T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> } : T

export type LabAction = ActionEnvelope & (
  | { type: 'run.create'; payload: { routeMode: RouteMode; dataKind?: RunDataKind } }
  | { type: 'run.transition'; payload: { nextPhase: RunPhase } }
  | { type: 'run.reset'; payload: Record<string, never> }
  | { type: 'sop.enroll'; payload: { version: 1 } }
  | { type: 'sop.dmso'; payload: { groupId: string; percent: 5 | 0.5; basis: string } }
  | { type: 'sop.inoculation'; payload: { groupId: string; strainId: string; reference: string } }
  | { type: 'sop.conditions'; payload: { groupId: string; temperatureC: number; ph: number | null; equipmentPlaced: boolean; note: string; agitationRpm?: number | null } }
  | { type: 'ledger.configure'; payload: LedgerConfiguration }
  | { type: 'ledger.add'; payload: LedgerAddition }
  | { type: 'ledger.mix'; payload: { containerId: string } }
  | { type: 'timeline.plan'; payload: { events: TimelineEvent[]; pausePolicy: ExperimentClock['pausePolicy']; teachingPlan?: TeachingPlan } }
  | { type: 'timeline.control'; payload: { command: 'pause' | 'resume' | 'jump' | 'speed'; speed?: number; reason?: string } }
  | { type: 'timeline.begin' | 'timeline.execute'; payload: { eventId: string; planVersion: number } }
  | { type: 'timeline.skip'; payload: { eventId: string; reason: string } }
  | InteractionAction
  | SampleAction
  | AnalysisAction
  | { type: 'group.prepare'; payload: { groupId: string; preparation: GroupPreparation } }
)

export interface LabStore {
  getSnapshot(): DeepReadonly<LabSnapshot>
  subscribe(listener: () => void): () => void
  subscribeActions(listener: (observation: DeepReadonly<LabActionObservation>) => void): () => void
  dispatch(action: ActionEnvelope): DispatchResult
  subscribeBeforeDispatch(listener: () => void): () => void
  advanceSampleProcessing(wallDeltaMs: number, sampleIds?: readonly string[]): ValidationIssue[]
  advanceTimelines(wallDeltaMs: number, runIds?: readonly string[]): ValidationIssue[]
  createRun(routeMode: RouteMode, dataKind?: RunDataKind): RunState
  resetRun(runId: string): DispatchResult
  exportRunSummary(runId: string): RunSummary
}


// Ledger schema v1. Units are uL, nmol, mU; no display rounding is stored.
export interface ReagentLot {
  id: string
  reagentId: string
  physicalForm: 'solution' | 'suspension' | 'solid' | 'premixed'
  availableVolumeUl: number | null
  solutes: Array<{ substanceId: string; concentrationMm: number | null }>
  solvents: Array<{ solventId: string; volumeFraction: number | null }>
  activities: Array<{ enzymeId: string; activityMuPerMl: number | null; activityDefinitionId: string }>
  sourceKind: EvidenceKind
  approvedForQuantitativeUse: boolean
}

export interface ContainerLedger {
  id: string
  runId: string
  groupId: string
  capacityUl: number
  maxWorkingVolumeUl: number
  targetVolumeUl: number
  nominalVolumeUl: ScientificValue
  soluteAmountsNmol: Record<string, ScientificValue>
  solventVolumesUl: Record<string, ScientificValue>
  enzymeActivitiesMu: Record<string, ScientificValue>
  cumulativeInputs: string[]
  cumulativeOutputs: string[]
  mixed: boolean
  compositionStatus: 'known' | 'partly_unknown' | 'reaction_unknown'
  revision: number
  // Required v1 extensions; createContainerLedger supplies explicit defaults.
  schemaVersion: 1
  dmsoBudgetUl: number | null
  unknownSolventComposition: boolean
  cumulativeSoluteInputsNmol: Record<string, ScientificValue>
  cumulativeEnzymeInputsMu: Record<string, ScientificValue>
  activityDefinitions: Record<string, string>
  transfers: LedgerTransfer[]
}

export interface LedgerTransfer {
  id: string
  direction: 'input' | 'output'
  lotId: string | null
  volumeUl: number
  soluteAmountsNmol: Record<string, ScientificValue>
  solventVolumesUl: Record<string, ScientificValue>
  enzymeActivitiesMu: Record<string, ScientificValue>
}

// Instrument range is explicit, never inferred from the scene.
// null dmsoBudgetUl means use the container's budget; both null = no set budget.
export interface LedgerPolicy {
  minTransferUl: number
  maxTransferUl: number
  dmsoBudgetUl: number | null
}

export interface LedgerReadouts {
  nominalVolumeUl: ScientificValue
  soluteConcentrationsMm: Record<string, ScientificValue>
  enzymeActivityConcentrationsMuPerMl: Record<string, ScientificValue>
  dmsoVolumeUl: ScientificValue
  dmsoPercent: ScientificValue
  dmsoPercentAtTarget: ScientificValue
  dmsoBudgetUl: ScientificValue
  dmsoBudgetRemainingUl: ScientificValue
  capacityRemainingUl: ScientificValue
  workingVolumeRemainingUl: ScientificValue
  targetVolumeRemainingUl: ScientificValue
}

export interface LedgerPreviewBase {
  ledgerId: string
  expectedRevision: number
  beforeFingerprint: string
  volumeUl: number
  policy: LedgerPolicy
  before: LedgerReadouts
  after: LedgerReadouts
  issues: ValidationIssue[]
  canCommit: boolean
  dmsoBudgetExcessUl: number | null
}
export interface AdditionPreview extends LedgerPreviewBase {
  operation: 'addition'
  lot: ReagentLot
  // Returned proposal only; the input lot is never mutated.
  lotAfter: ReagentLot | null
}
export interface WithdrawalPreview extends LedgerPreviewBase {
  operation: 'withdrawal'
  withdrawn: LedgerTransfer | null
}

export interface LedgerConfiguration {
  groupId: string
  capacityUl: number
  maxWorkingVolumeUl: number
  targetVolumeUl: number
  dmsoBudgetUl: number | null
  minTransferUl: number
  maxTransferUl: number
}
export type InteractionAction =
  | { type:'interaction.enroll'; payload:{version:1} }
  | { type:'interaction.retrieve'; payload:{groupId:string;lotId:string} }
  | { type:'interaction.aspirate'; payload:LedgerAddition }
  | { type:'interaction.discard'; payload:{groupId:string} }
  | { type:'interaction.place'; payload:{groupId:string;deviceId:string} }

export interface LedgerAddition {
  aspirationOperationId?: string
  containerId: string
  lotId: string
  volumeUl: number
  expectedLedgerRevision: number
  expectedStockVolumeUl: number | null
}

export interface TimelineEvent {
  id: string
  runId: string
  type: 'feed' | 'enzyme_feed' | 'sample' | 'endpoint'
  dueAtMs: number
  targetId: string
  actionSpecification: Record<string, unknown>
  dependencies: string[]
  sameTimeOrder: number
  status: 'scheduled' | 'due' | 'in_progress' | 'completed' | 'skipped' | 'missed'
  actualExecutedAtMs: number | null
  executionOperationId: string | null
  sourceKind: EvidenceKind
  delayMs: number | null
  skipReason: string | null
}
export interface ExperimentClock {
  runId: string
  virtualElapsedMs: number
  speedMultiplier: number
  status: 'idle' | 'running' | 'waiting_action' | 'paused' | 'finished'
  pausePolicy: 'pause_on_due' | 'continuous'
  timeOriginDefinition: string
  planVersion: number
  pauseReason: string | null
  backgroundPolicy: 'pause_when_hidden'
}
export interface TimelineOperation {
  id: string
  runId: string
  type: TimelineEvent['type']
  targetId: string
  planVersion: number
  executedAtMs: number
  lotId: string | null
  volumeUl: number | null
  accepted: true
}
export interface TimelineSnapshot {
  clock: ExperimentClock
  events: TimelineEvent[]
}
export interface TimelineAdvanceResult extends TimelineSnapshot {
  accepted: boolean
  issues: ValidationIssue[]
  triggeredEventIds: string[]
}
export interface TimelineEngine {
  advanceBy(wallDeltaMs: number): TimelineAdvanceResult
  completeEvent(eventId: string, operationId: string): TimelineAdvanceResult
  skipEvent(eventId: string, reason: string): TimelineAdvanceResult
  beginEvent(eventId: string): TimelineAdvanceResult
  pause(reason?: string): TimelineAdvanceResult
  resume(): TimelineAdvanceResult
  setSpeed(multiplier: number): TimelineAdvanceResult
  jumpToNextEvent(): TimelineAdvanceResult
  getSnapshot(): TimelineSnapshot
}

export type SampleStatus = 'planned' | 'collected' | 'quenching' | 'quenched' |
  'processing' | 'ready_for_analysis' | 'exhausted' | 'invalid'
export type SampleProcessingKind = 'extraction' | 'freeze_dry' | 'methanol_reconstitution' | 'filter_0_45um' | 'custom_processing'
export interface SampleRecord {
  id: string
  runId: string
  groupId: string
  parentSampleId: string | null
  sourceContainerId: string
  plannedAtMs: number | null
  collectedAtMs: number | null
  quenchStartedAtMs: number | null
  quenchCompletedAtMs: number | null
  volumeUl: ScientificValue
  status: SampleStatus
  processingStepIds: string[]
  ledgerId: string
  quantitativeBlockers: ValidationIssue[]
  // Schema v1 defaults are supplied by planSample, no actual times come from UI.
  schemaVersion: 1
  routeMode: RouteMode
  sourceKind: EvidenceKind
  samplingMode: 'serial' | 'parallel'
  plannedPlanVersion: number
  collectedPlanVersion: number | null
  requestedVolumeUl: number
  collectedVolumeUl: number | null
  sourceTargetVolumeUl: number
  capacityUl: number
  collectionOperationId: string | null
  timelineEventId: string | null
  splitAtMs: number | null
  quenchDelayMs: number | null
  nominalDilutionFactor: ScientificValue
  quenchProtocolId: string | null
  quenchTimer: {
    durationMs: number | null
    startedAtElapsedMs: number
    prescribedTemperatureCelsius: number | null
    measuredTemperatureCelsius: null
    status: 'running' | 'elapsed'
    evidenceKind: 'teaching_fixture'
  } | null
  processingClock: {
    elapsedMs: number
    speedMultiplier: number
    status: 'idle' | 'running' | 'paused' | 'finished'
    pauseReason: string | null
  }
  location: 'planned' | 'sample_rack' | 'hplc'
}
export interface SamplePlanInput {
  sourceContainerId: string
  samplingMode: 'serial' | 'parallel'
  volumeUl: number
  plannedAtMs: number | null
  capacityUl: number
}
export interface SampleQuenchInput {
  sampleId: string
  protocolId: 'r1_standard_methanol' | 'r2_heat' | 'unknown'
  methanolLotId: string | null
  methanolVolumeUl: number | null
}
export interface SampleProcessingParameters {
  solventId: string | null
  solventVolumeUl: number | null
  recoveredVolumeUl: number | null
  recoveryFraction: number | null
  durationMs: number | null
  poreSizeUm: number | null
  note: string
}
export interface SampleProcessingStep {
  id: string
  sampleId: string
  type: SampleProcessingKind
  recordedAtMs: number
  operationId: string
  parameters: SampleProcessingParameters
  evidenceKind: EvidenceKind
}
export interface ParallelSampleSource {
  containerId: string
  runId: string
  groupId: string
  preparationOperationId: string
}
export interface AnalysisHandoff {
  id: string
  runId: string
  sampleId: string
  ledgerId: string
  handedOffAtMs: number
  stationId: 'HPLC_machine'
  quantitativeEligible: boolean
  quantitativeBlockers: ValidationIssue[]
  chromatogram: null
  concentration: null
}
export interface SampleAnalysisValidation {
  flowReady: boolean
  quantitativeEligible: boolean
  issues: ValidationIssue[]
}
export type SampleAction =
  | { type: 'sample.plan'; payload: SamplePlanInput }
  | { type: 'sample.collect'; payload: { sampleId: string } }
  | { type: 'sample.quickCollect'; payload: { sourceContainerId: string; volumeUl: number; sampleId?: never } }
  | { type: 'sample.startQuench'; payload: SampleQuenchInput }
  | { type: 'sample.completeQuench' | 'sample.ready'; payload: { sampleId: string } }
  | { type:'sample.handoff'; payload:{sampleId:string;confirmReady?:boolean} }
  | { type: 'sample.process'; payload: { sampleId: string; stepType: SampleProcessingKind; parameters: SampleProcessingParameters } }
  | { type: 'sample.split'; payload: { sampleId: string; volumeUl: number } }
  | { type: 'sample.control'; payload: { sampleId: string; command: 'pause' | 'resume' | 'speed'; speed?: number; reason?: string } }
  | { type: 'sample.parallel'; payload: { groupId: string; lotId: string; volumeUl: number; capacityUl: number } }

export interface CalibrationPoint {
  concentrationMm: number
  peakArea: number
}
export interface CalibrationPolicy {
  id: string
  version: number
  minPoints: number
  minDistinctLevels: number
  minRSquared: number
  minSlope: number
  minNormalizedXVariance: number
}
export type PeakAreaUnit = 'mAU*min' | 'AU*min' | 'counts*min' | 'mAU*s' | 'AU*s' | 'counts*s'
export type AnalysisDataChannel = 'student_measurement' | 'literature_case' | 'teaching_fixture' | 'reference_case'
export interface CalibrationRecord {
  id: string
  analyteId: string
  methodId: string
  points: CalibrationPoint[]
  slope: number | null
  intercept: number | null
  rSquared: number | null
  validRangeMm: [number, number] | null
  approvalStatus: 'draft' | 'approved' | 'invalid'
  sourceKind: EvidenceKind
  version: number
  peakAreaUnit?: PeakAreaUnit
  concentrationUnit?: 'mM'
  policy?: CalibrationPolicy
  sourceReference?: string
  ownerRunId?: string
}
export interface CalibrationFitResult {
  valid: boolean
  slope: number | null
  intercept: number | null
  rSquared: number | null
  validRangeMm: [number, number] | null
  issues: ValidationIssue[]
  policy: CalibrationPolicy
}
export interface AnalysisCapabilities {
  canShowSignal: boolean
  canShowPeakArea: boolean
  canQuantifyInjection: boolean
  canBackCalculateReaction: boolean
  canCalculateYield: boolean
  blockers: ValidationIssue[]
}
export interface RawChromatogramImport {
  schemaVersion: 1
  id: string
  sampleId: string
  methodId: string
  sourceKind: EvidenceKind
  sourceReference: string
  timeUnit: 'min' | 's'
  signalUnit: 'mAU' | 'AU' | 'counts'
  peakAreaUnit: PeakAreaUnit
  maxContinuousGap: number | null
  segments: Array<{ id: string; points: Array<{ retentionTime: number; signal: number | null }> }>
  peaks: Array<{
    id: string
    analyteId: string | null
    retentionTime: number | null
    startTime: number | null
    endTime: number | null
    peakArea: number | null
    integrationSource: 'instrument' | 'manual_import'
    integrationEvidenceRef: string
  }>
}
export interface RawChromatogramRecord extends RawChromatogramImport {
  runId: string
  version: number
  dataChannel: AnalysisDataChannel
  sampleLedgerRevisionAtImport: number
}
export interface ProcessingLedger {
  id: string
  sampleId: string
  analyteId: string
  version: number
  complete: boolean
  approvalStatus: 'draft' | 'approved'
  sourceKind: EvidenceKind
  dilutionSteps: Array<{ id: string; factor: ScientificValue; evidenceRef: string }>
  recoverySteps: Array<{ id: string; recoveryFraction: ScientificValue; evidenceRef: string }>
  lossModel: 'no_loss_operations' | 'validated_recovery' | 'unknown'
  blockers: ValidationIssue[]
}
export interface AnalysisContext {
  sample: SampleRecord | null
  signal: RawChromatogramRecord | null
  peakId: string | null
  calibration: CalibrationRecord | null
  processingLedger: ProcessingLedger | null
  handedOff: boolean
  currentSampleLedgerRevision: number | null
}
export interface AnalysisResultRecord {
  id: string
  runId: string
  sampleId: string
  signalId: string
  signalVersion: number
  peakId: string
  calibrationId: string | null
  calibrationVersion: number | null
  analyteId: string | null
  methodId: string
  dataChannel: AnalysisDataChannel
  injectionResult: ScientificValue
  reactionResult: ScientificValue
  capabilities: AnalysisCapabilities
  processingDependencyFingerprint: string
  planVersion: number
  status: 'current' | 'stale'
  priorValuesMm: { injection: number | null; reaction: number | null } | null
}
export interface AnalysisEvidenceGap {
  id: string
  runId: string
  sampleId: string | null
  category: 'signal' | 'calibration' | 'processing' | 'method' | 'yield'
  description: string
  sourceKind: EvidenceKind
  status: 'open'
}
export type AnalysisAction =
  | { type: 'analysis.importSignal'; payload: { document: unknown; expectedVersion: number | null } }
  | { type: 'calibration.save'; payload: { document: unknown; expectedVersion: number | null } }
  | { type: 'calibration.approve'; payload: { calibrationId: string; expectedVersion: number } }
  | { type: 'analysis.calculate'; payload: { signalId: string; peakId: string; calibrationId: string | null } }
  | { type: 'analysis.gap'; payload: { sampleId: string | null; category: AnalysisEvidenceGap['category']; description: string } }

export interface LabActionObservation {
  actionId: string
  type: string
  runId: string
  expectedRevision: number
  accepted: boolean
  issues: ValidationIssue[]
  resultingRevision: number
  replayed: boolean
}

export interface LabOperationRecord {
  // Missing in older local records; never invent historic wall timestamps.
  occurredAt?: string
  action: ActionEnvelope
  result: DispatchResult
  atVirtualMs: number
  planVersion: number
}
export interface WorkbenchContext {
  runId: string
  groupId: string
}
export interface PersistedLabState {
  schemaVersion: number
  savedAt: string
  payload: unknown
}
export interface RestoreResult {
  accepted: boolean
  snapshot: LabSnapshot | null
  context: WorkbenchContext | null
  issues: ValidationIssue[]
}
export interface RunSummary {
  teachingProgress?:{plan:TeachingPlan|null;groups:Array<{groupId:string;steps:StepAssessment[]}>;analyses:SampleAnalysisAssessment[]}
  schemaVersion: 1
  exportedAt: string
  identity: RunState
  groups: ExperimentGroup[]
  operations: LabOperationRecord[]
  cumulativeInputs: Array<{
    containerId: string
    groupId: string
    transfers: LedgerTransfer[]
    solutesNmol: Record<string, ScientificValue>
    enzymesMu: Record<string, ScientificValue>
    currentReadouts: LedgerReadouts
  }>
  clock: ExperimentClock | null
  events: TimelineEvent[]
  eventOperations: TimelineOperation[]
  sampleLineage: Array<{
    record: SampleRecord
    ledger: ContainerLedger | null
    inheritedProcessingStepIds: string[]
    qualification: SampleAnalysisValidation
  }>
  processingSteps: SampleProcessingStep[]
  handoffs: AnalysisHandoff[]
  dataSources: {
    nominal: string[]
    literature: string[]
    teaching_fixture: string[]
    observation: string[]
    prediction: string[]
  }
  signals: RawChromatogramRecord[]
  calibrations: CalibrationRecord[]
  calculations: Array<{ record: AnalysisResultRecord; reportIssues: ValidationIssue[] }>
  issues: ValidationIssue[]
  evidenceGaps: AnalysisEvidenceGap[]
  deviations: Array<{ targetId: string; kind: string; plannedAtMs: number | null; actualAtMs: number | null; delayMs: number | null; reason: string }>
  limitations: string[]
}


// Versioned plan metadata lives in accepted timeline.plan payloads, not a second Store.
// Legacy payloads have no metadata and are treated as unconfirmed teaching plans.
export interface TeachingPlan {
  version: 1
  planVersion: number
  status: 'draft' | 'confirmed'
  requiredGroupIds: string[]
  requiredEventIds: string[]
  samplingStrategy: 'serial' | 'parallel' | null
  timeOrigin: 'reaction_start' | 'culture_inoculation' | 'fermenter_inoculation' | null
  allowExtraSamples: boolean
  scheduleSource: 'teacher_config' | 'literature_reference'
  note: string
}
export interface StepAssessment {
  stepId: string
  status: 'locked' | 'available' | 'active' | 'completed' | 'blocked' | 'skipped'
  requiredEvidenceIds: string[]
  satisfiedEvidenceIds: string[]
  missingReasons: string[]
}
export interface SampleAnalysisAssessment {
  sampleId: string
  status: 'not_reviewed' | 'evidence_gap_recorded' | 'qualified' | 'result_available' | 'stale'
  canShowSignal: boolean
  canQuantifyInjection: boolean
  canBackCalculateReaction: boolean
  sourceKind: EvidenceKind
  evidenceIds: string[]
  missingReasons: string[]
}
