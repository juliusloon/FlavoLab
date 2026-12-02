<script setup>
import {legacyRouteCode,legacyRouteText} from '../services/routeDisplay.js'

import { ref, onMounted, onBeforeUnmount } from 'vue'
import NotebookPlanSummary from '../components/bench/NotebookPlanSummary.vue'
import { STAGES } from '@lab/lab-state.js'
import { BENCH_ENGINE as E } from '@lab/bench/engine.js'
import { benchLessonHtml, benchPlanHtml, benchActionLabel } from '../components/bench/bench-html.js'

const emit = defineEmits(['bench-mount', 'bench-unmount', 'bench-mode'])
const benchHost = ref(null)
const showLegacyBench = ref(false)
onMounted(() => emit('bench-mount', benchHost.value))
onBeforeUnmount(() => emit('bench-unmount'))

const props = defineProps({
  onBenchContinue: { type: Function, default: null },
  onCompare: { type: Function, default: null },
  state: { type: Object, required: true },
  compareId: { type: String, default: '' },
  content: { type: Object, required: true },
  page: { type: Object, default: null },
  activeTask: { type: String, default: null },
  developerMode: { type: Boolean, default: false },
  selectedSample: { type: String, default: '' },
  literatureCatalog: { type: Object, default: null },
  introRetry: { type: Object, default: () => ({}) },
  replayIntro: { type: Boolean, default: false },
  view: { type: String, default: 'workbench' },
})

const run = props.state.current
const route = E.routes[run.route]
// The portal's R1/R2/R3 identify papers, while 5177 uses different route IDs.
const route5177 = { R1: 'r2', R2: 'r3', R3: 'r2-extension' }[run.route]
const labUrl = `./lab3d/design.html?route=${encodeURIComponent(route5177 || 'r2')}`
const notebookMode = run.scoringVersion === 'notebook-100-v1'
const learningHtml = notebookMode ? '' : benchLessonHtml(run, props.content, props.activeTask)
const planHtml = notebookMode ? '' : benchPlanHtml(run, props.content)
const actionLabel = benchActionLabel(run)
const showLearningTab = run.scoringVersion !== 'notebook-100-v1'

// The controller is attached and disposed with this component.
</script>

<template>
  <section class="integrated-bench">
    <iframe v-show="!showLegacyBench" class="bench3d-frame" :src="labUrl" title="三维实验室实验设计与操作"></iframe>
    <div v-show="showLegacyBench" id="bench-host" ref="benchHost" class="bench-shell">
    <section class="bench-column" aria-label="实验操作台">
      <header class="integrated-bench-heading"><div><h1>{{ STAGES[run.stage] }}</h1><p><strong class="bench-route-label">{{ legacyRouteCode(run.route) }} · {{ route.title }}</strong></p></div><div v-if="run.stage !== 1" class="bench-heading-actions"><button class="text-button" data-action="compare" @click.stop="onCompare && onCompare()">论文对照</button></div></header>
      <div class="scene-wrap">
        <svg id="lab-scene" viewBox="0 0 1120 710" role="group" aria-label="可交互实验台场景"></svg>
        <div id="bench-feedback" role="status" aria-live="polite" hidden></div>
        <div class="scene-watermark">器材为示意 · 液面不代表反应产量</div>
      </div>
      <div class="bench-status">
        <div><span class="status-key">当前容器</span><strong id="vessel-status"></strong></div>
        <div><span class="status-key">实验时间</span><strong id="clock-status">尚未启动</strong></div>
        <div><span class="status-key">样品</span><strong id="sample-status">尚未建立</strong></div>
      </div>
    </section>
    <aside class="inspector fg-panel" aria-label="实验操作与思考">
      <nav class="panel-tabs" aria-label="右侧面板">
        <button type="button" data-panel="equipment" aria-pressed="true">器材操作</button>
        <button v-if="showLearningTab" type="button" data-panel="learning" aria-pressed="false">任务思考</button>
        <button type="button" data-panel="plan" aria-pressed="false">实验方案</button>
      </nav>
      <div class="bench-inspector-body">
        <div class="next-action">
          <span id="next-number"></span>
          <div><strong id="next-title"></strong><p id="next-copy"></p></div>
          <button type="button" id="locate-next">定位器材 ↗</button>
        </div>
        <div v-if="notebookMode" class="bench-lesson" data-bench-panel="learning" hidden><p>依确认计划完成器材动作；操作期无需重复理论问答。</p></div><div v-else class="bench-lesson" data-bench-panel="learning" hidden v-html="learningHtml"></div>
        <div v-if="notebookMode" class="bench-plan" data-bench-panel="plan" hidden><NotebookPlanSummary :run="run" /></div><div v-else class="bench-plan" data-bench-panel="plan" hidden v-html="planHtml"></div>
        <div class="equipment-panel" data-bench-panel="equipment">
          <div id="transfer-progress" aria-label="本次加样进度" hidden></div>
          <div id="inspector-content"></div>
        </div>
      </div>
      <footer class="bench-stage-footer"><button type="button" class="button primary" data-action="bench-continue" @click.stop="onBenchContinue && onBenchContinue()">{{ actionLabel }} →</button></footer>
    </aside>
    <dialog id="bench-drawer" aria-labelledby="bench-drawer-title">
      <div class="dialog-heading">
        <h2 id="bench-drawer-title"></h2>
        <button type="button" class="close-button" data-command="close-drawer" aria-label="关闭方法说明">×</button>
      </div>
      <div id="bench-drawer-body"></div>
    </dialog>
    <div id="drag-ghost" aria-hidden="true" hidden>反应容器</div>
  </div></section>
</template>

<style scoped>
.integrated-bench { display: flex; flex-direction: column; gap: 8px; }
.bench3d-switcher { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 16px; font-size: 14px; }
.bench3d-switcher span { flex: 1 1 280px; }
.bench3d-switcher a { color: #176b5b; }
.bench3d-frame { display: block; flex: 1 1 auto; width: 100%; min-height: 480px; border: 1px solid #d9e6df; border-radius: 12px; background: white; }
@media (max-width: 900px) { .bench3d-frame { height: 75vh; } }
</style>
