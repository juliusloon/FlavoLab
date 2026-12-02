import type { DeepReadonly, LabSnapshot, WorkbenchContext } from '../lab/types.ts'
import { getSopDefinition } from '../lab/sopDefinitions.ts'
import { getSopDmsoChoice, getSopProgress, hasGuidedSop, suggestedSopVolume } from '../lab/sop.ts'
const escape = (s: unknown) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c)
export function renderSopControls(s: DeepReadonly<LabSnapshot>, context: WorkbenchContext): string {
  if (!hasGuidedSop(s, context.runId)) return ''
  const run = s.runs.find(r => r.id === context.runId)!, group = s.groups.find(g => g.id === context.groupId)!
  const p = getSopProgress(s, context), d = getSopDefinition(run.routeMode)
  const editing = ['assembling', 'configuring'].includes(run.phase)
  let html = '<section class="sop-control-card"><h2>本组步骤指引</h2><p><strong>' + (p.current ? '第' + p.stepNumber + '步：' + escape(p.current.title) : '本组配制与条件已核对') + '</strong></p>' +
    '<p>' + escape(p.current?.instruction ?? '请核对另一实验组，再进行启动审核。') + '</p>' +
    '<p class="muted">' + (run.dataKind === 'teaching_fixture' ? '模拟试剂用于步骤与用量练习；母液浓度和器材上限为课堂示例，未证明可实际配制。' : '本组按已确认的真实母液参数配制；缺少参数时请教师补充资料。') + '</p>'
  if (editing && run.routeMode === 'R2_hydrolysis' && ['buffer', 'substrates'].includes(p.current?.id ?? '')) {
    const choice = getSopDmsoChoice(s, context)
    html += '<details ' + (choice === null ? 'open' : '') + '><summary>确认R2的DMSO配比</summary><p>原文方法、表注与图注采用5%，结果段记载0.5%。请记录教师选定的配比及依据。</p><form id="wb-sop-dmso">' +
      '<label class="check"><input type="radio" name="percent" value="5" required ' + (choice === 5 ? 'checked' : '') + '>5%（方法与图注）</label>' +
      '<label class="check"><input type="radio" name="percent" value="0.5" required ' + (choice === 0.5 ? 'checked' : '') + '>0.5%（结果段）</label>' +
      '<label>选用依据<input name="basis" required maxlength="1000" placeholder="填写教师确认的配方及来源"></label><button type="submit">保存配比选择</button></form></details>'
  }
  if (editing && p.current?.id === 'cells' && group.kind === 'complete') html +=
    '<form id="wb-sop-inoculation"><label>接种菌株<input name="strainId" value="BS400G" required></label><label>接种记录与来源<input name="reference" required maxlength="1000" placeholder="模拟练习请注明；真实实验填写菌株批次与接种依据"></label><p class="muted">仅记录接种身份；细胞浓度、接种体积未提供时保持未知，不凭本记录生成物料或产量。</p><button type="submit">记录接种</button></form>'
  if (editing && p.current?.id === 'conditions') html +=
    '<form id="wb-sop-conditions"><div class="grid"><label>设备设定温度（°C）<input name="temperatureC" type="number" step="any" value="' + d.temperatureC + '" required></label>' +
    '<label>设定pH<input name="ph" type="number" step="any" min="0" max="14" ' + (d.ph === null ? 'disabled placeholder="文献未明确，待确认"' : 'value="' + d.ph + '" required') + '></label></div>' +
    '<label class="check"><input name="equipmentPlaced" type="checkbox" required>已将当前组容器放入对应设备</label>' +
    '<label>条件说明<input name="note" maxlength="1000" ' + (d.ph === null ? 'required placeholder="填写摇瓶pH、转速等尚待确认事项"' : 'placeholder="记录设备及条件确认依据"') + '></label>' +
    '<p class="muted">请先补足体积并点击“记录混匀”。这里记录设定条件，不代表传感器实测温度曲线。</p><button type="submit">确认本组设备与条件</button></form>'
  if (editing && p.current) html += '<button type="button" id="wb-sop-next">选择当前步骤所需试剂 / 定位填写位置</button>'
  return html + '</section>'
}
export function renderSopVolumeHint(s: DeepReadonly<LabSnapshot>, context: WorkbenchContext, lotId: string): string {
  if (!hasGuidedSop(s, context.runId)) return ''
  const volume = suggestedSopVolume(s, context, lotId)
  if (volume === null || !Number.isFinite(volume) || volume <= 0) return '<p class="muted">请按当前步骤选择试剂；参数不完整时不能计算建议体积。</p>'
  return '<p class="muted">按当前参数，本步骤尚需加入 <strong>' + new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 6 }).format(volume) + ' μL</strong>。体积来自计划终浓度与母液参数计算；模拟参数不作为实物配制依据。</p><button type="button" id="wb-use-sop-volume">填入计算体积</button>'
}
