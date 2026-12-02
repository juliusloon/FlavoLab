import type { ReagentLot } from './types.ts'

// Mathematical fixtures only: no claim of literature provenance, solubility,
// physical preparation feasibility or suitability for scientific reproduction.
// approvedForQuantitativeUse here permits teaching ARITHMETIC exclusively;
// Store enforces a teaching_fixture run for every fixture lot.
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
