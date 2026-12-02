import type { RouteMode, SampleProcessingKind, SampleProcessingParameters } from './types.ts'

export interface SampleProtocol {
  quenchProtocolId: 'r1_standard_methanol' | 'r2_heat' | 'unknown'
  methanolVolumeUl: number | null
  prescribedTemperatureCelsius: number | null
  durationMs: number | null
  requiredSteps: SampleProcessingKind[]
  missingParameterReasons: string[]
}
// Requested workflow rules, not inferred literature provenance or measurements.
// The 400uL rule is deliberately locked to the exact 100uL standard context.
export function getSampleProtocol(routeMode: RouteMode, collectedVolumeUl: number | null,
  sourceTargetVolumeUl: number): SampleProtocol {
  if (routeMode === 'R1_standard' && collectedVolumeUl === 100 && sourceTargetVolumeUl === 100) {
    return { quenchProtocolId: 'r1_standard_methanol', methanolVolumeUl: 400,
      prescribedTemperatureCelsius: null, durationMs: 0, requiredSteps: [], missingParameterReasons: [] }
  }
  if (routeMode === 'R2_hydrolysis') {
    return { quenchProtocolId: 'r2_heat', methanolVolumeUl: null,
      prescribedTemperatureCelsius: 100, durationMs: 30 * 60000,
      requiredSteps: ['extraction', 'freeze_dry', 'methanol_reconstitution', 'filter_0_45um'],
      missingParameterReasons: [] }
  }
  return { quenchProtocolId: 'unknown', methanolVolumeUl: null,
    prescribedTemperatureCelsius: null, durationMs: null, requiredSteps: ['custom_processing'],
    missingParameterReasons: [routeMode.startsWith('R3_') ? 'R3 稳定化和前处理参数缺失'
      : '此取样体积/路线没有已确认终止及前处理参数；不能套用100+400规则'] }
}
export function emptyProcessingParameters(): SampleProcessingParameters {
  return { solventId: null, solventVolumeUl: null, recoveredVolumeUl: null, recoveryFraction: null,
    durationMs: null, poreSizeUm: null, note: '' }
}
