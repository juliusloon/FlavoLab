<script setup>
import { computed } from 'vue'
import { introProgress } from '@lab/lab-state.js'
import MoleculeStage from '../components/intro/MoleculeStage.vue'
import SynthesisFigures from '../components/intro/SynthesisFigures.vue'
import ExperimentPlan from '../components/intro/ExperimentPlan.vue'
import IntroRail from '../components/intro/IntroRail.vue'

const props = defineProps({
  state: { type: Object, required: true },
  content: { type: Object, required: true },
  page: { type: Object, default: null },
  introRetry: { type: Object, default: () => ({}) },
  replayIntro: { type: Boolean, default: false },
  compareId: { type: String, default: '' },
  activeTask: { type: null, default: null },
  developerMode: { type: Boolean, default: false },
  selectedSample: { type: String, default: '' },
  literatureCatalog: { type: Object, default: null },
  view: { type: String, default: '' },
  onIntroEnter: { type: Function, default: null },
  onIntroNext: { type: Function, default: null },
  onIntroAdvance: { type: Function, default: null },
  onBeginQuest: { type: Function, default: null },
  onRecordCase: { type: Function, default: null },
  onNotebookTab: { type: Function, default: null },
})

const run = computed(() => props.state.current)
const progress = computed(() => introProgress(run.value))
// The payload carries page/replayIntro but not the engine-internal introShowAct;
// reconstruct the legacy 4th argument: introShowAct ?? (page.kind === 'intro' ? page.act : null).
const showAct = computed(() => (props.page?.kind === 'intro' ? (props.page.act ?? (props.replayIntro ? 1 : null)) : null))
const act = computed(() => Math.min(Math.max(Number(showAct.value) || progress.value.step, 1), progress.value.step, 3))
const block = computed(() => {
  if (act.value === 1) return props.content.intro.case
  if (act.value !== 2) return null
  const difficulty = props.content.intro.chemical_limit
  return {
    ...difficulty,
    summary: '加糖时要控制葡萄糖接在哪里、以什么构型连接。去糖时则要去掉末端鼠李糖，同时保留目标葡萄糖基。面对这些选择性问题，我们开发了 FlavoRetro，从异槲皮苷的目标结构反推前体和反应步骤，寻找值得进一步研究的制备路线。',
  }
})

// render() ran the engine's alignTutorLauncher() while this SFC was not mounted
// yet, so --notebook-right was computed against an empty #main-content; the
</script>

<template>
  <section class="exploration-scene stepped">
    <div class="task-view intro-view">
      <template v-if="act === 3">
        <ExperimentPlan :content="content" />
      </template>
      <section v-else class="intro-act" :data-act="act">
        <h2>{{ block.title }}</h2>
        <div class="act-prose">
          <p v-for="(point, index) in block.points" :key="index">{{ point.text }}</p>
        </div>
        <MoleculeStage v-if="act === 1" />
        <SynthesisFigures v-else :block="block" :content="content" />
      </section>
      <IntroRail :on-intro-enter="onIntroEnter" :on-intro-next="onIntroNext" :on-intro-advance="onIntroAdvance" :on-begin-quest="onBeginQuest" :run="run" :content="content" :act="act" :block="block" :progress="progress" :retry="introRetry" />
    </div>
  </section>
</template>
