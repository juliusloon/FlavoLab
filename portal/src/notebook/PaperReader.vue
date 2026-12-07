<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { mountPaperPDF } from '@lab/paper-pdf-reader.js'
import { probePaperPdf } from '../services/paperPdfProbe.js'
const props = defineProps({ id: { type: String, required: true }, label: { type: String, required: true }, state: { type: Object, required: true }, url: String })
const emit = defineEmits(['unavailable'])
const content = ref(null), status = ref(''), recovery = ref(false)
let controller = null, reader = null, timer = null, pending = false, requestedPage = null
function cancel() {
  controller?.abort()
  controller = null
  clearTimeout(timer)
  if (pending) {
    reader?.destroy()
    reader = null
  }
  pending = false
}
function failed() {
  cancel()
  status.value = '论文 PDF 暂不可用，请重试或在新标签页打开。'
  recovery.value = true
}
async function load() {
  if (!content.value || pending) return
  if (reader) {
    reader.refresh()
    return
  }
  controller = new AbortController()
  const current = controller
  pending = true
  recovery.value = false
  status.value = '正在加载论文 PDF…'
  timer = setTimeout(() => {
    status.value = '加载较慢，可在新标签页打开，或重新加载。'
    recovery.value = true
  }, 8000)
  try {
    const url = props.url || `./api/paper/${props.id}`
    const { response, available } = await probePaperPdf(url, current.signal)
    if (!available) {
      if (!current.signal.aborted) emit('unavailable', response.status)
      throw Error('PDF unavailable')
    }
    if (current.signal.aborted) return
    reader = mountPaperPDF(content.value, { sourceId: props.id, url, onError: failed })
    await reader.ready
    if (current.signal.aborted) return
    clearTimeout(timer)
    pending = false
    controller = null
    status.value = ''
    recovery.value = false
    showRequestedPage()
  } catch (error) {
    if (!current.signal.aborted && error.name !== 'AbortError') failed()
  }
}
function retry() {
  cancel()
  reader?.destroy()
  reader = null
  load()
}
function showRequestedPage() {
  const viewport = content.value
  const page = requestedPage && viewport?.querySelector(`[data-pdf-page="${requestedPage}"]`)
  if (page) viewport.scrollTop += page.getBoundingClientRect().top - viewport.getBoundingClientRect().top
}
function goToPage(number) {
  requestedPage = number
  if (!pending) showRequestedPage()
}
defineExpose({ goToPage })
watch(() => [props.state.open, props.state.selected, props.state.revision], ([open, selected]) => {
  if (!open) cancel()
  else if (selected === props.id) load()
}, { flush: 'sync' })
onBeforeUnmount(() => {
  cancel()
  reader?.destroy()
  reader = null
})
onMounted(() => { if (props.state.open && props.state.selected === props.id) load() })
</script>
<template>
  <div class="notebook-reader"><div class="notebook-pdf"><p class="notebook-pdf-status" role="status" :hidden="!status">{{ status }}</p><div class="notebook-pdf-recovery" :hidden="!recovery"><button type="button" class="text-button" :data-notebook-retry="id" @click.stop="retry">重新加载 PDF</button><a :href="url || `./api/paper/${id}`" target="_blank" rel="noopener noreferrer">新标签页打开 ↗</a></div><div ref="content" class="notebook-pdf-content" role="document" :aria-label="`${label} 论文 PDF`" tabindex="0"></div></div></div>
</template>
