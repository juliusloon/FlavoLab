import type { ScientificValue, ValidationIssue } from '../lab/types.ts'

const labels: Record<string, string> = {
  draft: '实验草案', assembling: '配制中', configuring: '条件设置', ready: '待启动', running: '进行中', finished: '已结束', aborted: '已中止',
  idle: '未开始', waiting_action: '等待操作', paused: '已暂停',
  scheduled: '已计划', due: '待操作', in_progress: '操作中', completed: '已完成', skipped: '已跳过', missed: '已错过',
  planned: '待取样', collected: '已取样', quenching: '终止处理中', quenched: '已终止', processing: '前处理中',
  ready_for_analysis: '分析流程就绪', exhausted: '样品已用尽', invalid: '需复核',
  known: '名义组成已知', partly_unknown: '部分组成待确认', reaction_unknown: '反应后实际余额待确认',
  approved: '已审核', stale: '待重新计算', current: '当前结果',
  nominal: '名义配制', observation: '实测记录', literature: '文献参考', prediction: '预测数据', teaching_fixture: '教学示例数据',
  student_measurement: '学生实测记录', literature_case: '文献参考数据', reference_case: '其他参考数据',
  complete: '完整实验组', no_enzyme: '无酶对照', no_cells: '无细胞对照',
  sample_rack: '样品架', hplc: 'HPLC分析台',
  R1_standard: 'R1标准反应', R1_fed_batch: 'R1补料反应', R2_hydrolysis: 'R2芦丁水解',
  R3_shake_flask: 'R3摇瓶培养', R3_fermenter: 'R3发酵罐培养',
}
export function stateLabel(value: string): string { return labels[value] ?? '状态待确认' }
export function substanceLabel(value: string): string {
  return ({
    quercetin: '槲皮素', sucrose: '蔗糖', udp: 'UDP', UDP: 'UDP', water: '水', methanol: '甲醇', DMSO: 'DMSO',
    phosphate: '磷酸盐', sodium_phosphate: '磷酸钠', rutin: '芦丁', AtUGT78D2: 'AtUGT78D2', GmSUS: 'GmSUS',
    'alpha-L-rhamnosidase': 'α-L-鼠李糖苷酶', 'culture-medium': '培养基（组成待确认）',
    sugar: '糖（教学示例）', 'teaching-enzyme': '酶（教学示例）', 'unknown-substrate': '底物（浓度待定）',
  } as Record<string, string>)[value] ?? value
}
const reasonLabels: Record<string, string> = {
  'volume.zero': '总体积为零，暂不能计算浓度或比例',
  'input.unknown': '所需参数尚未明确', 'stock.concentration_unknown': '母液浓度未知',
  'stock.activity_unknown': '母液酶活未知', 'solvent.composition_unknown': '溶剂组成不完整',
  'prior.composition_unknown': '此前组成尚未确认', 'dmso.budget_unset': '尚未明确DMSO最终用量',
  'reaction.actual_balance_unknown': '反应后实际余额缺少观测或模型依据',
  'reaction.activity_unknown': '反应后酶活缺少测定依据', 'lot.unapproved_for_quantitation': '母液尚未完成定量审核',
  'withdrawal.composition_unknown': '取样时实际组成未知', 'withdrawal.not_mixed': '尚未记录混匀',
  'numeric.non_finite': '数值超出有效计算范围', 'sample.not_collected': '尚未实际取样',
  'sample.processing_balance_unobserved': '前处理后的实际物料余额缺少测定依据',
  'sample.quench_addition_missing': '终止试剂加入记录不完整', 'sample.reconstitution_volume_missing': '复溶体积缺失',
  'sample.recovered_volume_missing': '回收液体积缺失', 'sample.filtrate_volume_missing': '滤液体积缺失',
  'sample.dried_volume_not_defined': '冻干后的液体体积未定义', 'sample.residual_solvent_unobserved': '残留溶剂尚未测定',
  'calibration.missing': '缺少标准曲线', 'calibration.not_approved': '标准曲线尚未审核',
  'analysis.dependency_changed': '原始数据、标曲或前处理依据已更新，请重新计算',
  'analysis.processing_basis_missing': '原反应回算所需的前处理依据不完整',
  'analysis.processing_loss_unverified': '提取或复溶的回收依据不完整',
  'analysis.out_of_calibration_range': '结果超出标准曲线适用范围',
  'analysis.negative_backcalculation': '反算浓度异常，请核对峰面积和标曲',
  'analysis.signal_missing': '缺少原始信号', 'analysis.peak_area_missing': '缺少峰面积',
  'analysis.unit_mismatch': '数据单位不一致', 'analysis.method_analyte_mismatch': '分析方法或分析物不匹配',
}
export function reasonLabel(code: string): string {
  if (reasonLabels[code]) return reasonLabels[code]
  if (code.startsWith('calibration.')) return '标准曲线尚未满足定量要求'
  if (code.startsWith('sample.')) return '样品处理记录尚不完整'
  if (code.startsWith('analysis.')) return '分析依据尚未满足定量要求'
  if (code.startsWith('stock.') || code.startsWith('lot.')) return '母液参数尚未核实'
  if (code.startsWith('solvent.')) return '溶剂组成尚未明确'
  return '所需实验参数尚未明确'
}
export function valueReason(value: Pick<ScientificValue, 'reasonCodes'>): string {
  return [...new Set(value.reasonCodes.map(reasonLabel))].join('；') || '所需实验参数尚未明确'
}
export function manualText(input: string): string {
  let text = input
  const phrases: Record<string, string> = {
    'sameTimeOrder': '同一时点执行顺序', '业务事务': '实验操作', '业务操作': '实验操作', '业务版本': '记录修订号', '业务约束': '实验条件要求',
    '程序校验': '实验条件核验', '阻断项': '待补充条件', '定量阻断': '定量条件未满足', '冷却期间': '提示间隔内',
    '不冒充原文事件': '自定义实验任务', '非论文原文事件': '自定义实验任务',
    '非原文事件': '自定义实验任务', '原子扣减': '同步扣减', '原子取样': '取样并同步记录来源',
    '不生成结果': '结果需另行测定', '不补造数据': '按实际情况记录', '不由3D位置推断身份': '按样品编号确认身份',
    '不能冒充': '不能作为', '不冒充': '不作为', '没有从其他任务补齐缺失参数': '缺失参数请按本样品实际情况填写',
    '不宣称存在实测温度曲线': '未提供实测温度曲线', '确定性的规则提示': '规则提示',
    '状态机': '实验流程', '程序时间轴': '实验时间轴', '教师任务': '自定义实验任务', '原子性': '记录一致性', '原子': '同步',
    '内存实验': '当前实验记录', '当前模块': '当前实验', '当前上下文': '当前实验', '实验上下文': '当前实验',
    '样品生命周期': '当前样品状态', '后台策略': '离开页面后的计时方式',
    'JSON': '数据文件', 'schemaVersion': '保存格式版本', 'ScientificValue': '实验数值',
    'Group.visible': '器材显示', 'Store': '实验记录', 'payload': '操作参数', 'revision': '记录修订号',
    'NaN': '无效数值', 'Infinity': '超出有效范围的数值', 'null': '未确定',
    'stale': '待重新计算', 'teaching_fixture': '教学示例数据', 'nominal': '名义配制',
    'HMR': '页面更新', 'DOM': '页面', 'API': '服务接口',
  }
  // 词条均非空；用函数形式替换，避免替换文本中的 $ 记号被当作模式解释。
  for (const [from, to] of Object.entries(phrases)) text = text.replaceAll(from, () => to)
  text = text.replace(/\b(?:draft|assembling|configuring|ready|running|finished|aborted|waiting_action|idle|paused)\b/g, s => stateLabel(s))
  text = text.replace(/\b(?:[a-z]+[._])+[a-z_]+\b/g, '相关实验条件')
  return text
}
const issueLabels: Record<string, string> = {
  'action.invalid': '操作参数不完整，请核对填写内容。',
  'revision.conflict': '实验记录已更新，请重新预览后再操作。',
  'ledger.preview_conflict': '容器或母液余量已变化，请重新预览。',
  'ledger.phase_locked': '请在配制或条件设置阶段加样；反应开始后按时间计划操作。',
  'start.active_component_missing': '完整实验组尚未记录所需酶或细胞的加入，请先完成该组配制。',
  'start.ledger_not_ready': '各组须达到目标体积并记录混匀后，方可启动。',
  'dmso.budget_exceeded': '拟加入的DMSO超过方案最终允许用量，请调整加入量。',
  'sample.quench_too_early': '终止处理时间尚未达到要求，请继续计时。',
  'sample.quantitative_blockers_saved': '样品记录已保存；定量前请补齐所列条件。',
  'analysis.capability_gaps_saved': '分析核验已保存；缺失结果保持未确定，请补充所列依据。',
  'analysis.ui_invalid_json': '数据文件格式不符合要求，请检查字段、单位和数值。',
  'analysis.dependency_changed': '原始信号、标曲或前处理依据已更新，请重新计算。',
}
export function issueText(issue: ValidationIssue): string {
  return issueLabels[issue.ruleId] ?? manualText(issue.message)
}
export function savedTimeText(value: string): string {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ?
    new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'medium' }).format(date) : '时间未明确'
}

/** 学生指引文案复用这一既有语言层，不另建重复术语表。 */
export const guideCopy = {
  begin: '开始本路线操作练习',
  introduction: '建立独立练习后，跟随步骤完成两组操作；已有记录会保留。',
  preparation: '选中器材和选择量程属于操作准备，不计为实验步骤完成。',
  choose: '选择本步试剂', volume: '选择移液量程', retrieve: '从冰盒取用本步酶液',
  aspirate: '吸取本步试剂', dispense: '向当前组容器排液', mix: '混匀本组反应液',
  place: '将本组容器放入设备', reference: '核对文献设定', commit: '确认本组设备条件',
  audit: '核对各组启动条件', start: '启动当前实验', inoculate: '记录本组接种',
  scheme: '确认本次文献方案', samples: '查看运行计划与取样', process: '完成样品终止与前处理',
  analysis: '核对分析资格与缺项', event: '完成当前到期任务',
  otherGroup: '本组已准备完成，请准备另一组；合法对照按各自要求操作。',
  incomplete: '还有准备事项未完成，请先核对各组试剂、混匀和设备条件。',
  planTeaching: '移液档位与母液用量为教学计划；文献条件另行标明来源。',
  planReference: '条件参考现有文献方案；母液资料待确认，未知参数不按零处理。',
} as const
export function guideDisabledReason(reason?: string): string {
  if (!reason) return '当前操作尚未开放，请先完成任务指引中的准备事项。'
  return manualText(reason)
    .replace(/先填写当前组的反应体积与器材|先填写反应体积与器材/g, '请先开始本路线操作练习')
    .replace(/未登记当前数据类型的母液/g, '当前任务尚缺可用试剂，请联系教师确认')
    .replace(/当前阶段不允许装配修改/g, '当前阶段请按运行或样品任务继续操作')
}

export function guideStepStatusLabel(status: 'complete' | 'current' | 'locked' | 'skipped'): string {
  return { complete: '已完成', current: '当前步骤', locked: '尚未开放', skipped: '本对照无需操作' }[status]
}

export interface StudentRejection { situation: string; reason: string; next: string }
export function studentRejection(message: string, ruleId: string | undefined, nextInstruction: string): StudentRejection {
  const clean = (text: string) => manualText(text)
    .replace(/\b(?:run|group|container|sample|action|operation)[-:][a-zA-Z0-9_-]{12,}\b/g, '当前对象')
    .replace(/\b(?:[a-z]+[._])+[a-z_]+\b/g, '当前实验条件')
  const next = clean(nextInstruction) || '请先定位当前器材，按任务卡完成准备。'
  if (ruleId === 'interaction.cold_handling') {
    return { situation: '本步酶液尚未取出。', reason: '本次练习要求先从冰盒取用酶液，再吸液。', next: '先取出本步酶管，再用移液器吸取。' }
  }
  if (ruleId?.includes('revision') || ruleId?.includes('stale') || ruleId === 'interaction.preview_stale') {
    return { situation: '实验记录已更新。', reason: '刚才的操作依据已变化，不能继续沿用。', next: '重新选择当前试剂与量程，再按任务卡操作。' }
  }
  if (ruleId?.startsWith('sample.') && /终止|灭活|处理时间/.test(message)) {
    return { situation: '样品处理尚未完成。', reason: clean(message), next: '先在样品处理入口核对终止与前处理，再进行交接。' }
  }
  return { situation: '本次操作尚未完成。', reason: clean(message) || '当前准备条件尚未齐备。', next }
}
export function presentedControlLabel(id: string, label: string): string {
  const labels: Record<string, string> = {
    'device-start': '启动恒温设备', 'device-save': '确认设备设定', 'device-reference': '选择文献设定',
    'device-pause': '暂停／继续实验', 'temperature-plus': '温度＋', 'temperature-minus': '温度−',
    'hplc-inject': '进样并核对分析资格',
  }
  return labels[id] ?? manualText(label)
}

export function guideVolumeText(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ?
    new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 6 }).format(value) + ' μL' : '—（未知）'
}
export function additionInstruction(stage: string, reagent: string, volume: number | null, remaining: number | null): string {
  if (stage === 'choose') return '先选择' + reagent + '，再选择本批次量程。'
  if (stage === 'volume') {
    return remaining === null ? '请选择' + reagent + '的可用量程；计划用量依据尚不完整。' :
      reagent + '计划还需 ' + guideVolumeText(remaining) + '，请选择下方可用量程。'
  }
  if (stage === 'aspirate') {
    return volume === null ? '请先为' + reagent + '选择量程。' :
      '吸取' + reagent + ' ' + guideVolumeText(volume) + '，再移到本组反应容器排液。'
  }
  if (stage === 'dispense') {
    return volume === null ? '请核对待排液操作。' : '将已吸取的' + reagent + ' ' + guideVolumeText(volume) + ' 排入本组反应容器。'
  }
  return '先从冰盒取用本步酶液，再选择量程吸取。'
}

/** 模型画面、任务卡与指引气泡共用同一措辞。 */
export function devicePresentationText(view: { deviceStatus?: 'proposed' | 'saved' | 'running' | 'paused' | 'finished'; temperatureC: number; ph: number | null; rpm: number | null; routeMode: string }): string {
  const state = { proposed: '拟设定', saved: '已设定', running: '运行中', paused: '计时已暂停', finished: '已结束' }[view.deviceStatus ?? 'proposed']
  return state + ' · 温度 ' + view.temperatureC + '°C' +
    (view.routeMode === 'R3_fermenter' ? ' · pH ' + (view.ph ?? '—') + ' · ' + (view.rpm ?? '—') + ' rpm' : '') + ' · 非传感器实测'
}
export function pipettePresentationText(view: { volumeUl: number | null; pending: boolean }): string {
  if (view.volumeUl === null) return '尚未选择量程'
  if (view.pending) return '已吸 ' + guideVolumeText(view.volumeUl) + '，待排液 · 尚未扣库存'
  return '当前量程 ' + guideVolumeText(view.volumeUl)
}

export function analysisReviewLabel(status: import('../lab/types.ts').SampleAnalysisAssessment['status']): string {
  return {
    not_reviewed: '尚未检查', evidence_gap_recorded: '已记录缺项', qualified: '具备进样液定量资格',
    result_available: '已有计算结果', stale: '原结果待重新计算',
  }[status]
}
