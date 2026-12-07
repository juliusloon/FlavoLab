<script setup>
import { computed, ref, useId, watch } from 'vue'

const props = defineProps({
  draft: {type:String, default:''},
  prompt: {type:String, default:''},
  reference: {type:String, required:true},
  paperQuestion: {type:String, default:''},
  evidence: {type:String, default:''},
  stage: {type:Number, default:2},
})
const id = useId()
const open = ref(false)
const pending = ref(false)
const answer = ref('')
const error = ref(false)
const draft = computed(() => props.draft.trim())
let requestId = 0

watch([draft, () => props.evidence, () => props.prompt, () => props.paperQuestion], () => {
  requestId++
  pending.value = false
  answer.value = ''
  error.value = false
})

function toggleGuide() {
  if (open.value) {
    open.value = false
    return
  }
  open.value = true
  if (pending.value || answer.value || error.value) return
  void requestGuide()
}

async function requestGuide() {
  if (pending.value || answer.value) return
  open.value = true
  const current = ++requestId
  pending.value = true
  error.value = false
  const text = draft.value.slice(0,1400)
  const payload = props.paperQuestion
    ? {kind:'learning_question', id:props.paperQuestion, text}
    : {kind:'chat', role:'coach',
       question:`写作任务是「${props.prompt}」。${text ? '请核对草稿，指出一处可改进的地方，给一个核查动作。' : '请给一个可用当前证据开展的作答切入点。'}`,
       context:{stage:props.stage, plan:text, reason:props.evidence.slice(0,1000)}}
  try {
    const response = await fetch('/api/tutor', {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload),
      signal:AbortSignal.timeout(50000),
    })
    const result = await response.json()
    if (current !== requestId) return
    if (!response.ok || result.mode !== 'model' || !result.answer) throw Error('Guide unavailable')
    answer.value = result.answer
  } catch {
    if (current === requestId) error.value = true
  } finally {
    if (current === requestId) pending.value = false
  }
}
</script>

<template>
  <div class="ai-learning-guide" data-report-control>
    <button type="button" class="text-button" :aria-expanded="open"
      :aria-controls="id" @click="toggleGuide">{{ open ? '收起 AI 引导学习' : 'AI 引导学习' }}</button>
    <section v-show="open" :id="id" class="ai-guide-panel" :aria-busy="pending">
      <strong>{{ paperQuestion ? '文献参考解读' : '作答思路' }}</strong>
      <p>{{ reference }}</p>
      <slot />
      <p v-if="pending" role="status">{{ draft ? 'AI 正在核对你写的内容…' : 'AI 正在补充学习提示…' }}</p>
      <div v-else-if="answer" role="status">
        <strong>{{ draft ? 'AI 核对建议' : 'AI 学习提示' }}</strong><p>{{ answer }}</p>
      </div>
      <p v-else-if="error" role="status">AI 暂未返回建议，可以再次尝试。 <button type="button" class="text-button" @click="requestGuide">重试</button></p>
      <p v-else>内容已更新，可获取当前{{ draft ? '作答的核对建议' : '学习提示' }}。 <button type="button" class="text-button" @click="requestGuide">获取当前建议</button></p>
    </section>
  </div>
</template>

<style scoped>
.ai-learning-guide { margin: 8px 0; }
.ai-guide-panel { margin: 6px 0 12px; padding: 12px 15px; border-left: 3px solid #83ad9b; background: #f0f6f2; }
.ai-guide-panel p { margin: 4px 0 8px; white-space: pre-wrap; overflow-wrap: anywhere; }
.ai-guide-panel p:last-child { margin-bottom: 0; }
</style>
