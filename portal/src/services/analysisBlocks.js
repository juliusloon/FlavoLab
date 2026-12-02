import { escapeHTML as e } from '@lab/ui.js'

export function analysisBlocks(a) {
  if (!a || !a.sections) return '';
  const s = a.sections, sec = (title, items, note) => items && items.length ? `<div class="analysis-sec"><strong>${e(title)}</strong>${note ? ` <small>${e(note)}</small>` : ''}<ul>${items.map(x => `<li>${e(x)}</li>`).join('')}</ul></div>` : '';
  const facts = (s.literature_facts || []).map(f => `${f.parameter} · 文献参照 ${f.reference && f.reference.text ? f.reference.text : '待补'} · ${f.source_id ? `[${f.source_id} · ${f.source_locator}]` : '[无来源]'}`);
  const reported = (s.student_report?.reported_statuses || []).map(h => `${h.rule_id}: ${h.status}`);
  const selfReport = s.student_report && s.student_report.text ? [`学生自述：${s.student_report.text}`, ...(reported.length ? [`已核对 ${reported.length} 项参照条件`] : [])] : ['（未提供学生现象自述）'];
  const steps = (a.next_steps || []).map((t, i) => `${i + 1}. ${t}`);
  return `<div class="analysis-blocks">${sec('文献事实', facts)}${sec('学生自述', selfReport)}${sec('机制假设', s.mechanism_hypotheses, '待检验，非已验证因果')}${sec('尚不可判断', s.undetermined)}${sec('下一步建议（对照设计）', steps)}<p class="fine-print">AI 整理结果 · 请回到文献与操作记录核对</p></div>`;
}
