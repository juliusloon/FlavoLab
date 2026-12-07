import type { Instruction } from './direct.ts'

// 只按类型导入 direct.ts，保持零运行时依赖：direct.ts 顶部已导入各步骤模块，实体导入会成环并触发 TDZ。
export const step = (kind: Instruction['kind'], source: string, text: string, target?: string, detail = ''): Instruction => ({ kind, source, target, text, detail, focus: [source, ...(target ? [target] : [])] })
