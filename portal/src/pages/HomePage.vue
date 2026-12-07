<script setup>
import { records as courseRecords, currentStandard } from '../services/courseJourney.js'
import { identityDetail } from '@lab/views/inquiry.js'
import HomeHero from '../components/home/HomeHero.vue'

// 注册于 portal/src/pages/，经 pageHost 以 eager 首屏方式渲染；[data-home-save-status]、
// attachMolecule() 等后渲染钩子在页面挂载就绪后执行。HomeHero 的继续链接指向最近保存的课程进度。
const props = defineProps({
  state: { type: Object, required: true },
  compareId: { type: String, default: '' },
  content: { type: Object, required: true },
  page: { type: Object, required: true },
  activeTask: { type: null, default: null },
  developerMode: { type: Boolean, default: false },
  selectedSample: { type: null, default: null },
  literatureCatalog: { type: null, default: null },
  introRetry: { type: Object, default: () => ({}) },
  replayIntro: { type: Boolean, default: false },
  view: { type: String, default: '' },
  onNewExperiment: { type: Function, default: null },
  onHomeSettings: { type: Function, default: null },
  onResetMolecule: { type: Function, default: null },
  onIdentitySelect: { type: Function, default: null },
  onNotebookTab: { type: Function, default: null },
})

const content = props.content
const savedRuns = courseRecords()
const completedStandards = new Set(savedRuns.filter(r => currentStandard(r)).map(r => r.plan.routeId)).size
const status = completedStandards ? `已完成 ${completedStandards} 条路线的标准实验` : ''
const latestCourseRun = savedRuns[0]
const resume = latestCourseRun ? '/experiments?view=' + (latestCourseRun.result ? 'results' : 'bench') + '&run=' + encodeURIComponent(latestCourseRun.plan.runId) : ''
const beginCourse = () => { location.hash = '/intro/1' }
const casePoints = content.intro.case.points
const identities = content.learning.identities
const identityDetails = identities.map((_, i) => identityDetail(content, i))
</script>

<template>
  <div class="home-page">
    <HomeHero :case-points="casePoints" :status="status" :resume="resume" :identities="identities" :identity-details="identityDetails" :on-new-experiment="beginCourse" :on-identity-select="onIdentitySelect" :on-reset-molecule="onResetMolecule" />
  </div>
</template>
