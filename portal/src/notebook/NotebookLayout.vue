<script setup>
import NotebookTabs from './NotebookTabs.vue'
import LegacyCourseBridge from '../components/shell/LegacyCourseBridge.vue'
import PaperReader from './PaperReader.vue'
import PaperGuide from './PaperGuide.vue'
import PaperNotes from './PaperNotes.vue'
import NotebookComparison from './NotebookComparison.vue'
import PaperWork from './paper-work/PaperWork.vue'
const props = defineProps({ papers: { type: Array, required: true }, content: { type: Object, required: true }, state: { type: Object, required: true }, run: { type: Object, required: true }, saveNote: { type: Function, required: true }, saveExcerpt: { type: Function, required: true }, updateField: { type: Function, required: true }, catalog: { type: Object, required: true }, onOpenTab: { type: Function, default: null }, onToFinal: { type: Function, default: null }, onPaperStart: { type: Function, default: null }, onPaperHint: { type: Function, default: null }, onPaperReview: { type: Function, default: null }, onSummarize: { type: Function, default: null } })
const emit = defineEmits(['select', 'close'])
const tabs = [{ id: 'report', label: '实验报告' }, { id: 'compare', label: '三篇论文对比' }, ...props.papers.map(p => ({ id: p.id, label: p.label }))]
function navigate(id, event) {
  const index = tabs.findIndex(t => t.id === id)
  const target = { ArrowDown: (index + 1) % tabs.length, ArrowUp: (index + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key]
  if (target !== undefined) { event.preventDefault(); emit('select', tabs[target].id, true) }
}
</script>
<template>
  <button type="button" class="close-button notebook-close" data-notebook-close aria-label="关闭实验笔记本" autofocus @click.stop="emit('close')">×</button>
  <LegacyCourseBridge compact @navigate="emit('close')" />
  <div class="notebook-layout"><div class="notebook-tabs" role="tablist" aria-label="实验笔记本页面" aria-orientation="vertical"><NotebookTabs :tabs="tabs" :state="state" @select="emit('select', $event)" @navigate="navigate" /></div>
    <div class="notebook-pages"><section class="notebook-report-host" role="tabpanel" id="notebook-page-report" aria-labelledby="notebook-tab-report" tabindex="0" :hidden="state.selected !== 'report'"></section><section role="tabpanel" id="notebook-page-compare" aria-labelledby="notebook-tab-compare" tabindex="0" :hidden="state.selected !== 'compare'"><NotebookComparison :content="content" :run="run" :state="state" :on-open-tab="onOpenTab" /></section>
      <section v-for="paper in papers" :key="paper.id" class="notebook-paper" role="tabpanel" :id="`notebook-page-${paper.id}`" :aria-labelledby="`notebook-tab-${paper.id}`" :hidden="state.selected !== paper.id"><PaperReader :id="paper.id" :label="paper.label" :state="state" /><div class="notebook-writing"><PaperGuide :paper="paper" :content="content" /><div :data-paper-work="paper.id"><PaperWork v-if="state.workPaper === paper.id" :key="state.workRevision" :paper="paper" :run="run" :content="content" :catalog="catalog" :save-excerpt="saveExcerpt" :update-field="updateField" :on-open-tab="onOpenTab" :on-to-final="onToFinal" :on-paper-start="onPaperStart" :on-paper-hint="onPaperHint" :on-paper-review="onPaperReview" :on-summarize="onSummarize" /></div><PaperNotes :id="paper.id" :initial="run.paperNotes?.[paper.id]" :save="saveNote" /></div></section>
    </div>
  </div>
</template>
