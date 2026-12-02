import type { RouteMode } from '../lab/types.ts'
import { getSopDefinition } from '../lab/sopDefinitions.ts'
export interface PreparationField {
  id: string; label: string; help: string; value: number | null; placeholder: string; required: boolean
}
export function preparationGuide(mode: RouteMode): { title: string; intro: string; fields: PreparationField[]; notes: string[] } {
  const definition = getSopDefinition(mode)
  const capacity = mode === 'R3_fermenter' ? 1300000 : null
  return {
    title: '反应体积与器材',
    intro: '告诉系统本组准备配成多少反应液、使用多大的容器，以及移液器能准确移取的范围。这里只填写计划，不会自动加液。',
    fields: [
      { id: 'targetVolumeUl', label: '本组最终反应液体积（μL）', help: definition.referenceVolumeUl === null ? '文献未明确摇瓶装液量，请按教师确认值填写。' : '参考体积为 ' + definition.referenceVolumeUl + ' μL；若缩放体系，请先由教师确认。', value: definition.referenceVolumeUl, placeholder: '按本组计划填写', required: true },
      { id: 'capacityUl', label: '容器标称容量（μL）', help: '查看所用反应管、摇瓶或发酵罐的规格；不是要加入的液体体积。' + (capacity ? '文献发酵罐标称容量1.3 L。' : ''), value: capacity, placeholder: '读取器材规格', required: true },
      { id: 'maxWorkingVolumeUl', label: '本次允许装液的上限（μL）', help: '由器材说明或教师确认，需为混匀和操作留出空间；不得超过标称容量。', value: null, placeholder: '按器材要求填写', required: true },
      { id: 'dmsoBudgetUl', label: '本组允许加入的DMSO总量（μL）', help: mode === 'R1_standard' ? '100 μL标准体系按10%配比对应10 μL；这是本次配方预算。' : mode === 'R2_hydrolysis' ? '原文5%与0.5%不一致，先确认采用配比；不能把配方比例当作耐受上限。' : '文献未明确通用上限；待教师确认时可留空，留空不表示允许无限加入。', value: mode === 'R1_standard' ? 10 : null, placeholder: '待确认时留空', required: false },
      { id: 'minTransferUl', label: '移液器最小准确移取量（μL）', help: '填写所选移液器的实际量程下限，不要按反应总体积猜测。', value: null, placeholder: '读取移液器量程', required: true },
      { id: 'maxTransferUl', label: '移液器最大准确移取量（μL）', help: '填写本次单次移液的量程上限；大体积加液应按实际器材分次操作。', value: null, placeholder: '读取移液器量程', required: true },
    ],
    notes: ['单位换算：1 mL = 1000 μL；0.7 L = 700000 μL。', '须满足：最终反应液体积 ≤ 允许装液上限 ≤ 容器标称容量。', ...definition.notes],
  }
}
