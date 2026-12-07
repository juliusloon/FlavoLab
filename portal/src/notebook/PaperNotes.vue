<script setup>
import { ref } from 'vue'
import { PAPER_NOTE_REFERENCE } from '../services/referenceAnswers.js'
const props = defineProps({ id: { type: String, required: true }, initial: { type: String, default: null }, save: { type: Function, required: true } })
const note = ref(props.initial ?? PAPER_NOTE_REFERENCE)
const saved = ref(true)
function update(event) {
  note.value = event.target.value
  saved.value = props.save(props.id, note.value)
}
</script>
<template>
  <details class="notebook-personal-notes"><summary>我的阅读笔记</summary><label class="notebook-note"><span>我的阅读笔记</span><textarea :data-paper-note="id" :value="note" rows="8" maxlength="8000" placeholder="记下研究思路、关键证据，以及想进一步核对的问题…" @input="update"></textarea></label><p class="notebook-save error" :data-note-status="id" role="status" :hidden="saved">{{ saved ? '' : '笔记暂未保存，请导出实验记录备份' }}</p></details>
</template>
