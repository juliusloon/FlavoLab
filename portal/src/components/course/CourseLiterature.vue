<script setup>
import { computed } from 'vue'
import { routeFor } from '../../services/courseJourney.js'
import { PAPER_GUIDES } from '../../services/notebookGuides.js'

const props = defineProps({ routes: { type: Array, required: true }, prepareUrl: Function })
const papers = computed(() => props.routes.map(route => {
  const guide = PAPER_GUIDES[route.id]
  const guideOnly = Boolean(guide?.guideUrl && !guide.url)
  const endpoint = route.sourceId ? '/api/paper/' + encodeURIComponent(route.sourceId) : ''
  return { ...route, readingUrl: guide?.url || guide?.guideUrl || endpoint, guideOnly }
}))

function routeTitle(id) {
  const route = routeFor(id)
  return route ? route.code + ' ' + route.name : id
}
const validDoi = value => typeof value === 'string' && value.startsWith('10.') && value.includes('/')
</script>

<template>
  <div class="course-literature-grid">
    <article v-for="route in papers" :key="route.id" class="course-literature-card">
      <h2>{{ routeTitle(route.id) }}</h2>
      <p>{{ route.citation }}</p>
      <p>{{ route.principle }}</p>
      <div class="course-literature-links">
        <a v-if="route.readingUrl" class="button secondary" :href="route.readingUrl"
          target="_blank" rel="noopener">{{ route.guideOnly ? '阅读教学导读 PDF' : '阅读原文 PDF' }}</a>
        <a v-if="validDoi(route.doi)" :href="'https://doi.org/' + route.doi" target="_blank" rel="noopener">查看出版信息</a>
        <a v-if="prepareUrl" :href="prepareUrl(route.id)">进入对应实验</a>
      </div>
    </article>
  </div>
</template>

<style scoped>
.course-literature-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:16px 0}
.course-literature-card{padding:16px;border:1px solid var(--line);border-radius:12px;background:#fff;overflow-wrap:anywhere}
.course-literature-card h2{font-size:17px;margin:0 0 8px}
.course-literature-card p{margin:8px 0}
.course-literature-links{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin-top:12px}
@media(max-width:760px){.course-literature-grid{grid-template-columns:1fr}}
</style>
