// 旧练习模式的 HTML 片段，在该视图迁移完成前保留。
import { questProgress } from '@lab/quest-state.js'
import { taskView } from '@lab/views/inquiry.js'
import { planView } from '@lab/views/workbench.js'

// 对应 bench-workspace.js：引擎分发的课程片段（taskView 结果或笔记本版固定文案），
// 并施加同样的四处文案替换。
export function benchLessonHtml(run, content, activeTask) {
  const id = activeTask || questProgress(run, content).currentId || content.learning.steps.filter(t => t.stage === run.stage).at(-1).id
  const lesson = run.scoringVersion === 'notebook-100-v1'
    ? '<p>依确认计划完成器材动作；操作期无需重复理论问答。</p>'
    : taskView(run, content, id, run.learning.entries[id]?.eval ?? null)
  return lesson
    .replaceAll('点击“检查方案”', '在器材面板检查方案')
    .replaceAll('点击“混合体系”', '通过试剂瓶和移液器完成加样')
    .replaceAll('点击“启动演练”', '在反应设备面板启动并快进')
    .replaceAll('点击“按计划取样”', '取出样品并完成前处理')
}

// 对应 bench-workspace.js：方案面板主体（练习版按阶段包装 planView 结果；
// notebook-100-v1 版直接用摘要本身）。
export function benchPlanHtml(run, content) {
  const plan = planView(run, content)
  if (run.stage === 2) {
    return `<p class="bench-plan-tip">设备设置与实验方案分别记录。可带入当前已核对的投料和设备条件，再补充对照、取样与假设。</p><button type="button" class="button secondary" data-action="bench-plan-values">带入操作台条件</button>${plan}`
  }
  if (run.stage === 1) return '<p>完成配置后，进入第3部分填写实验方案。</p>'
  return '<p>方案已保存。返回第3部分可以修改，修改后需重新演练。</p><button class="button secondary" data-stage="2">返回设定实验方案</button>'
}

// 对应 bench-workspace.js 的底部动作按钮文案。
export function benchActionLabel(run) {
  if (run.stage === 1) return '完成配置，设定方案'
  if (run.stage === 2) return '填写方案，开始操作'
  return '完成操作，查看分析'
}
