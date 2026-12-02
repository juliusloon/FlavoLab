<script setup>
import { icon } from '@lab/ui.js'

defineProps({
  showExperimentLink: Boolean,
})

const steps = [
  { label: '认识结构', glyph: 'case' },
  { label: '合成难点', glyph: 'sliders' },
  { label: '逆合成找路线', glyph: 'route' },
  { label: '实验与比较', glyph: 'flask' },
]
</script>

<template>
  <section class="cover-journey" id="home-journey" aria-labelledby="home-journey-title">
    <h2 id="home-journey-title">学习路线</h2>
    <ol role="list">
      <li v-for="step in steps" :key="step.label">
        <span class="journey-icon" v-html="icon(step.glyph)"></span>
        {{ step.label }}
      </li>
    </ol>
    <div class="journey-links">
      <a href="#/experiments?view=retro">搜索制备路线 <span v-html="icon('arrow')"></span></a>
      <a v-if="showExperimentLink" href="#/experiments">直接选择实验 <span v-html="icon('arrow')"></span></a>
    </div>
  </section>
</template>

<style scoped>
.cover-journey {
  grid-area: journey;
  border-top: 1px solid var(--line);
  padding-top: 19px;
}

.cover-journey h2 {
  margin: 0;
  font-size: 17px;
}

.cover-journey ol {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin: 12px 0 10px;
  padding: 0;
  list-style: none;
}

.cover-journey li {
  position: relative;
  display: grid;
  justify-items: start;
  gap: 6px;
  color: var(--ink);
  font-size: 13px;
  line-height: 1.5;
}

.cover-journey li:not(:last-child)::after {
  content: "";
  position: absolute;
  top: 17px;
  inset-inline: 44px 0;
  border-top: 1px solid var(--line);
}

.journey-icon {
  display: grid;
  place-items: center;
  width: 35px;
  height: 35px;
  border-radius: 9px;
  color: var(--teal);
  background: var(--mint);
}

.journey-icon :deep(.icon) {
  width: 18px;
  height: 18px;
}

.journey-links {
  display: flex;
  flex-wrap: wrap;
  gap: 0 18px;
}

.journey-links a {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  min-height: 32px;
  font-size: 13px;
  font-weight: 600;
}

.journey-links span {
  display: inline-flex;
}

.journey-links :deep(.icon) {
  width: 13px;
  height: 13px;
}
</style>
