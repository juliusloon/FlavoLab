import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as components from '../portal/legacy/student/components.js';
const {settingsDialog} = components;

const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');
const content = JSON.parse(read('portal/legacy/student/content/demo-content.json'));
const data = content.data_query;
const html = read('portal/legacy/student/data.html');
const ROUTE_ORDER = ['R1', 'R2', 'R3'];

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
  assert.deepEqual(Object.fromEntries(ROUTE_ORDER.map(route => [route, data.records.filter(record => record.route === route).length])), { R1: 13, R2: 12, R3: 16 });
});

test('empty and count states are explicit and never convert absence to zero', () => {
  assert.equal(data.empty_state.title, '没有对应实验数据');
  assert.match(data.empty_state.body, /不表示结果为 0/);
  assert.match(data.boundary, /缺失不等于 0/);
});

test('data compatibility entry stays same-origin and leads to course literature', () => {
  assert.doesNotMatch(html, /<script[^>]+https?:/i);
  assert.match(html, /src="\/course-entry\.js"/);
  assert.match(html, /href="\/#\/experiments\?view=literature"/);
  assert.equal(typeof settingsDialog, 'function');
  assert.match(settingsDialog(), /href="\.\/data\.html"/);
  assert.match(settingsDialog(), /data-site-page="data"/);
});

test('preserved views link to the old query address and both addresses lead to course literature', () => {
  const workbench = read('portal/legacy/student/views/workbench.js');
  const caseHtml = read('portal/legacy/student/case.html');
  assert.match(workbench, /href="\.\/data\.html\?route=/);
  assert.match(caseHtml, /href="\/#\/experiments\?view=literature"/);
  const redirect = read('portal/legacy/student/course-entry.js');
  assert.match(redirect, /'case\.html': '#\/experiments\?view=literature'/);
  assert.match(redirect, /'data\.html': '#\/experiments\?view=literature'/);
  assert.equal(typeof settingsDialog, 'function');
  assert.match(settingsDialog(), /href="\.\/data\.html"/);
});
