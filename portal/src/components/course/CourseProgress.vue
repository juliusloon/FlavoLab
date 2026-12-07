<script setup>
import { computed, ref, watch } from 'vue'
import { introProgress } from '@lab/lab-state.js'
import { icon } from '@lab/ui.js'
import { dock } from '../../stores/dock.js'
import { INTRO_TITLES } from '../../services/courseJourney.js'

const smallScreen = () => matchMedia('(max-width: 760px)').matches
const expanded = ref(!smallScreen())
watch(() => dock.page?.path, () => { if (smallScreen()) expanded.value = false })

const steps = computed(() => {
  dock.revision
  const page = dock.page
  const course = dock.course
  const introStep = dock.developerMode ? 3 : dock.run ? introProgress(dock.run).step : 1
  const active = page?.kind === 'intro' ? 'intro' + page.act : course?.screen
  const onBench = course?.screen === 'bench'
  return [
    { id: 'intro1', title: INTRO_TITLES[0], href: '#/intro/1' },
    { id: 'intro2', title: INTRO_TITLES[1], href: introStep >= 2 ? '#/intro/2' : null },
    { id: 'retro', title: 'FlavoRetro 逆合成', href: '#/experiments?view=retro' + (introStep >= 3 ? '&from=intro' : '') },
    { id: 'intro3', title: INTRO_TITLES[2], href: introStep >= 3 ? '#/intro/3' : null },
    { id: 'tasks', title: '选择实验任务', href: '#/experiments', active: active === 'compare' },
    { id: 'prepare', title: '确认方案与样品', href: course?.prepare },
    { id: 'bench', title: '3D 实验台' },
    { id: 'results', title: '结果与分析', href: course?.results },
  ].map(step => ({
    ...step,
    current: active === step.id || Boolean(step.active),
    href: onBench ? null : step.href,
  }))
})
const current = computed(() => {
  if (dock.course?.screen === 'literature') return '文献资料'
  if (dock.course?.screen === 'history') return '实验记录'
  return steps.value.find(step => step.current)?.title || '课程总览'
})

const zones = [
  ['prep', '配液区'],
  ['reaction', '反应区'],
  ['analysis', '分析区'],
]
function openZone(zone) {
  dock.course?.openZone(zone)
  if (smallScreen()) expanded.value = false
}
</script>

<template>
  <aside class="workflow course-progress" :class="{ 'is-collapsed': !expanded }" aria-label="学习进展">
    <div class="workflow-heading">
      <button class="course-progress-toggle" type="button" :aria-expanded="expanded" aria-controls="course-progress-body"
        :aria-label="expanded ? '收起学习进展' : '展开学习进展'" :title="expanded ? '收起学习进展' : '展开学习进展'"
        @click="expanded = !expanded">
        <span class="course-progress-icon" v-html="icon('steps')"></span>
        <span class="course-progress-title">学习进展</span>
        <span v-if="!expanded" class="course-progress-current">{{ current }}</span>
        <span class="course-progress-arrow" v-html="icon('down')"></span>
      </button>
    </div>
    <div v-show="expanded" id="course-progress-body">
      <nav aria-label="课程环节">
        <ol class="course-progress-steps">
          <li v-for="(step, i) in steps" :key="step.id">
            <a v-if="step.href && !step.current" class="stage course-progress-step" :href="step.href">
              <span class="course-progress-index">{{ i + 1 }}</span><span>{{ step.title }}</span>
            </a>
            <span v-else class="stage course-progress-step" :class="{ selected: step.current }" :aria-current="step.current ? 'step' : null">
              <span class="course-progress-index">{{ i + 1 }}</span><span>{{ step.title }}</span>
            </span>
          </li>
        </ol>
      </nav>
      <div v-if="dock.course?.screen === 'bench' && dock.course.hostNavigation" class="course-progress-map">
        <nav aria-label="实验地图">
          <h3>实验地图</h3>
          <button v-for="[id, label] in zones" :key="id" :data-zone="id" class="stage" type="button"
            :disabled="!dock.course.ready" @click="openZone(id)">{{ label }}</button>
        </nav>
        <button class="stage course-progress-exit" type="button" :disabled="!dock.course.ready"
          @click="dock.course.saveAndExit()">保存并返回</button>
      </div>
      <a v-else-if="dock.course?.screen !== 'bench'" class="stage course-progress-records" href="#/experiments?view=history"
        :aria-current="dock.course?.screen === 'history' ? 'page' : null">实验记录</a>
    </div>
  </aside>
</template>
