<script setup>
defineProps({ plan: { type: Object, required: true }, field: { type: String, required: true }, label: { type: String, required: true }, unit: { type: String, default: '' } })
</script>
<template><label class="field"><span>{{ label }}{{ unit ? ' / ' + unit : '' }}</span><input :data-nb="`plan.${field}`" :value="plan[field] || ''" maxlength="2000"></label></template>
