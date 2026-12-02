import type { ToolId, TransferStep } from './types.ts'

export interface ToolSpec {
  id: ToolId
  label: string
  shortLabel: string
  minUl: number
  maxUl: number
  micro: boolean
}

export const toolSpecs: Record<ToolId, ToolSpec> = {
  P20: { id: 'P20', label: '微量移液枪 P20', shortLabel: 'P20', minUl: 2, maxUl: 20, micro: true },
  P200: { id: 'P200', label: '微量移液枪 P200', shortLabel: 'P200', minUl: 20, maxUl: 200, micro: true },
  P5: { id: 'P5', label: '刻度移液管 5 mL', shortLabel: '5 mL', minUl: 0, maxUl: 5000, micro: false },
  P10: { id: 'P10', label: '刻度移液管 10 mL', shortLabel: '10 mL', minUl: 0, maxUl: 10000, micro: false },
}

export function toolForVolume(volumeUl: number): ToolId {
  if (volumeUl <= 20) return 'P20'
  if (volumeUl <= 200) return 'P200'
  if (volumeUl <= 5000) return 'P5'
  return 'P10'
}

export function parseToolVolume(text: string, tool: ToolId): { value: number | null; error: string } {
  const value = text.trim() === '' ? Number.NaN : Number(text)
  const spec = toolSpecs[tool]
  if (!Number.isFinite(value)) return { value: null, error: '请输入数字；可输入该量程内任意数值，不会吸附到固定档位。' }
  if (value < spec.minUl || value > spec.maxUl) return { value: null, error: `${spec.shortLabel} 可输入 ${spec.minUl}–${spec.maxUl} μL；当前 ${value} μL 超出量程。` }
  return { value, error: '' }
}

export function expectedToolMatches(step: TransferStep, selected: ToolId): boolean {
  if (step.expectedUl === 20 && (selected === 'P20' || selected === 'P200')) return true
  return selected === step.tool
}

export function displayVolume(volumeUl: number): string {
  return volumeUl >= 1000 ? `${Number((volumeUl / 1000).toFixed(3))} mL（${volumeUl} μL）` : `${volumeUl} μL`
}
export function volumeInputUnit(tool: ToolId): 'μL' | 'mL' {
  return toolSpecs[tool].micro ? 'μL' : 'mL'
}

export function parseSessionVolume(text: string, tool: ToolId): { value: number | null; error: string } {
  if (toolSpecs[tool].micro) return parseToolVolume(text, tool)
  const value = text.trim() === '' ? Number.NaN : Number(text)
  const max = toolSpecs[tool].maxUl / 1000
  if (!Number.isFinite(value)) return { value: null, error: '请输入数字；可输入量程内任意 mL 数值。' }
  if (value < 0 || value > max) return { value: null, error: `${toolSpecs[tool].shortLabel} 可输入 0–${max} mL；当前 ${value} mL 超出量程。` }
  return { value: value * 1000, error: '' }
}
