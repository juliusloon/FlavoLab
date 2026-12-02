import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as components from '../portal/legacy/student/components.js';
const {settingsDialog} = components;
import { queryRecords, countByRoute, summarize, validRoute, ROUTE_ORDER } from '../portal/legacy/student/data-query.js';

const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');
const content = JSON.parse(read('portal/legacy/student/content/demo-content.json'));
const data = content.data_query;
const html = read('portal/legacy/student/data.html');
const script = read('portal/legacy/student/data-page.js');
const logic = read('portal/legacy/student/data-query.js');
const css = read('portal/legacy/student/data-page.css');

test('data query content is a bounded, sourced literature-report register', () => {
  assert.equal(data.review_status, 'pending_teacher_review');
  assert.equal(data.as_of, '2026-10-27');
  assert.equal(data.records.length, 41);
  assert.deepEqual(data.categories, ['方法条件', '产物浓度', '转化率/收率', '供体/机制', '指标辨析', '身份/谱图', '投料/梯度']);
  assert.deepEqual(Object.keys(data.route_labels), ROUTE_ORDER);
  const ids = new Set();
  const sourceIds = new Set([...content.sources.map(source => source.source_id),'Niu2024-SI1']);
  for (const record of data.records) {
    assert.match(record.id, /^DQ-R[123]-[A-Z0-9-]+$/);
    assert.ok(!ids.has(record.id), `duplicate ${record.id}`);
    ids.add(record.id);
    assert.ok(ROUTE_ORDER.includes(record.route), record.id);
    assert.ok(sourceIds.has(record.source_id), record.id);
    assert.ok(data.categories.includes(record.category), record.id);
    for (const field of ['title', 'value', 'metric', 'conditions', 'location', 'boundary']) {
      assert.ok(typeof record[field] === 'string' && record[field].trim().length > 0, `${record.id}.${field}`);
    }
    assert.ok(Array.isArray(record.tags) && record.tags.length > 0, record.id);
  }
  assert.deepEqual(countByRoute(data.records), { R1: 13, R2: 12, R3: 16 });
});

test('search matches route, source, category and multi-term Chinese keywords', () => {
  for(const route of ROUTE_ORDER){const found=queryRecords(data.records,{route});assert.equal(found.length,countByRoute(data.records)[route]);assert.ok(found.every(r=>r.route===route));}
  const found=queryRecords(data.records,{q:'BS306G'});assert.ok(found.length>=1);assert.ok(found.some(r=>r.id==='DQ-R3-03'));
  const multiple=queryRecords(data.records,{q:'R3 菌株'});assert.ok(multiple.length>=1);assert.ok(multiple.every(r=>r.route==='R3'));
  assert.equal(queryRecords(data.records,{q:'不存在的记录 BS999'}).length,0);
  assert.ok(queryRecords(data.records,{q:'Ｒ３ ４８ ｈ'}).length>=1);
});

test('empty and count states are explicit and never convert absence to zero', () => {
  assert.equal(data.empty_state.title, '没有对应实验数据');
  assert.match(data.empty_state.body, /不表示结果为 0/);
  assert.match(data.boundary, /缺失不等于 0/);
  assert.equal(summarize([], 21), '显示 0 / 21 条已登记记录');
  assert.equal(summarize(data.records, 41), '显示全部 41 条已登记记录');
  assert.equal(validRoute('R9'), '');
  assert.equal(validRoute('R2'), 'R2');
  assert.match(script, /empty-results/);
  assert.match(script, /data\.empty_state\.title/);
  assert.match(script, /原文报告 · 非本次观测/);
  assert.doesNotMatch(script, /待教师审定/);
});

test('data page is same-origin, read-only and does not touch learning state or AI', () => {
  for (const text of [html, script, css, logic]) {
    assert.doesNotMatch(text, /<script[^>]+https?:|@import\s+url\(\s*['"]?https?:|fetch\(\s*['"]https?:/i);
  }
  assert.doesNotMatch(script, /localStorage|sessionStorage|api\/tutor|api\/health/);
  assert.match(script, /fetch\('\.\/content\/demo-content\.json'\)/);
  assert.match(html, /src="\/course-entry\.js"/);
  assert.match(html, /href="\/#\/experiments\?view=literature"/);
  assert.equal(typeof settingsDialog, 'function');
  assert.match(settingsDialog(), /href="\.\/data\.html"/);
  assert.match(settingsDialog(), /data-site-page="data"/);
});

test('preserved views link to the old query address and both addresses lead to course literature', () => {
  const caseScript = read('portal/legacy/student/case-page.js');
  const workbench = read('portal/legacy/student/views/workbench.js');
  const caseHtml = read('portal/legacy/student/case.html');
  assert.match(caseScript, /href="\.\/data\.html"/);
  assert.match(workbench, /href="\.\/data\.html\?route=/);
  assert.match(caseHtml, /href="\/#\/experiments\?view=literature"/);
  const redirect = read('portal/legacy/student/course-entry.js');
  assert.match(redirect, /'case\.html': '#\/experiments\?view=literature'/);
  assert.match(redirect, /'data\.html': '#\/experiments\?view=literature'/);
  assert.equal(typeof settingsDialog, 'function');
  assert.match(settingsDialog(), /href="\.\/data\.html"/);
});
