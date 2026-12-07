import rules from '../config/literature_rules.json' with { type: 'json' }
import type { RouteMode } from '../lab/types.ts'
import { escapeHtml as escape } from './practicalPanels.ts'

export interface LiteratureReference {
  routeMode: RouteMode
  title: string
  sourceLabel: string
  sourceUrl: string
  rows: Array<{ id: string; label: string; value: string }>
  notes: string[]
}
const number = (value: number | null | undefined, unit = ''): string =>
  value === null || value === undefined ? '—（文献未明确）' : String(value) + (unit ? ' ' + unit : '')
const times = (values: readonly number[]) => values.map(ms => ms < 3600000 ? ms / 60000 + ' min' : ms / 3600000 + ' h').join('、')
export function getLiteratureReference(routeMode: RouteMode): LiteratureReference {
  if (routeMode.startsWith('R1_')) {
    const route = rules.R1_Pei2019
    const standard = routeMode === 'R1_standard'
    const profile = standard ? route.profiles.standard : route.profiles.fed_batch
    const rows = [
      { id: 'temperature', label: '文献反应温度', value: number(profile.temperature, '°C') },
      { id: 'ph', label: '参考pH', value: number(profile.ph) },
      { id: 'volume', label: standard ? '标准体系体积' : '补料初始体积', value: number(standard ? route.profiles.standard.reaction_volume_ul : route.profiles.fed_batch.initial_reaction_volume_ul, 'μL') },
      { id: 'dmso', label: standard ? 'DMSO参考比例' : 'DMSO初始比例', value: number(standard ? route.profiles.standard.dmso_percent : route.profiles.fed_batch.initial_dmso_percent, '%（体积分数）') },
      { id: 'enzyme', label: '参考终酶活', value: 'AtUGT78D2 ' + number(route.profiles.standard.enzyme_activity_mu_per_ml.AtUGT78D2, 'mU/mL') + '；GmSUS ' + number(route.profiles.standard.enzyme_activity_mu_per_ml.GmSUS, 'mU/mL') },
    ]
    if (!standard) {
      rows.push(
        { id: 'feed', label: '补槲皮素时点', value: times(route.profiles.fed_batch.quercetin_feed.times_ms) },
        { id: 'enzyme_feed', label: '补酶时点', value: times(route.profiles.fed_batch.enzyme_feed.times_ms) },
      )
    }
    return {
      routeMode, title: standard ? 'R1标准双酶反应' : 'R1双酶补料反应',
      sourceLabel: 'Pei等，2019，第456—457页', sourceUrl: route.source.url, rows,
      notes: [
        '温度优化试验峰值为' + number(route.parameter_interpretation.temperature_optimum_c, '°C') + '；文献操作采用' + number(profile.temperature, '°C') + '。',
        standard ? 'DMSO 10%为标准体系的优化参考，不是通用安全阈值。' : '补料后DMSO比例需随实际投料和总体积核算；补料体系上限尚未明确。',
        ...(!standard ? ['8 h补底物与补酶的顺序须在实验方案中另行明确。'] : []),
      ],
    }
  }
  if (routeMode === 'R2_hydrolysis') {
    const route = rules.R2_Zhang2015
    const profile = route.profiles.methods_and_figure5
    const variants = route.evidence_conflicts[0].reported_variants.map(v => number(v.value, '%')).join(' / ')
    return {
      routeMode, title: 'R2芦丁酶解',
      sourceLabel: 'Zhang等，2015，第1259、1261—1262页', sourceUrl: route.source.url,
      rows: [
        { id: 'temperature', label: '文献反应温度', value: number(route.temperature, '°C') },
        { id: 'ph', label: '参考pH', value: number(route.ph) },
        { id: 'substrate', label: '芦丁浓度', value: number(profile.rutin_mm, 'mM') },
        { id: 'enzyme', label: '参考终酶活', value: number(profile.enzyme_activity_mu_per_ml, 'mU/mL') },
        { id: 'dmso', label: 'DMSO配比记载', value: variants },
        { id: 'quench', label: '样品终止条件', value: number(route.quench.temperature, '°C') + '，' + route.quench.duration_ms / 60000 + ' min' },
      ],
      notes: [
        '方法与图注记载5% DMSO，结果段记载0.5%，原文存在不一致；实验前须明确采用的配比。',
        '文献未给出DMSO耐受上限；提取、复溶体积和回收依据需按实际样品补充。',
      ],
    }
  }
  const route = rules.R3_Niu2024
  const fermenter = routeMode === 'R3_fermenter'
  return {
    routeMode, title: fermenter ? 'R3发酵罐全细胞转化' : 'R3摇瓶全细胞转化',
    sourceLabel: 'Niu等，2024，第4页', sourceUrl: route.source.url,
    rows: [
      { id: 'temperature', label: '文献培养温度', value: number(fermenter ? route.profiles.fermenter.temperature : route.profiles.shake_flask.temperature, '°C') },
      { id: 'ph', label: '参考pH', value: number(fermenter ? route.profiles.fermenter.ph : route.profiles.shake_flask.ph) },
      { id: 'strain', label: '产物合成菌株', value: route.production_strain },
      ...(fermenter ? [
        { id: 'volume', label: '初始工作体积', value: number(route.profiles.fermenter.initial_working_volume_ul / 1000, 'mL') },
        { id: 'feed', label: '补槲皮素时点', value: times(route.profiles.fermenter.quercetin_feed.times_ms) },
      ] : [{ id: 'feed', label: '首次加入槲皮素', value: '培养 ' + route.profiles.shake_flask.quercetin_addition_after_culture_start_ms / 3600000 + ' h 后' }]),
    ],
    notes: [
      fermenter ? 'pH 7.0为发酵罐控制条件；补料量须结合当前方案明确。' : '文献未明确摇瓶pH控制设定，不沿用发酵罐的pH 7.0。',
      '全细胞样品的稳定化与前处理条件需另行核实。',
    ],
  }
}
export function renderLiteratureReference(routeMode: RouteMode): string {
  const reference = getLiteratureReference(routeMode)
  return '<section id="literature-reference" aria-labelledby="literature-reference-title" data-route-mode="' + routeMode + '">' +
    '<h2 id="literature-reference-title">文献参考条件</h2><p><strong>' + escape(reference.title) + '</strong></p>' +
    '<dl class="metrics">' + reference.rows.map(row =>
      '<dt>' + escape(row.label) + '</dt><dd data-reference-field="' + row.id + '">' + escape(row.value) + '</dd>').join('') + '</dl>' +
    reference.notes.map(note => '<p class="muted">' + escape(note) + '</p>').join('') +
    '<p class="muted">来源：<a href="' + escape(reference.sourceUrl) + '" target="_blank" rel="noopener noreferrer">' + escape(reference.sourceLabel) + '</a></p>' +
    '<p class="muted">以上为文献参考，当前实验仍按已确认的配制与测定记录核验。</p></section>'
}
