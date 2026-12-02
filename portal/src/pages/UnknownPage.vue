<script setup>
defineOptions({ inheritAttrs: false })
import UnavailableView from '../components/shell/UnavailableView.vue'
defineProps({ blockedReason: { type: String, default: '' }, resume: { type: String, required: true } })
</script>
<template><UnavailableView :reason="blockedReason" :resume="resume" unknown /></template>
