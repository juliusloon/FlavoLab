// Legacy practice-mode fragments retained while that view is migrated.
import { questProgress } from '@lab/quest-state.js'
import { taskView } from '@lab/views/inquiry.js'
import { planView } from '@lab/views/workbench.js'

// bench-workspace.js: the engine-dispatched lesson fragment (taskView result or
// the fixed notebook copy), with the same four copy replacements applied.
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

// bench-workspace.js: the planning panel body (planView result wrapped per
// stage for the practice version; the summary itself for notebook-100-v1).
export function benchPlanHtml(run, content) {
  const plan = planView(run, content)
  return run.stage === 2
    ? `<p class="bench-plan-tip">设备设置与实验方案分别记录。可带入当前已核对的投料和设备条件，再补充对照、取样与假设。</p><button type="button" class="button secondary" data-action="bench-plan-values">带入操作台条件</button>${plan}`
    : run.stage === 1
      ? '<p>完成配置后，进入第3部分填写实验方案。</p>'
      : '<p>方案已保存。返回第3部分可以修改，修改后需重新演练。</p><button class="button secondary" data-stage="2">返回设定实验方案</button>'
}

// bench-workspace.js footer action label.
export function benchActionLabel(run) {
  return run.stage === 1 ? '完成配置，设定方案' : run.stage === 2 ? '填写方案，开始操作' : '完成操作，查看分析'
}
