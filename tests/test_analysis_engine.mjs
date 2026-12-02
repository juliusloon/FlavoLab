import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { extractConditions, comparePlanToRecord, CALC_WHITELIST, compute, GAP_OPTIONS } from '../portal/legacy/student/analysis-engine.js';

const content = JSON.parse(fs.readFileSync(new URL('../portal/legacy/student/content/demo-content.json', import.meta.url), 'utf8'));
const byId = Object.fromEntries(content.data_query.records.map(r => [r.id, r]));

test('extractConditions parses temperature, pH, substrate and duration; missing fields stay null', () => {
  const full = extractConditions('pH 6.5；55 °C；芦丁 20 mM；反应 240 min；其余按原文。');
  assert.deepEqual(full.parsed, { temperature_c: 55, ph: 6.5, substrate_mm: 20, duration_min: 240 });
  const hours = extractConditions('35 °C；pH 7.5；16 h 补料批次。');
  assert.equal(hours.parsed.duration_min, 960);
  const none = extractConditions('按原文方法段整理；无定量条件。');
  assert.deepEqual(none.parsed, { temperature_c: null, ph: null, substrate_mm: null, duration_min: null });
  assert.equal(none.raw, '按原文方法段整理；无定量条件。');
});

test('comparePlanToRecord resolves all four statuses and summaries', () => {
  const record = { conditions: 'pH 7.0；30 °C；底物 1.5 mM；60 min。' };
  const allMatch = comparePlanToRecord({ temperature: '30', ph: '7', concentration: '1.5', duration: '60' }, record);
  assert.ok(allMatch.fields.every(f => f.status === '✔'));
  assert.equal(allMatch.summary, '仅有部分条件可对照，须明确实验组ID');
  const differ = comparePlanToRecord({ temperature: '35', ph: '7', concentration: '1.5', duration: '60' }, record);
  assert.equal(differ.fields[0].status, '△');
  assert.equal(differ.fields[0].planValue, 35);
  assert.equal(differ.fields[0].refValue, 30);
  assert.equal(differ.summary, '条件不同，只作参照');
  const unknown = comparePlanToRecord({ temperature: '30', ph: '', concentration: '1.5', duration: '60' }, record);
  assert.equal(unknown.fields[1].status, '—');
  assert.equal(unknown.summary, '仅有部分条件可对照，须明确实验组ID');
  const sparse = comparePlanToRecord({ temperature: '30', ph: '7', concentration: '1.5', duration: '60' }, { conditions: '终点与完整配方须回原文匹配。' });
  assert.ok(sparse.fields.every(f => f.status === '？'));
  assert.equal(sparse.summary, '条件完整性不足，只作方向参照');
});

test('compute evaluates all registered whitelist calculations from reported record values', () => {
  const expected = {
    'CALC-R2-01': 91.25, 'CALC-R2-02': 99.35,
    'CALC-R1-01': 33.6, 'CALC-R1-02': 1.6, 'CALC-R1-03': 0.22, 'CALC-R1-04': 0.08,
    'CALC-R3-01': 5.83/.37, 'CALC-R3-02': 35.6/464.38*1000,
    'CALC-R1-T02-FOLD':.45/.056,'CALC-R1-FED-YIELD':8.25/8.75*100,'CALC-R3-DONOR-UDP':(.288-.089)/.089*100,'CALC-R3-DONOR-UDP-FIG':(.2828-.089)/.089*100,
    ...Object.fromEntries([4,6,8,10,12].map((v,i)=>['CALC-R3-FEED-'+String(v).padStart(2,'0'),[5.83,8.24,10.01,10.60,10.66][i]/464.38/(v/302.24)*100])),
    'CALC-R3-PRODUCTIVITY-B':null,
  };
  for (const item of CALC_WHITELIST) {
    const result = compute(item.id, byId);
    assert.ok(Object.hasOwn(expected,item.id));
    if(expected[item.id]===null)assert.equal(result.result,null);else assert.ok(Math.abs(result.result - expected[item.id]) <= 0.00005, `${item.id}: ${result.result}`);
    assert.equal(result.unit, item.unit);
    assert.deepEqual(result.labels, ['原文报告值 · 非本次观测', '计算值 · 由文献报告值得出', '来源与条件需核对']);
    assert.ok(result.substituted.length > 0);
  }
  assert.ok(compute('CALC-R3-02', byId).inputs.some(x=>x.role?.includes('PubChem CID 5280804')));
  assert.throws(() => compute('CALC-X-99', byId), /未知计算项/);
});

test('GAP_OPTIONS stays the explicit required gap list', () => {
  assert.deepEqual(GAP_OPTIONS, ['缺标准曲线/校准链', '缺原始峰表或图谱积分', '缺重复测量值', '缺本方案实测数据','缺体积/最终体积','缺补料或投料分母','缺计时零点/生产时间窗','原文条件组冲突','其他']);
});

test('method card values supply reaction conditions without donor or quench contamination',()=>{
  const r1=comparePlanToRecord({temperature:'35',ph:'7.5',concentration:'1.25',duration:'30'},byId['DQ-R1-01']);
  assert.ok(r1.fields.slice(0,4).every(f=>f.status==='✔')&&r1.status==='incomplete');
  const r2=comparePlanToRecord({temperature:'55',ph:'6.5',concentration:'20',duration:'60'},byId['DQ-R2-01']);
  assert.deepEqual(r2.fields.slice(0,4).map(f=>f.refValue),[55,6.5,20,90]);
  const donor=comparePlanToRecord({concentration:'1.25',duration:'30'},byId['DQ-R1-02']);
  assert.equal(donor.fields.find(f=>f.key==='concentration').refValue,null);
  assert.equal(donor.fields.find(f=>f.key==='duration').refValue,null);
  assert.deepEqual(extractConditions('100 °C 加热 30 min 终止；UDP 0.25 mM').parsed,{temperature_c:null,ph:null,substrate_mm:null,duration_min:null});
});
