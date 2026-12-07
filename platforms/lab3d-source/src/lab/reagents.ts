import type { ReagentLot } from './types.ts'

// 仅为教学算术设定的数值夹具：不主张文献出处、溶解度、实际可配制性或科学可复现性。
// approvedForQuantitativeUse 在此仅授权教学算术；Store 强制每个夹具批次只能用于 teaching_fixture 实验。
export function createTeachingReagentLots(): ReagentLot[] {
  const base: ReagentLot = {
    id: 'teaching-water', reagentId: '教学水', physicalForm: 'solution',
    availableVolumeUl: 10000, solutes: [],
    solvents: [{ solventId: 'water', volumeFraction: 1 }],
    activities: [], sourceKind: 'teaching_fixture', approvedForQuantitativeUse: true,
  }
  return [
    base,
    { ...structuredClone(base), id: 'teaching-methanol', reagentId: '教学甲醇（仅流程算术）',
      solvents: [{ solventId: 'methanol', volumeFraction: 1 }] },
    { ...structuredClone(base), id: 'teaching-sugar', reagentId: '教师任务补糖母液（算术100 mM）',
      solutes: [{ substanceId: 'sugar', concentrationMm: 100 }] },
    { ...structuredClone(base), id: 'teaching-enzyme', reagentId: '教师任务补酶母液（算术1000 mU/mL）',
      activities: [{ enzymeId: 'teaching-enzyme', activityMuPerMl: 1000, activityDefinitionId: 'teaching-assay-only' }] },
    { ...structuredClone(base), id: 'teaching-quercetin', reagentId: '教学槲皮素算术母液（12.5 mM）',
      solutes: [{ substanceId: 'quercetin', concentrationMm: 12.5 }],
      solvents: [{ solventId: 'DMSO', volumeFraction: 1 }] },
    { ...structuredClone(base), id: 'teaching-dmso', reagentId: '教学纯DMSO',
      solvents: [{ solventId: 'DMSO', volumeFraction: 1 }] },
    { ...structuredClone(base), id: 'teaching-unknown', reagentId: '教学未知浓度样例',
      solutes: [{ substanceId: 'unknown-substrate', concentrationMm: null }] },
  ]
}
