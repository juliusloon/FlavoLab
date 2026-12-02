<script setup>
import { ref, nextTick, onMounted } from 'vue'
import { taskPassed, nextTaskId } from '@lab/quest-state.js'
import { isAdminPass } from '@lab/learning-state.js'
import TaskVisual from '../components/task/TaskVisual.vue'
import PaperDigests from '../components/task/PaperDigests.vue'
import TaskRail from '../components/task/TaskRail.vue'

const emit = defineEmits(['paper-open'])
const props = defineProps({
  state: { type: Object, required: true },
  content: { type: Object, required: true },
  activeTask: { type: String, default: '' },
  compareId: { type: String, default: '' },
  page: { type: Object, default: null },
  developerMode: { type: Boolean, default: false },
  selectedSample: { type: String, default: '' },
  literatureCatalog: { type: Object, default: null },
  introRetry: { type: Object, default: null },
  replayIntro: { type: Boolean, default: false },
  view: { type: String, default: '' },
  onLearningSubmit: { type: Function, default: null },
  onLearningInput: { type: Function, default: null },
  onIdentitySelect: { type: Function, default: null },
  onChooseRoute: { type: Function, default: null },
  onAskTaskTutor: { type: Function, default: null },
  onCompare: { type: Function, default: null },
  onAcceptScore: { type: Function, default: null },
  onStageWorkspace: { type: Function, default: null },
})

// pageHost passes the whole engine payload; undeclared keys would otherwise be
// inherited onto the single <section> root and break byte parity.
defineOptions({ inheritAttrs: false })

const run = props.state.current
const content = props.content
const id = props.activeTask
const task = content.learning.steps.find(t => t.id === id)
const entry = run.learning.entries[id] || {}
const evalInfo = run.learning.entries[id]?.eval ?? null
const passed = taskPassed(run, task)
const next = nextTaskId(run, content, id)
const d01 = ['01', '02', '03', '04'].includes(id)
const override = entry.status === 'recorded' && isAdminPass(entry.note)
const evaluating = evalInfo?.state === 'evaluating'

const papers = content.learning.paper_digests?.papers ?? {}
const digestIds = task && !d01 ? task.source_ids.filter(sid => papers[sid]) : []

const pages = !task ? [] : id === '01'
  ? [{ title: '本步要完成什么', type: 'brief' }]
  : id === '04'
    ? [{ title: '', type: 'visual' }]
    : id === '02' || id === '03'
      ? [{ title: '探究内容', type: 'contextVisual' }]
      : [{ title: '探究内容', type: 'context' }, { title: '视觉证据', type: 'visual' }, ...(digestIds.length ? [{ title: '论文与解读', type: 'papers' }] : [])]
const showPager = pages.length > 1
const showGuidance = !d01 && (task?.guidance?.length || 0) > 0
const narrative = ref(null)
const selectedPage = ref(0)
const storageKey = 'flavoglycolab.narr-page'
const pageKey = id === '01' ? '01-combined' : id
function readPages() { try { return JSON.parse(sessionStorage.getItem(storageKey) || '{}') || {} } catch { return {} } }
async function showPage(value) {
  selectedPage.value = Math.min(Math.max(value, 0), pages.length - 1)
  const saved = readPages(); saved[pageKey] = selectedPage.value
  try { sessionStorage.setItem(storageKey, JSON.stringify(saved)) } catch {}
  await nextTick()
  const element = narrative.value?.querySelector(`[data-narr-page="${selectedPage.value}"]`)
  if (element?.querySelector('#molecule-viewer')) window.dispatchEvent(new Event('resize'))
  element?.querySelector('.narr-page-title')?.focus({ preventScroll: true })
}
onMounted(() => { if (showPager) showPage(Number(readPages()[pageKey]) || 0) })
</script>

<template>
  <section v-if="task" class="task-workspace" :data-learning-card="id">
    <div class="task-view">
      <div ref="narrative" class="task-narrative">
        <div class="task-title"><h1>{{ task.title }}</h1></div>
        <section v-for="(p, i) in pages" :key="i" class="narr-page" :data-narr-page="i" :hidden="i !== selectedPage">
          <h2 v-if="p.title" class="narr-page-title" tabindex="-1">{{ p.title }}</h2>
          <div v-if="p.type === 'context' || p.type === 'contextVisual' || p.type === 'brief'" class="narr-prose">
            <p>{{ task.prompt }}</p>
            <ol v-if="p.type === 'context' && showGuidance" class="narr-guidance"><li v-for="(g, j) in task.guidance" :key="j">{{ g }}</li></ol>
          </div>
          <div v-if="p.type === 'brief'" class="mission-brief"><h3>实验目标</h3><p>以异槲皮苷为目标，完成生物催化制备方案设计与流程演练。</p><h3>完成任务的依据</h3><p>记录制备过程，并通过产物鉴定等结果判断目标是否达成；尚无测量的结果保留为未知。</p><h3>本步交付</h3><p>用自己的话写出实验目标，以及需要保留的结果记录。</p></div>
          <TaskVisual v-if="p.type === 'visual' || p.type === 'contextVisual'" :run="run" :content="content" :task="task" :entry="entry" :on-identity-select="onIdentitySelect" :on-choose-route="onChooseRoute" :on-ask-task-tutor="onAskTaskTutor" :on-compare="onCompare" :on-accept-score="onAcceptScore" :on-stage-workspace="onStageWorkspace" />
          <PaperDigests v-if="p.type === 'papers'" :content="content" :ids="digestIds" @open-change="emit('paper-open', $event)" />
        </section>
        <nav v-if="showPager" class="narr-pager" aria-label="任务内容分页"><button type="button" class="pager-prev" data-narr="prev" :disabled="selectedPage === 0" @click="showPage(selectedPage - 1)">‹ 上一页</button><span class="pager-dots"><button v-for="(p, i) in pages" :key="i" type="button" class="pager-dot" :data-narr="i" :aria-current="i === selectedPage ? 'true' : null" @click="showPage(i)" :aria-label="`第 ${i + 1} 页：${p.title}`">{{ i + 1 }}</button></span><button type="button" class="pager-next" data-narr="next" :disabled="selectedPage === pages.length - 1" @click="showPage(selectedPage + 1)">下一页 ›</button></nav>
      </div>
      <TaskRail :run="run" :content="content" :task="task" :entry="entry" :id="id" :passed="passed" :next="next" :override="override" :eval-info="evalInfo" :evaluating="evaluating" :d01="d01" :on-learning-submit="onLearningSubmit" :on-learning-input="onLearningInput" />
    </div>
  </section>
</template>
