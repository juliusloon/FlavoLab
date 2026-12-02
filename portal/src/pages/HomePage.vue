<script setup>
import { ref } from 'vue'
import { records as courseRecords,currentStandard } from '../services/courseJourney.js'
import { STAGES, introProgress } from '@lab/lab-state.js'
import { icon, STAGE_ICONS } from '@lab/ui.js'
import { stageAccessible, currentPage } from '@lab/navigation.js'
import { identityDetail, synthesisFigures } from '@lab/views/inquiry.js'
import HomeHeader from '../components/home/HomeHeader.vue'
import SearchPaths from '../components/home/SearchPaths.vue'
import CompareStudio from '../components/home/CompareStudio.vue'
import HomeHero from '../components/home/HomeHero.vue'
import HomeChallenge from '../components/home/HomeChallenge.vue'
import HomeBottom from '../components/home/HomeBottom.vue'
import HomeStages from '../components/home/HomeStages.vue'

// Registered under portal/src/pages/ and rendered through pageHost (eager,
// first-screen). Post-render hooks such as `[data-home-save-status]` and
// attachMolecule() run after the page is mounted (TASK-124 ready gate).
// Resume note: the legacy `resume` comes from resumePage(lastPage, run, content);
// the engine payload has no lastPage, so currentPage(run, content) is used —
// equivalent for fresh/regular flows (lastPage only matters when restoring a saved page).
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

const comparePaths = ref([])
function onCompare(paths) { comparePaths.value = paths }

const run = props.state.current
const content = props.content
const notebook = run.scoringVersion === 'notebook-100-v1'
const names = notebook ? ['路线选择', '体系配制', '设备设置', '操作取样', '数据分析', '实验报告'] : STAGES
const intro = introProgress(run)
const routeSessions = ['R1', 'R2', 'R3'].map(id => (id === run.route ? run : run.journeyRuns?.[id])).filter(Boolean)
const completedRoutes = routeSessions.filter(session => session.operation === 'sampled' && session.analysisReviewed === true && session.notebook?.analysis?.entries?.length > 0).length
const legacyStatus = run.notebook?.finalSubmission ? '综合实验报告已保存' : run.journeyVersion === 1 ? `三篇文献实验已完成 ${completedRoutes} / 3 篇` : run.completed ? '当前实验已完成' : '可从当前阶段继续实验'
const savedRuns = courseRecords()
const completedStandards = new Set(savedRuns.filter(r => currentStandard(r)).map(r => r.plan.routeId)).size
const status = completedStandards ? `已完成 ${completedStandards} 条路线的标准实验` : ''
const latestCourseRun = savedRuns[0]
const resume = latestCourseRun ? '/experiments?view=' + (latestCourseRun.result ? 'results' : 'bench') + '&run=' + encodeURIComponent(latestCourseRun.plan.runId) : ''
const beginCourse = () => { location.hash='/intro/1' }
const casePoints = content.intro.case.points
const difficulty = content.intro.chemical_limit.points
const identities = content.learning.identities
const identityDetails = identities.map((_, i) => identityDetail(content, i))
const identityHtml = identityDetail(content, 0)
const challengeDetailsInner = `<summary>查看三项合成难点与文献图</summary>${synthesisFigures(content.intro.chemical_limit, content)}`
const stages = names.map((name, i) => {
  const available = stageAccessible(run, content, i, props.developerMode)
  const path = i === 0 ? (!intro.complete ? `/intro/${Math.min(intro.step, 3)}` : notebook ? '/notebook' : '/stage/1') : `/stage/${i + 1}`
  return {
    name,
    available,
    path,
    inner: `${icon(STAGE_ICONS[i])}<span>${String(i + 1).padStart(2, '0')}</span>`,
  }
})
</script>

<template>
  <div class="home-page">
    <HomeHero :case-points="casePoints" :status="status" :resume="resume" :identities="identities" :identity-details="identityDetails" :on-new-experiment="beginCourse" :on-identity-select="onIdentitySelect" :on-reset-molecule="onResetMolecule" />
  </div>
</template>
