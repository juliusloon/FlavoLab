<script setup>
import { ref, watch } from 'vue'
import { dock } from '../../stores/dock.js'
import { loadCourseCatalog } from '../../services/courseJourney.js'
import CourseLiterature from './CourseLiterature.vue'

const dialog = ref(null)
const routes = ref([])
const loading = ref(false)
const error = ref('')
watch(() => dock.literatureOpen, async (open) => {
  if (!open) return
  if (!dialog.value.open) dialog.value.showModal()
  document.querySelector('#notebook-launcher')?.setAttribute('aria-expanded', 'true')
  if (!routes.value.length) await load()
})
function closed() {
  dock.literatureOpen = false
  if (!document.querySelector('#paper-notebook[open]')) {
    document.querySelector('#notebook-launcher')?.setAttribute('aria-expanded', 'false')
  }
}
async function load() {
  if (loading.value) return
  error.value = ''
  loading.value = true
  try { routes.value = (await loadCourseCatalog()).routes }
  catch (failure) { error.value = failure.message }
  finally { loading.value = false }
}
</script>

<template>
  <dialog ref="dialog" id="course-literature-dialog" aria-labelledby="course-literature-title" @close="closed">
    <header class="dialog-heading">
      <h2 id="course-literature-title">文献与方法资料</h2>
      <button class="close-button" type="button" aria-label="关闭文献" @click="dialog.close()">×</button>
    </header>
    <p v-if="loading" role="status">正在加载文献资料…</p>
    <div v-else-if="error" role="alert"><p>{{ error }}</p><button class="button secondary" type="button" @click="load">重试</button></div>
    <CourseLiterature v-else :routes="routes" in-dialog />
  </dialog>
</template>

<style scoped>
dialog{width:calc(100% - 32px);max-width:850px;max-height:calc(100dvh - 40px);padding:20px;border:1px solid var(--line);border-radius:16px;background:#f8fbf9;color:var(--ink)}
dialog::backdrop{background:#17352f55}
</style>
