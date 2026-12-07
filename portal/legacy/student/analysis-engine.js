const fmt = n => n === null || n === undefined || !Number.isFinite(n) ? '—' : String(Number(n.toFixed(4)));
const finite = value => typeof value === 'number' && Number.isFinite(value);

// 取样时点解析：逗号（中英文）或空白分隔，逐项转数值。
export function sampleTimeValues(value) {
  return String(value ?? '').split(/[,，\s]+/).filter(Boolean).map(Number);
}

export function extractConditions(conditionsText) {
  const raw = String(conditionsText ?? ''), reaction = raw.split(/[；;。]/).filter(part => !/终止|灭活|淬灭|须回|不套|待核|未给/.test(part)).join('；');
  const temp = reaction.match(/(\d+(?:\.\d+)?)\s*°?C\b/i), ph = reaction.match(/pH\s*(\d+(?:\.\d+)?)/i);
  const conc = reaction.match(/(?:槲皮素|芦丁|底物)\s*(\d+(?:\.\d+)?)\s*mM\b/i), dur = reaction.match(/(\d+(?:\.\d+)?)\s*(h|hr|min)\b/i);
  return {parsed: {temperature_c: temp ? Number(temp[1]) : null, ph: ph ? Number(ph[1]) : null, substrate_mm: conc ? Number(conc[1]) : null, duration_min: dur ? Number(dur[1]) * (/^min$/i.test(dur[2]) ? 1 : 60) : null}, raw};
}
const BASE_FIELDS = [['temperature', '温度（°C）', 'temperature_c'], ['ph', 'pH', 'ph'], ['concentration', '底物浓度（mM）', 'substrate_mm'], ['duration', '时长（min）', 'duration_min']];
const EXTRA_FIELDS = [
  ['volume', '反应体积（mL）', 'reaction_volume_ml', 'number'], ['scale', '规模／条件组', 'scale', 'text'],
  ['feedSchedule', '补料与补酶日程', 'feedSchedule', 'text'], ['buffer', '缓冲液', 'buffer', 'text'],
  ['dmso', 'DMSO比例（%v/v）', 'dmso', 'text'], ['strain', '菌株', 'strain', 'text'],
  ['ugtActivity', 'UGT（mU/mL）', 'ugtActivity', 'number'], ['susActivity', 'GmSUS（mU/mL）', 'susActivity', 'number'],
  ['enzymeActivity', 'α-L-鼠李糖苷酶（mU/mL）', 'enzyme_activity_units_ml', 'enzyme_units']
];
function legacyCompare(plan, record) {
  const text = record?.category === '方法条件' ? `${record.value ?? ''}；${record.conditions ?? ''}` : record?.conditions ?? '';
  const {parsed} = extractConditions(text);
  const fields = BASE_FIELDS.map(([key, label, refKey]) => {
    const raw = String(plan?.[key] ?? '').trim(), value = raw === '' ? null : Number(raw), refValue = parsed[refKey];
    if(value === null || Number.isNaN(value)) return {key, label, status: '—', planValue: raw || null, refValue: null};
    if(refValue === null) return {key, label, status: '？', planValue: value, refValue: null};
    return {key, label, status: value === refValue ? '✔' : '△', planValue: value, refValue};
  });
  const status = fields.some(f => f.status === '△') ? 'mismatch' : fields.some(f => f.status === '？') ? 'incomplete' : 'review';
  return {fields, status, summary: status === 'mismatch' ? '条件不同，只作参照' : status === 'incomplete' ? '条件完整性不足，只作方向参照' : '仅有部分条件可对照，须明确实验组ID'};
}
export function comparePlanToRecord(plan, record) {
  const group = record?.condition_group;
  if(!group) return legacyCompare(plan, record);
  const conflicts = new Set((group.conflicts || []).map(conflict => conflict.field));
  const make = (key, label, refValue, kind) => {
    const raw = String(plan?.[key] ?? '').trim();
    if(conflicts.has(key)) {
      const conflict = group.conflicts.find(item => item.field === key);
      return {key, label, status: '？', planValue: raw || null, refValue: conflict.values.join(' / '), reason: '原文条件冲突，未擅自选定标准答案'};
    }
    if(refValue === undefined || refValue === null || refValue === '') return {key, label, status: '？', planValue: raw || null, refValue: null, reason: '原文未给或不适用'};
    if(!raw) return {key, label, status: '—', planValue: null, refValue, reason: '方案未填'};
    if(kind === 'text') return {key, label, status: raw === String(refValue) ? '✔' : '△', planValue: raw, refValue};
    const planNumber = Number(raw), expected = kind === 'enzyme_units' ? planNumber / 1000 : planNumber;
    if(!Number.isFinite(planNumber)) return {key, label, status: '△', planValue: raw, refValue};
    return {key, label, status: Math.abs(expected - Number(refValue)) < 1e-9 ? '✔' : '△', planValue: raw, refValue};
  };
  const fields = [
    ...BASE_FIELDS.map(([key, label, refKey]) => make(key, label, group[refKey], 'number')),
    ...EXTRA_FIELDS.filter(([,,refKey]) => group[refKey] !== undefined || conflicts.has(refKey === 'enzyme_activity_units_ml' ? 'enzymeActivity' : refKey)).map(([key, label, refKey, kind]) => make(key, label, group[refKey], kind))
  ];
  const conflict = fields.some(field => field.reason === '原文条件冲突，未擅自选定标准答案');
  const mismatch = fields.some(field => field.status === '△'), incomplete = fields.some(field => ['？', '—'].includes(field.status));
  const explicitId = String(plan?.conditionGroupId ?? '') === String(group.id ?? '');
  const status = conflict ? 'conflict' : mismatch ? 'mismatch' : incomplete || !explicitId ? 'incomplete' : 'match';
  const summary = status === 'match' ? '已按明确实验组ID和完整条件核对一致' : status === 'conflict' ? '原文存在未解决条件冲突，不能自动匹配为标准组' : status === 'mismatch' ? '条件不同，只作文献参照，不返回预测' : '须明确实验组ID并补齐条件；不因数值相近自动匹配';
  return {fields, status, summary, conditionGroupId: group.id ?? null, explicitId};
}
export function readRecordValue(record, role) {
  if(!record || typeof role !== 'string' || !role) return null;
  const measurement = (record.measurements || []).find(item => item?.role === role);
  return measurement && finite(measurement.value) ? measurement.value : null;
}
const MW_IQ = {constant: 464.38, role: '异槲皮苷分子量（PubChem CID 5280804）'};
const MW_Q = {constant: 302.24, role: '槲皮素分子量（PubChem CID 5280343）'};
const INPUT_UNITS = {
  product_60m: 'mM',
  product_240m: 'mM',
  substrate_20mm: 'mM',
  conversion: '%',
  product_mm: 'mM',
  sus_120_product: 'mM',
  sus_12_product: 'mM',
  product_mm_nominal: 'mM',
  cumulative_substrate_mm: 'mM',
  product_g_l: 'g/L',
  bscg_product_g_l: 'g/L',
  bs103g_udp_g_l: 'g/L（按细胞体积归一）',
  bs103g_udp_figure_g_l: 'g/L（按细胞体积归一）',
  bscg_udp_g_l: 'g/L（按细胞体积归一）',
  production_window_hours: 'h',
  ...Object.fromEntries([4, 6, 8, 10, 12].flatMap(n => [[`product_${n}`, 'g/L'], [`feed_${n}`, 'g/L']])),
};
const input = (recordId, role) => ({recordId, role, unit: INPUT_UNITS[role]});
export const CALC_WHITELIST = [
  {id: 'CALC-R2-01', route: 'R2', title: '六十分钟产物摩尔收率', evidenceIds: ['ZHANG2015-TEXT-060'], inputs: [input('DQ-R2-02', 'product_60m'), input('DQ-R2-01', 'substrate_20mm')], op: 'ratio', expression: '18.25 mM ÷ 20 mM × 100%', unit: '%（产物摩尔收率 · 60 min）', note: '一比一计量与同体积基准假设；原文报告91%，不是独立底物转化率、分离收率或纯度。'},
  {id: 'CALC-R2-02', route: 'R2', title: '二百四十分钟产物摩尔收率', evidenceIds: ['ZHANG2015-TEXT-240'], inputs: [input('DQ-R2-03', 'product_240m'), input('DQ-R2-01', 'substrate_20mm')], op: 'ratio', expression: '19.87 mM ÷ 20 mM × 100%', unit: '%（产物摩尔收率 · 240 min）', note: '正文终点，不在Fig.5；原文报告99%，不补画90—240 min曲线或计算残余底物转化率。'},
  {id: 'CALC-R1-01', route: 'R1', title: '相同UDP-Glc下GmSUS组间转化差', evidenceIds: ['PEI2019-T01'], inputs: [input('DQ-R1-03', 'conversion'), input('DQ-R1-02', 'conversion')], op: 'diff', expression: '98.4% − 64.8%', unit: '百分点（conversion差）', note: '相同1.25 mM UDP-Glc下的描述性组间差；不套30 min，不作显著性。'},
  {id: 'CALC-R1-02', route: 'R1', title: '双酶直接供体与再生组转化差', evidenceIds: ['PEI2019-T01'], inputs: [input('DQ-R1-03', 'conversion'), input('DQ-R1-04', 'conversion')], op: 'diff', expression: '98.4% − 96.8%', unit: '百分点（conversion差）', note: '1.25 mM UDP-Glc组与0.25 mM UDP再生组之差，不是普遍增益。'},
  {id: 'CALC-R1-03', route: 'R1', title: 'GmSUS 60→120 mU/mL浓度增量', evidenceIds: ['PEI2019-T02'], inputs: [input('DQ-R1-06', 'product_mm'), input('DQ-R1-05', 'product_mm')], op: 'diff', expression: '0.45 mM − 0.23 mM', unit: 'mM（目标物浓度差）', note: '固定UGT 70 mU/mL；无重复值与误差，不计算显著性或连续预测。'},
  {id: 'CALC-R1-04', route: 'R1', title: 'GmSUS 120→240 mU/mL浓度增量', evidenceIds: ['PEI2019-T02'], inputs: [input('DQ-R1-07', 'product_mm'), input('DQ-R1-06', 'product_mm')], op: 'diff', expression: '0.53 mM − 0.45 mM', unit: 'mM（目标物浓度差）', note: '离散相邻档位之差；不可插值。'},
  {id: 'CALC-R1-T02-FOLD', route: 'R1', title: 'GmSUS 12→120 mU/mL浓度倍数', evidenceIds: ['PEI2019-T02'], inputs: [input('DQ-R1-T02', 'sus_120_product'), input('DQ-R1-T02', 'sus_12_product')], op: 'ratio-fold', expression: '0.45 mM ÷ 0.056 mM', unit: '倍（终点为较低档的倍数）', note: '复核原文约八倍的表述；不是净增八倍。'},
  {id: 'CALC-R1-FED-YIELD', route: 'R1', title: '补料组名义累计投料转化率复核', evidenceIds: ['PEI2019-RESULT-FED'], inputs: [input('DQ-R1-08', 'product_mm_nominal'), input('DQ-R1-08', 'cumulative_substrate_mm')], op: 'ratio', expression: '8.25 mM ÷ 8.75 mM × 100%', unit: '%（名义累计投料摩尔转化率）', note: '初始加六次名义投料；终体积和补料体积未给，不是精确物料平衡或分离收率。'},
  {id: 'CALC-R3-01', route: 'R3', title: '两种文献菌株产物浓度比', evidenceIds: ['NIU24-F04-B-BGL-PGI-TITER', 'NIU24-F01-B-TITER'], inputs: [input('DQ-R3-04', 'product_g_l'), input('DQ-R3-01', 'bscg_product_g_l')], op: 'ratio-fold', expression: '5.83 g/L ÷ 0.37 g/L', unit: '倍（描述性产物浓度比）', note: '跨多轮菌株与图表条件，不能归为单基因效应或将收益线性相乘。'},
  {id: 'CALC-R3-02', route: 'R3', title: '罐体B终点摩尔浓度', evidenceIds: ['NIU24-F06-B-GLUCOSE-FRUCTOSE-FEDBATCH'], inputs: [input('DQ-R3-06-B', 'product_g_l'), MW_IQ], op: 'mw', expression: '35.6 g/L ÷ 464.38 g/mol × 1000', unit: 'mmol/L', note: '是终点摩尔浓度，不是yield、总物质的量或生产强度。'},
  {id: 'CALC-R3-DONOR-UDP', route: 'R3', title: 'BS103G胞内UDP-Glc相对变化', evidenceIds: ['NIU24-F01-C-UDPGLC'], inputs: [input('DQ-R3-02', 'bs103g_udp_g_l'), input('DQ-R3-02', 'bscg_udp_g_l')], op: 'percent-change', expression: '(0.288 − 0.089) ÷ 0.089 × 100%', unit: '%（相对增加）', note: '正文0.288与Fig.1C对照0.089复核作者223.6%；图内柱标0.2828另算，两者冲突保留。胞内浓度不能与培养液产物做物料平衡。'},
  {id: 'CALC-R3-DONOR-UDP-FIG', route: 'R3', title: 'Fig.1C柱标口径的供体变化', evidenceIds: ['NIU24-F01-C-UDPGLC'], inputs: [input('DQ-R3-02', 'bs103g_udp_figure_g_l'), input('DQ-R3-02', 'bscg_udp_g_l')], op: 'percent-change', expression: '(0.2828 − 0.089) ÷ 0.089 × 100%', unit: '%（按Fig.1C柱标的相对增加）', note: '仅按同图柱标复算；与正文0.288和223.6%的冲突未解决，不指定唯一正确数值。'},
  ...[4, 6, 8, 10, 12].map(feed => ({id: `CALC-R3-FEED-${String(feed).padStart(2, '0')}`, route: 'R3', title: `${feed} g/L投料组初始投料摩尔收率`, evidenceIds: ['NIU24-F05-FEED48H'], inputs: [input('DQ-R3-05', `product_${feed}`), input('DQ-R3-05', `feed_${feed}`), MW_IQ, MW_Q], op: 'feed-molar-yield', expression: `产物g/L ÷ 464.38 ÷ (${feed} g/L ÷ 302.24) × 100%`, unit: '%（初始nominal投料摩尔收率）', note: '由图上印刷值派生；同体积基准假设，与终点两物质饼图占比不同，不是本次观测。'})),
  {id: 'CALC-R3-PRODUCTIVITY-B', route: 'R3', title: '罐体B生产强度时间窗核查', evidenceIds: ['NIU24-F06-B-GLUCOSE-FRUCTOSE-FEDBATCH'], inputs: [input('DQ-R3-06-B', 'product_g_l'), input('DQ-R3-06-B', 'production_window_hours')], op: 'productivity', expression: '35.6 g/L ÷ 明确生产时间窗', unit: 'g/L/h', note: '原文0.59可能采用首次投料后的时间窗口，但未明确；时间窗口未核定前不可计算，不得任意除以84 h。'}
];
const LABELS = ['原文报告值 · 非本次观测', '计算值 · 由文献报告值得出', '来源与条件需核对'];
function readInput(input, records) {
  if(finite(input.constant)) return input.constant;
  const record = records?.[input.recordId];
  if(input.role) {
    const m = record?.measurements?.find(x => x.role === input.role);
    return input.unit && m?.unit === input.unit ? readRecordValue(record, input.role) : null;
  }
  return null;
}
export function compute(whitelistId, recordsById) {
  const item = CALC_WHITELIST.find(x => x.id === whitelistId);
  if(!item) throw Error(`未知计算项：${whitelistId}`);
  const values = item.inputs.map(input => readInput(input, recordsById));
  let result = null;
  if(values.every(finite)) {
    const [a, b, c, d] = values;
    if(item.op === 'ratio' || item.op === 'percent-change') result = item.op === 'ratio' ? a / b * 100 : (a - b) / b * 100;
    if(item.op === 'ratio-fold') result = a / b;
    if(item.op === 'diff') result = a - b;
    if(item.op === 'mw') result = a / b * 1000;
    if(item.op === 'feed-molar-yield') result = (a / c) / (b / d) * 100;
    if(item.op === 'productivity') result = a / b;
    if(finite(result)) result = Number(result.toFixed(4)); else result = null;
  }
  const [a, b, c, d] = values.map(fmt);
  const substituted = ({ratio: `${a} ÷ ${b} × 100%`, diff: `${a} − ${b}`, 'ratio-fold': `${a} ÷ ${b}`, mw: `${a} ÷ ${b} × 1000`, 'percent-change': `(${a} − ${b}) ÷ ${b} × 100%`, 'feed-molar-yield': `(${a} ÷ ${c}) ÷ (${b} ÷ ${d}) × 100%`, productivity: `${a} ÷ ${b}`})[item.op];
  return {id: item.id, title: item.title, expression: item.expression, substituted, result, unit: item.unit, note: item.note, labels: [...LABELS], evidenceIds: [...item.evidenceIds], inputs: item.inputs.map((input, i) => ({...input, value: values[i]})), dataNature: result === null ? 'uncomputable' : 'derived_from_literature'};
}
export const GAP_OPTIONS = ['缺标准曲线/校准链', '缺原始峰表或图谱积分', '缺重复测量值', '缺本方案实测数据', '缺体积/最终体积', '缺补料或投料分母', '缺计时零点/生产时间窗', '原文条件组冲突', '其他'];
