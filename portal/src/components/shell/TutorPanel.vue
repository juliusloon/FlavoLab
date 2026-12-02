<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { STAGES } from '@lab/lab-state.js'
import { escapeHTML as e } from '@lab/ui.js'
import { tutor } from '../../stores/tutor.js'
import { dock } from '../../stores/dock.js'
import { INTRO_TITLES, COURSE_TUTOR_SUGGESTION } from '../../services/courseJourney.js'
import { analysisBlocks } from '../../services/analysisBlocks.js'

const SUGGESTIONS = ['读这三篇论文时，我先关注哪些内容？', '帮我检查当前路线需要哪些材料？', '我的假设和对照设计是否清楚？', '取样前我还应该核对什么？', '缺少哪些证据会影响定量分析？', '如何区分操作事实和未验证的结论？']

const chatEl = ref(null)
const messages = computed(() => { tutor.revision; return tutor.run?.chat || [] })
const paperLabel = computed(() => {
  if (dock.courseShell || !tutor.openPaper) return ''
  return tutor.content?.sources.find(s => s.source_id === tutor.openPaper)?.label || tutor.openPaper
})
const contextText = computed(() => dock.courseShell
  ? `当前：${dock.course?.title || INTRO_TITLES[dock.page?.act - 1] || '课程总览'}`
  : `当前：${STAGES[tutor.run?.stage ?? 0]}${tutor.activeTask ? ` · 主线 ${tutor.activeTask}` : ''}`)
const independentText = computed(() => {
  const learning = tutor.run?.learning
  if (!learning) return ''
  if (Object.keys(learning.independent).length) return '你的首次独立判断已单独保留。'
  if (!tutor.run.aiRequested) return '首次提问前，可先提交任务04/09，单独保留你的独立判断。'
  return '本次提问前尚无已提交的独立判断。'
})
const suggestionText = computed(() => dock.courseShell ? COURSE_TUTOR_SUGGESTION : tutor.analyzeMode ? '描述你观察到的现象或结果，AI 将按四分区解析…' : SUGGESTIONS[tutor.run?.stage ?? 0])

function messageLabel(m) {
  if (m.role === 'user') return '你'
  if (m.mode === 'model') return 'Qwen · 实时回复'
  return '证据检查 · 系统提示'
}
function messageContext(m) {
  if (m.role === 'user') return ''
  if (m.contextSnapshot?.courseTitle) return ` · ${m.contextSnapshot.courseTitle}`
  return m.contextStage != null ? ` · ${STAGES[m.contextStage]}` : ''
}
function messageSuffix(m) {
  return m.analysis ? ' · 结果解析' : ''
}
function messageHtml(m) {
  return e(m.content).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
}
function analysisHtml(m) {
  return analysisBlocks(m.analysis)
}

watch(() => tutor.revision, async () => {
  await nextTick()
  if (chatEl.value) chatEl.value.scrollTop = chatEl.value.scrollHeight
})
</script>

<template>
  <aside class="tutor" id="tutor-panel" popover="manual" aria-label="AI 实验导师" hidden>
    <div class="tutor-heading">
      <div>
        <h2>AI 实验导师</h2><span id="ai-status">连接检查中</span>
      </div><button id="close-tutor" class="close-button" aria-label="收起 AI 导师">×</button>
    </div>
    <p class="tutor-context" id="tutor-context"><span v-if="dock.courseShell">{{ contextText }}</span><button v-else type="button" class="tutor-context-button" data-action="tutor-current" :title="tutor.activeTask ? '返回当前主线任务' : '返回当前实验阶段'">{{ contextText }}</button><span v-if="paperLabel" class="tutor-reading-context">阅读：{{ paperLabel }}</span></p>
    <p v-if="!dock.courseShell" class="independent-status" id="independent-status" role="status">{{ independentText }}</p>
    <div id="chat" ref="chatEl" role="log" aria-label="辅导对话" aria-live="polite">
      <div v-for="(m, i) in messages" :key="i" class="chat-message" :class="{ user: m.role === 'user', assistant: m.role !== 'user' }">
        <span class="message-label">{{ messageLabel(m) }}{{ messageContext(m) }}{{ messageSuffix(m) }}</span>
        <div class="message-text" v-html="messageHtml(m)"></div>
        <div v-if="m.analysis" v-html="analysisHtml(m)"></div>
      </div>
      <p v-if="!messages.length" class="chat-empty">从你的想法开始。</p>
    </div>
    <div class="tutor-bottom"><button id="suggest-question" class="suggestion" type="button">{{ suggestionText }}</button>
      <p class="ai-error" id="ai-error" role="status">{{ tutor.error }}</p>
      <form id="chat-form"><label class="sr-only" for="question">给 AI 导师的问题</label><textarea id="question"
          placeholder="把你的想法或困惑告诉我…" rows="3" maxlength="2000" required></textarea><button type="submit"
          id="send-question" aria-label="发送问题" :disabled="tutor.busy"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
            <path d="m3 10 18-7-7 18-3-8-8-3Zm8 3L21 3" />
          </svg></button></form>
    </div>
  </aside>
</template>
