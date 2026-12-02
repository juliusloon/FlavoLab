<script setup>
// TASK-086/TASK-124: the engine's attachMolecule() runs after the page mounts
// (post-render hooks are gated on page readiness) and mounts the viewer first.
// Mounting again from the component (same @lab/molecule-viewer.js module
// instance) reuses the cached same-molecule controller and reproduces the
// engine's success path: canvas host, highlight button state and the
// structure-source details block. Toolbar clicks are handled locally because
// the engine's delegated handler targets its own `molecule` reference.
import { onMounted, onUnmounted, ref } from 'vue'
import { mountMolecule } from '@lab/molecule-viewer.js'

const stage = ref(null)
let viewer = null
let highlighted = false
let token = 0

onMounted(async () => {
  const element = stage.value?.querySelector('#molecule-viewer')
  if (!element) return
  const moleculeId = element.dataset.moleculeId || 'isoquercitrin'
  const myToken = ++token
  const reducedMotion = document.documentElement.classList.contains('reduce-motion')
  try {
    const next = await mountMolecule(element, { reducedMotion, moleculeId })
    if (myToken !== token || !element.isConnected) { next.destroy(); return }
    viewer = next
    element.closest('.molecule-stage').querySelector('.structure-source')?.remove()
    const highlight = element.closest('.molecule-stage').querySelector('[data-molecule="highlight"]')
    if (highlight) { highlight.disabled = next.data?.atom_groups.sugar.length === 0; highlight.setAttribute('aria-pressed', 'false') }
    const details = document.createElement('details')
    details.className = 'structure-source'
    const summary = document.createElement('summary')
    summary.textContent = '结构来源与 SMILES'
    details.append(summary)
    if (next.data) {
      const link = document.createElement('a')
      link.href = next.data.source_url
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.textContent = [next.data.source_id, next.data.crosscheck_id].filter(Boolean).join(' · ')
      details.append(link)
      const code = document.createElement('code')
      code.textContent = next.data.smiles
      details.append(code)
    }
    element.closest('.molecule-stage').append(details)
  } catch {
    const feedback = document.querySelector('#feedback')
    if (feedback) {
      feedback.textContent = '三维结构暂不可用，可继续查看案例与身份说明。'
      feedback.hidden = false
      feedback.classList.add('error')
    }
  }
})

onUnmounted(() => {
  token++
  viewer?.destroy()
  viewer = null
  highlighted = false
})

function onToolbarClick(event) {
  const button = event.target.closest('[data-molecule]')
  if (!button || !viewer) return
  if (button.dataset.molecule === 'reset') { viewer.reset(); highlighted = false }
  else { highlighted = !highlighted; viewer.highlight(highlighted ? 'sugar' : null) }
  const highlight = stage.value?.querySelector('[data-molecule="highlight"]')
  highlight?.setAttribute('aria-pressed', String(highlighted))
  if (highlight) highlight.textContent = highlighted ? '糖基已高亮 · 取消' : '聚焦糖基'
}
</script>

<template>
  <div ref="stage" class="molecule-stage">
    <div id="molecule-viewer" aria-label="异槲皮苷分子查看器"><p class="molecule-loading">正在准备分子结构…</p></div>
    <div class="molecule-toolbar" @click="onToolbarClick"><button class="text-button" data-molecule="highlight" aria-pressed="false">聚焦糖基</button><button class="text-button" data-molecule="reset">复位</button></div>
  </div>
</template>
