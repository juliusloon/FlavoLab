<script setup>
import { computed, ref, watch } from 'vue'
import AiLearningGuide from './AiLearningGuide.vue'
import { gradeDraft, saveGradeDraft } from '../../services/courseGrade.js'
import { readNotebookNote } from '../../services/courseNotebook.js'
import { PAPER_GUIDES } from '../../services/notebookGuides.js'
import focusQuestions from '../../services/courseScoreFocus.json'
import { dock } from '../../stores/dock.js'

const props = defineProps({ route:String, sourceId:String })
const paper = computed(() => PAPER_GUIDES[props.route])
const source = computed(() => paper.value?.sourceId || props.sourceId)
const focus = computed(() => focusQuestions[props.route])
const draft = ref({reason:'',citation:''})
const error = ref('')
const selected = computed(() => paper.value?.questions.find(question => question.id === draft.value.citation))
const citedNote = computed(() => !dock.notebookOpen && selected.value && source.value
  ? readNotebookNote(`literature:${source.value}:qa:${selected.value.id}:answer`)
  : '')

watch(() => props.route, route => {
  draft.value = {reason:'',citation:'',focus:null, ...gradeDraft(route).workflow}
  error.value = ''
}, {immediate:true})

function save(patch) {
  draft.value = {...draft.value,...patch}
  try {
    saveGradeDraft(props.route,{...gradeDraft(props.route),workflow:draft.value})
    error.value = ''
  } catch {
    error.value = '当前浏览器未能保存方案依据。'
  }
}

function cite(question) {
  save({citation:draft.value.citation === question.id ? '' : question.id})
}

function openPaper() {
  dock.notebookPaperId = source.value
  dock.notebookOpen = true
}
</script>

<template>
  <section class="course-card preparation-evidence" aria-labelledby="preparation-evidence">
    <h2 id="preparation-evidence">本轮方案依据</h2>
    <p>用自己的话说明为什么选这条路线，并从文献中找一处依据，解释它和实验台上的哪项操作有关。</p>
    <label class="course-field">方案依据（选填）
      <textarea rows="3" maxlength="900" :value="draft.reason" placeholder="我选择这条路线，因为……"
        @input="save({reason:$event.target.value})"></textarea>
    </label>
    <template v-if="paper?.questions.length">
      <div class="course-evidence-list" role="group" aria-label="引用文献依据">
        <button v-for="question in paper.questions" :key="question.id" type="button" class="course-reading"
          :aria-pressed="draft.citation===question.id" @click="cite(question)">第 {{question.anchor.page}} 页 · {{question.anchor.location}}</button>
      </div>
      <div class="evidence-actions">
        <button v-if="source" type="button" class="text-button" @click="openPaper">打开本路线文献笔记</button>
        <button v-if="citedNote && !draft.reason.trim()" type="button" class="text-button" @click="save({reason:citedNote.slice(0,900)})">引用我已写的笔记</button>
      </div>
    </template>
    <fieldset v-if="focus" class="score-focus">
      <legend>{{ focus.question }}</legend>
      <label v-for="(option,index) in focus.options" :key="option" class="course-check">
        <input type="radio" :name="'score-focus-'+route" :checked="draft.focus===index" @change="save({focus:index})" />{{ option }}
      </label>
    </fieldset>
    <AiLearningGuide :key="route" :draft="draft.reason" prompt="说明本轮为什么选择这条路线"
      reference="说清起始物与目标产物之间的结构变化，再引用一个能解释路线选择或台上操作的文献位置。"
      :evidence="selected ? selected.anchor.location : ''" />
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>

<style scoped>
.preparation-evidence {
  display: grid;
  gap: 20px;
  color: var(--ink);
  font-size: 14px;
  line-height: 1.65;
}

.preparation-evidence h2 {
  margin: 0;
  font-size: 18px;
  line-height: 1.4;
}

.preparation-evidence > p {
  max-width: 68em;
  margin: -12px 0 0;
  color: var(--muted);
}

.course-field {
  display: grid;
  gap: 8px;
  font-weight: 600;
}

.course-field textarea {
  width: 100%;
  min-height: 112px;
  resize: vertical;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
  color: var(--ink);
  font: inherit;
  font-size: 16px;
  font-weight: 400;
  line-height: 1.6;
}

.course-evidence-list,
.evidence-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 8px;
}

.evidence-actions {
  margin-top: -12px;
}

.course-reading,
.evidence-actions .text-button {
  min-height: 44px;
  padding: 10px 14px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
  color: var(--teal);
  font: inherit;
  line-height: 1.5;
  text-align: left;
  cursor: pointer;
}

.course-reading:hover,
.evidence-actions .text-button:hover {
  background: var(--mint);
}

.course-reading[aria-pressed="true"] {
  border-color: var(--teal);
  background: var(--mint);
  color: var(--deep);
  font-weight: 600;
}

.score-focus {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
  gap: 8px;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.score-focus legend {
  margin-bottom: 12px;
  padding: 0;
  font-weight: 600;
}

.course-check {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-height: 48px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  cursor: pointer;
}

.course-check:has(input:checked) {
  border-color: var(--teal);
  background: var(--mint);
}

.course-check input {
  flex: none;
  width: 18px;
  height: 18px;
  margin: 3px 0 0;
  accent-color: var(--teal);
}

.preparation-evidence :is(button, textarea, input):focus-visible {
  outline: 2px solid var(--teal);
  outline-offset: 3px;
}

.preparation-evidence :deep(.ai-learning-guide) {
  margin: 0;
}

.preparation-evidence :deep(.ai-learning-guide .text-button) {
  min-height: 44px;
  padding: 10px 14px;
  font-size: 14px;
  line-height: 1.5;
}

.preparation-evidence > [role="alert"] {
  margin: 0;
  color: var(--fg-color-warning);
}
</style>
