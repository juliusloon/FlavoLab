<script setup>
// Port of the legacy `<aside class="task-rail">…</aside>` inside
// `taskView(run, c, id, evalInfo)` from views/inquiry.js. The learning-form
// submission, accept-score / ask-* actions and pager stay delegated to the
// engine, so data-action / id / name attributes are preserved verbatim.
import {TASK_REFERENCES,REFERENCE_LABEL} from '../../services/referenceAnswers.js'
import { taskScoreView } from '@lab/views/scoring.js'
import { innerOf } from './legacyHtml.js'
import EvalPanel from './EvalPanel.vue'

const props = defineProps({
  run: { type: Object, required: true },
  content: { type: Object, required: true },
  task: { type: Object, required: true },
  entry: { type: Object, required: true },
  id: { type: String, required: true },
  passed: { type: Boolean, required: true },
  next: { type: String, default: null },
  override: { type: Boolean, required: true },
  evalInfo: { type: Object, default: null },
  evaluating: { type: Boolean, required: true },
  d01: { type: Boolean, required: true },
  onLearningSubmit: { type: Function, required: true },
  onLearningInput: { type: Function, required: true },
  onAskTaskTutor: { type: Function, default: null },
  onCompare: { type: Function, default: null },
  onAcceptScore: { type: Function, default: null },
  onStageWorkspace: { type: Function, default: null },
})

const scoreHtml = taskScoreView(props.run, props.id)
const scoreInner = scoreHtml ? innerOf(scoreHtml) : ''

const reasonLabel = props.id === '01' ? '实验目标与结果记录'
  : props.id === '04' ? '为什么选择这条路线？请结合原料、催化体系及文献证据说明，并指出待核对的问题。'
  : props.task.note_prompt ? props.task.note_prompt.replace('（至少8字）', '') : (['04', '09'].includes(props.id) ? '留下你的独立判断' : '说说你的依据')
const reasonPlaceholder = props.id === '01' ? '本次实验要……；需要记录……来判断是否完成。'
  : props.id === '04' ? '请输入回答'
  : props.task.hint || '用自己的话说明依据，以及还需要核对的证据。'
const feedbackTitle = props.override ? '通行词已放行'
  : props.passed ? (props.entry.scoreAccepted ? '已保留本次作答' : (props.task.choices || []).length ? '自查通过' : '思考已记录')
  : '再检查一下依据'
const independentNote = props.entry.referenceAssisted ? '本次使用参考作答，不计为独立判断。' : props.entry.aiUsedBefore
  ? (props.run.learning.independent[props.id] ? '本次提交在AI请求之后；先前独立判断另行保留。' : '本次提交在AI请求之后，未记录AI前的独立判断。')
  : '已保留首次AI请求之前的独立判断。'
const nextLabel = props.next ? '下一项任务' : props.run.stage === 0 ? '完成探究，确认路线' : '完成探究，返回操作'
const showRailPrompt = !['01', '04'].includes(props.id)
const showSmall = !(props.id === '01' || props.task.note_prompt)
const showExample = props.entry.status === 'recorded' && props.task.example
const showFeedback = props.entry.status === 'recorded'
const showRetryAction = props.entry.status === 'recorded' && !props.passed
const showIndependent = !props.override && ['04', '09'].includes(props.id)
const showRailFoot = props.id !== '04'
const showFootCompare = !(props.d01 || [1, 5].includes(props.run.stage))
const showInlineNote = props.evalInfo?.state === 'passed' && !props.passed
</script>

<template>
  <aside class="task-rail">
    <section v-if="id === '01'" class="rail-guide task-guidance" aria-labelledby="task-guide-title"><h2 id="task-guide-title">写下你的实验目标</h2><p id="task-01-note-guide">{{ task.note_prompt.replace('（至少8字）', '') }}</p><p>{{ task.hint }}</p></section>
    <p v-if="showRailPrompt" class="rail-prompt">{{ task.goal_requirement || task.matrix_title || task.title }}</p>
    <form class="learning-form" :data-reference-example="!entry.note && !entry.referenceTouched ? id : null" :data-learning-id="id" :aria-busy="String(evaluating)" @submit.stop.prevent="onLearningSubmit($event.target)" @input.stop="onLearningInput($event.target)">
      <fieldset v-if="(task.choices || []).length" class="answer-options">
        <legend class="sr-only">{{ task.goal_requirement || task.title }}</legend>
        <label v-for="(choice, i) in task.choices" :key="choice.id" :class="`answer-option ${entry.choice === choice.id ? 'selected' : ''}`"><input type="radio" name="choice" :value="choice.id" :checked="entry.choice === choice.id" required><span class="answer-letter">{{ String.fromCharCode(65 + i) }}</span><span>{{ choice.text }}</span></label>
      </fieldset>
      <p v-if="!entry.note && !entry.referenceTouched">{{REFERENCE_LABEL}}</p><label class="field answer-reason"><span v-if="id === '01'" class="sr-only">{{ reasonLabel }}<small v-if="showSmall">可简洁作答</small></span><span v-else>{{ reasonLabel }}<small v-if="showSmall">可简洁作答</small></span><textarea :aria-describedby="id === '01' ? 'task-01-note-guide' : null" name="note" :rows="id === '04' ? 6 : 3" maxlength="2000" minlength="1" required :placeholder="reasonPlaceholder">{{ entry.note || (!entry.referenceTouched ? TASK_REFERENCES[id] : '') || '' }}</textarea></label>
      <div v-if="scoreHtml" class="task-score" :data-task-score="id" aria-live="polite" v-html="scoreInner"></div>
      <EvalPanel :eval-info="evalInfo" :task="task" :on-ask-tutor-eval="id => onAskTaskTutor && onAskTaskTutor(id)" />
      <p v-if="showInlineNote" class="inline-note">AI 已整理文字参考要点；选择题仍按本地自查结果判定，请核对选项。</p>
      <div v-if="showFeedback" :class="`learning-feedback ${passed ? 'success' : 'retry'}`" role="status"><span>{{ passed ? '✓' : '↻' }}</span><div><strong>{{ feedbackTitle }}</strong><p>{{ entry.feedback }}</p><small v-if="showIndependent">{{ independentNote }}</small></div></div>
      <details v-if="showExample" class="task-example"><summary>参考示例（非标准答案）</summary><p>{{ task.example }}</p></details>
      <div class="task-actions"><button :class="`button ${passed ? 'secondary' : 'primary'}`" type="submit">{{ passed ? '重新核对' : '提交并自查' }} <svg :class="'icon '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button><button v-if="showRetryAction" type="button" class="button secondary" data-action="accept-score" :data-task-id="id" @click.stop="onAcceptScore && onAcceptScore(id)">保留本次作答并继续</button><button v-if="passed" type="button" class="button primary" :data-task="next ? next : null" :data-action="next ? null : 'stage-workspace'" @click.stop="next ? null : (onStageWorkspace && onStageWorkspace())">{{ nextLabel }} <svg :class="'icon '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button></div>
    </form>
    <div v-if="showRailFoot" class="rail-foot"><button class="text-button" data-action="ask-task-tutor" :data-task-id="id" @click.stop="onAskTaskTutor && onAskTaskTutor(id)">问导师</button><button v-if="showFootCompare" class="text-button" data-action="compare" @click.stop="onCompare && onCompare()">对照三篇论文</button></div>
  </aside>
</template>
