<script setup>
import { isAdminPass } from '@lab/learning-state.js'

const props = defineProps({
  content: { type: Object, required: true },
  act: { type: Number, required: true },
  block: { type: Object, default: null },
  progress: { type: Object, required: true },
  retry: { type: Object, default: () => ({}) },
})

const q = props.block?.question
const override = q ? isAdminPass(props.progress[`act${props.act}`]) : false
const done = q ? override || props.progress[`act${props.act}`] === q.answer : false
const letter = index => String.fromCharCode(65 + index)
</script>

<template>
  <div v-if="q" class="act-question" :data-act-question="act">
    <p class="act-question-prompt">{{ q.prompt }}</p>
    <div class="act-choices">
      <button v-for="(choice, index) in q.choices" :key="choice.id" :class="'intro-choice' + (done && !override && choice.id === q.answer ? ' correct' : '')" :data-act="act" :data-choice="choice.id" :disabled="done">
        <span class="answer-letter">{{ letter(index) }}</span><span>{{ choice.text }}</span>
      </button>
    </div>
    <p v-if="done" class="intro-feedback success" role="status">{{ override ? '通行词已放行。' : q.feedback }}</p>
    <p v-else-if="retry[act]" class="intro-feedback retry" role="status">{{ q.retry }}</p>
  </div>
</template>
