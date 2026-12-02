<script setup>
import PaperDigest from './PaperDigest.vue'
const props = defineProps({ content: { type: Object, required: true }, ids: { type: Array, required: true } })
const emit = defineEmits(['open-change'])
const papers = props.content.learning.paper_digests?.papers ?? {}
</script>
<template><div class="paper-digests"><PaperDigest v-for="id in ids" :key="id" :id="id" :paper="papers[id]" @open-change="emit('open-change', $event)" /></div></template>
