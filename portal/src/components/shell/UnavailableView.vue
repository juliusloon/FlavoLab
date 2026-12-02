<script setup>
import ReturnControl from './ReturnControl.vue'
defineProps({ reason: { type: String, default: '' }, resume: { type: String, required: true }, unknown: Boolean })
</script>

<template>
  <ReturnControl />
  <section class="fg-empty warning"><h1>{{ unknown ? '页面未找到' : '这一页尚未解锁' }}</h1><p v-if="reason">{{ reason }}</p><div class="actions"><a class="button primary" :href="`#${resume}`">继续当前练习</a><a class="button secondary" href="#/home">返回实验总览</a></div></section>
</template>
