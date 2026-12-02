import rules from '../config/literature_rules.json' with { type: 'json' }
import type { RouteMode, ReagentLot } from './types.ts'

export type SopRole = 'buffer' | 'quercetin' | 'sucrose' | 'udp' | 'ugt' | 'sus' | 'rutin' | 'rhamnosidase' | 'dmso' | 'water' | 'medium'
export interface SopRequirement {
  role: SopRole; label: string; substanceId?: string; enzymeId?: string
  targetConcentrationMm?: number; targetActivityMuPerMl?: number
}
export interface SopStep { id: string; title: string; instruction: string; roles: SopRole[]; target: 'reaction' | 'equipment' }
export interface SopDefinition {
  routeMode: RouteMode; temperatureC: number; ph: number | null; referenceVolumeUl: number | null
  requirements: SopRequirement[]; steps: SopStep[]; notes: string[]
}
export function getSopDefinition(mode: RouteMode): SopDefinition {
  if (mode.startsWith('R1_')) {
    const standard = mode === 'R1_standard', p = rules.R1_Pei2019.profiles.standard, f = rules.R1_Pei2019.profiles.fed_batch
    return { routeMode: mode, temperatureC: standard ? p.temperature : f.temperature, ph: p.ph,
      referenceVolumeUl: standard ? p.reaction_volume_ul : f.initial_reaction_volume_ul,
      requirements: [
        { role: 'buffer', label: '磷酸缓冲液', substanceId: 'phosphate', targetConcentrationMm: p.buffer.concentration_mm },
        { role: 'quercetin', label: '槲皮素', substanceId: 'quercetin', targetConcentrationMm: p.quercetin_mm },
        { role: 'sucrose', label: '蔗糖', substanceId: 'sucrose', targetConcentrationMm: standard ? p.sucrose_mm : f.sucrose_mm },
        { role: 'udp', label: 'UDP', substanceId: 'UDP', targetConcentrationMm: p.udp_mm },
        { role: 'ugt', label: 'AtUGT78D2', enzymeId: 'AtUGT78D2', targetActivityMuPerMl: p.enzyme_activity_mu_per_ml.AtUGT78D2 },
        { role: 'sus', label: 'GmSUS', enzymeId: 'GmSUS', targetActivityMuPerMl: p.enzyme_activity_mu_per_ml.GmSUS },
      ],
      steps: [
        { id: 'buffer', title: '加入反应缓冲液', instruction: '先加入磷酸缓冲液；按母液浓度和最终体积计算加入量。', roles: ['buffer'], target: 'reaction' },
        { id: 'substrates', title: '加入底物与供体再生组分', instruction: '依次加入槲皮素、蔗糖和UDP，核对名义投料及DMSO带入量。', roles: ['quercetin', 'sucrose', 'udp', 'dmso'], target: 'reaction' },
        { id: 'enzymes', title: '加入双酶', instruction: '完整组加入AtUGT78D2与GmSUS；无酶对照跳过加酶。', roles: ['ugt', 'sus'], target: 'reaction' },
        { id: 'conditions', title: '补足体积并设置恒温条件', instruction: '用水补足目标体积，记录混匀与放入恒温设备，设置35°C、pH 7.5；两组核对完成后启动。', roles: ['water'], target: 'equipment' },
      ],
      notes: ['步骤顺序为本课程的操作安排；文献提供的是体系条件，未规定逐管移液顺序。',
        standard ? '参考体系100 μL、DMSO 10%；35°C为操作温度，温度优化峰值为40°C。' : '初始体系1 mL、DMSO 8%；补料上限与8 h补料顺序待方案确认，不自动生成补料。',
        '母液浓度不等于反应终浓度；酶活定义不得跨酶替代。'] }
  }
  if (mode === 'R2_hydrolysis') {
    const r = rules.R2_Zhang2015, p = r.profiles.methods_and_figure5
    return { routeMode: mode, temperatureC: r.temperature, ph: r.ph, referenceVolumeUl: p.reaction_volume_ul,
      requirements: [
        { role: 'buffer', label: '磷酸钠缓冲液', substanceId: 'phosphate', targetConcentrationMm: p.buffer.concentration_mm },
        { role: 'rutin', label: '芦丁', substanceId: 'rutin', targetConcentrationMm: p.rutin_mm },
        { role: 'rhamnosidase', label: 'α-L-鼠李糖苷酶', enzymeId: 'alpha-L-rhamnosidase', targetActivityMuPerMl: p.enzyme_activity_mu_per_ml },
      ],
      steps: [
        { id: 'buffer', title: '加入水解缓冲液', instruction: '先加入磷酸钠缓冲液，参考终浓度50 mM。', roles: ['buffer'], target: 'reaction' },
        { id: 'substrates', title: '确认DMSO配比并加入芦丁', instruction: '先声明采用5%或0.5%的原文配比，再加入芦丁与DMSO；记录这是配方选择，不是耐受上限。', roles: ['rutin', 'dmso'], target: 'reaction' },
        { id: 'enzymes', title: '加入鼠李糖苷酶', instruction: '完整组按1200 mU/mL参考终酶活加入；无酶对照跳过。', roles: ['rhamnosidase'], target: 'reaction' },
        { id: 'conditions', title: '补足体积并设置水浴条件', instruction: '补足体积并混匀，记录55°C、pH 6.5与放入水浴设备；取样后另行进行100°C、30 min终止。', roles: ['water'], target: 'equipment' },
      ], notes: ['原文DMSO存在5%与0.5%冲突，须明确选用依据。', '芦丁母液浓度、甲醇带入量及前处理回收率不得自行补为已知。'] }
  }
  const fermenter = mode === 'R3_fermenter', r = rules.R3_Niu2024
  return { routeMode: mode, temperatureC: r.temperature, ph: fermenter ? r.profiles.fermenter.ph : null,
    referenceVolumeUl: fermenter ? r.profiles.fermenter.initial_working_volume_ul : null,
    requirements: [{ role: 'medium', label: '培养基与碳源', substanceId: 'culture-medium' }],
    steps: [
      { id: 'medium', title: '准备培养基与装液量', instruction: fermenter ? '参考初始装液量0.7 L；最大工作体积须由设备资料确认。' : '文献未明确摇瓶装液量；先由教师确认。练习体积不作为文献数据。', roles: ['medium'], target: 'reaction' },
      { id: 'cells', title: '确认菌株与接种记录', instruction: '完整组记录BS400G工程菌的接种依据；无细胞对照不要求接种。细胞量未测定时保持未知。', roles: [], target: 'reaction' },
      { id: 'conditions', title: '装载培养设备并设定条件', instruction: fermenter ? '设置37°C、pH 7.0；核对通气、溶氧与搅拌依据。' : '设置37°C；摇瓶pH与转速未报告，不沿用发酵罐参数。', roles: ['water'], target: 'equipment' },
    ], notes: [fermenter ? '24 h与48 h补槲皮素的确切用量和载体待确认；不能自动执行。' : '培养12 h后加入槲皮素，不能在启动培养前混入；投料物态与载体待确认。',
      '本步骤练习不生成生长曲线、细胞浓度、产率或样品分析结果。'] }
}
export const isSopLot = (lot: Pick<ReagentLot, 'id'>): boolean => lot.id.startsWith('sop-')
export function sopLotPrefix(mode: RouteMode): string { return 'sop-' + mode + '-' }
export function createSopTeachingLots(mode: RouteMode): ReagentLot[] {
  const prefix = sopLotPrefix(mode)
  const make = (role: SopRole, name: string, concentration?: number, substanceId?: string, activity?: number, enzymeId?: string, dmso = false): ReagentLot => ({
    id: prefix + role, reagentId: '模拟' + name, physicalForm: 'solution', availableVolumeUl: 10000000,
    solutes: substanceId ? [{ substanceId, concentrationMm: concentration ?? null }] : [],
    solvents: [{ solventId: dmso ? 'DMSO' : 'water', volumeFraction: 1 }],
    activities: enzymeId ? [{ enzymeId, activityMuPerMl: activity ?? null, activityDefinitionId: 'teaching-only-' + enzymeId }] : [],
    sourceKind: 'teaching_fixture', approvedForQuantitativeUse: true,
  })
  if (mode.startsWith('R1_')) return [
    make('buffer', '磷酸缓冲液（500 mM）', 500, 'phosphate'),
    make('quercetin', '槲皮素母液（DMSO载体）', mode === 'R1_standard' ? 12.5 : 15.625, 'quercetin', undefined, undefined, true),
    make('sucrose', '蔗糖母液', mode === 'R1_standard' ? 1000 : 2000, 'sucrose'),
    make('udp', 'UDP母液', mode === 'R1_standard' ? 5 : 50, 'UDP'),
    make('ugt', 'AtUGT78D2（1400 mU/mL）', undefined, undefined, 1400, 'AtUGT78D2'),
    make('sus', 'GmSUS（2400 mU/mL）', undefined, undefined, 2400, 'GmSUS'),
    make('water', '水'), make('dmso', 'DMSO', undefined, undefined, undefined, undefined, true),
  ]
  if (mode === 'R2_hydrolysis') return [
    make('buffer', '磷酸钠缓冲液（500 mM）', 500, 'phosphate'),
    { ...make('rutin', '芦丁母液（200 mM，仅计算）', 200, 'rutin'), solvents: [{ solventId: 'methanol', volumeFraction: 1 }] },
    make('rhamnosidase', '鼠李糖苷酶（60000 mU/mL）', undefined, undefined, 60000, 'alpha-L-rhamnosidase'),
    make('dmso', 'DMSO', undefined, undefined, undefined, undefined, true), make('water', '水'),
  ]
  // A labelled volume-only placeholder, never a physically specified culture medium.
  const medium = make('medium', '培养基占位液（仅体积演练）', undefined, 'culture-medium')
  medium.approvedForQuantitativeUse = false
  return [medium, make('water', '水')]
}
