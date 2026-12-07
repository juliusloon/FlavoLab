import type { EvidenceKind, RunPhase, RunState } from './types.ts'

// 宽松平面对象守卫：仅排除 null 与数组，不校验原型。
// 面向不可信存档的严格原型校验见 persistenceSchema 的 isRecord，二者不可互换。
export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// 教学上下文一致性：教学数据只能配教学实验。run 缺省按非教学处理。
export function contextMatches(kind: EvidenceKind, run: RunState | undefined): boolean {
  return (kind === 'teaching_fixture') === (run?.dataKind === 'teaching_fixture')
}

// 仅装配与条件设置两相可编辑；含 ready 的三相集属启动审核，语义不同，不可合并。
export function isEditingPhase(phase: RunPhase): boolean {
  return phase === 'assembling' || phase === 'configuring'
}
