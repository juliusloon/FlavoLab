export type LegacyRouteId = 'R1' | 'R2' | 'R3'
export type RouteId = LegacyRouteId | 'chem-synthesis' | 'chem-acid'
export type ToolId = 'P20' | 'P200' | 'P5' | 'P10'
export type StepKind = 'transfer' | 'action' | 'settings' | 'timeline' | 'mass' | 'hplc' | 'report'

export interface StepBase {
  id: string
  kind: StepKind
  title: string
  instruction: string
  focus: string[]
  reference: string
  teaching?: string
}

export interface TransferStep extends StepBase {
  kind: 'transfer'
  source: string
  target: string
  expectedUl: number
  repetitions: number
  tool: ToolId
  formula: string
  cold?: boolean
  sample?: boolean
}

export interface ActionStep extends StepBase {
  kind: 'action'
  actions: string[]
}

export interface SettingField {
  key: string
  label: string
  unit: string
  expected?: number
  min?: number
  max?: number
  teaching?: boolean
}

export interface SettingsStep extends StepBase {
  kind: 'settings'
  fields: SettingField[]
}

export interface TimelineStep extends StepBase {
  kind: 'timeline'
  mode: 'start' | 'wait'
  startLabel: string
  timeLabel: string
}

export interface MassStep extends StepBase {
  kind: 'mass'
  expectedG: number
  formula: string
}

export interface HplcStep extends StepBase {
  kind: 'hplc'
  fields: SettingField[]
}

export interface ReportStep extends StepBase {
  kind: 'report'
}

export type LabStep = TransferStep | ActionStep | SettingsStep | TimelineStep | MassStep | HplcStep | ReportStep

export interface Peak {
  analyte: string
  retentionMin: number
  area: number
}

export interface SampleResult {
  sample: string
  peaks: Peak[]
  productConcentrationMm: number | null
  conversionPercent: number | null
  yieldPercent?: number
  productConcentrationGL?: number
  residualSubstrateGL?: number
  evidenceLabel?: string
}

export interface HplcMethod {
  instrument: string
  column: string
  mobilePhase: string
  gradient: string
  calibration: string
  results: SampleResult[]
}

export interface LabRoute {
  id: RouteId
  name: string
  shortName: string
  subtitle: string
  principle: string
  citation: string
  doi: string
  reactionVolumeUl: number
  steps: LabStep[]
  hplc: HplcMethod
}

export interface LogEntry {
  text: string
  kind: 'action' | 'warning' | 'result'
}

export interface RouteSession {
  chemicalRevision?: number
  workflowVersion?: number
  legacyChemicalOperations?: boolean
  legacyFilterSampleId?: string
  legacyDmsoRecipe?: boolean
  routeId: RouteId
  planId?: string
  caseIds?: string[]
  analysisSamples?: Array<{ id: string; label: string }>
  nmrSamples?: Array<{ id: string; label: string }>
  started: boolean
  complete: boolean
  stepIndex: number
  volumeText: string
  selectedTool: ToolId
  retrieved: boolean
  tipAttached: boolean
  opened: boolean
  aspirated: boolean
  cycleDispensed: boolean
  repetition: number
  actionIndex: number
  settingText: Record<string, string>
  settingsConfirmed: boolean
  timelineStarted: boolean
  massText: string
  weighed: boolean
  hplcStage: 'settings' | 'inject' | 'run' | 'results'
  sampleCount: number
  needsReset: boolean
  message: string
  messageKind: 'info' | 'error' | 'success'
  log: LogEntry[]
}
