<script setup>
import { defineAsyncComponent, nextTick, onMounted, ref } from 'vue'
import { loadContent } from './services/content.js'
import LabShell from './components/shell/LabShell.vue'
import SiteControls from './components/shell/SiteControls.vue'
import TutorPanel from './components/shell/TutorPanel.vue'
import TutorLauncher from './components/shell/TutorLauncher.vue'
import WorkspaceMenu from './components/shell/WorkspaceMenu.vue'
import SettingsDialog from './components/shell/SettingsDialog.vue'
import HomeConfirmDialog from './components/shell/HomeConfirmDialog.vue'
import NotebookDialog from './components/shell/NotebookDialog.vue'
import NotebookLauncher from './components/shell/NotebookLauncher.vue'

// TASK-124: 课程记录本（含教师阅览等重组件）移出首屏 index chunk；
// 与引擎并行加载，并在 startLab 之前确保已挂载（startLab 启动即查询对话框 DOM）。
const courseNotebookModule = import('./components/course/CourseNotebookDialog.vue')
const CourseNotebookDialog = defineAsyncComponent(() => courseNotebookModule)

const loadError = ref(false)
onMounted(async () => {
  try {
    const [catalogs, { startLab }] = await Promise.all([
      loadContent(),
      import('./lab/engine.js'),
      courseNotebookModule,
    ])
    await nextTick()
    await startLab(catalogs)
  } catch {
    loadError.value = true
  }
})
</script>

<template>
  <Teleport to="body">
    <LabShell :load-error="loadError" />
    <SiteControls />
    <TutorPanel />
    <NotebookDialog />
    <CourseNotebookDialog />
    <NotebookLauncher />
    <TutorLauncher />
    <WorkspaceMenu />
    <SettingsDialog />
    <HomeConfirmDialog />
  </Teleport>
</template>
