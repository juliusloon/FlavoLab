<script setup>
import { computed, ref } from 'vue'
import { icon } from '@lab/ui.js'
import HomeJourney from './HomeJourney.vue'

const props = defineProps({
  casePoints: { type: Array, required: true },
  status: { type: String, required: true },
  resume: { type: String, required: true },
  identities: { type: Array, required: true },
  identityDetails: { type: Array, required: true },
  onNewExperiment: { type: Function, default: null },
  onIdentitySelect: { type: Function, default: null },
  onResetMolecule: { type: Function, default: null },
})

const selected = ref(0)
const identityHtml = computed(() => props.identityDetails[selected.value])

function select(index) {
  selected.value = index
  props.onIdentitySelect?.(index)
}
</script>

<template>
  <section class="home-cover" aria-labelledby="home-title">
    <div class="cover-copy cover-align-start">
      <h1 id="home-title"><span>智能算法驱动的</span><span>药物逆合成路线设计</span><span>与虚拟仿真合成实验</span></h1>
      <p class="cover-caption">从异槲皮苷的结构出发，比较化学法与生物催化法，在虚拟实验中学习如何制备和鉴定目标产物。</p>
      <div class="cover-actions">
        <button class="button primary" type="button" data-action="new" @click.stop="onNewExperiment?.()">
          <span v-html="icon('case')"></span>开始学习
        </button>
        <a class="button secondary" :href="'#' + (resume || '/experiments')">
          <span v-html="icon(resume ? 'history' : 'flask')"></span>{{ resume ? '继续实验' : '选择实验' }}
        </a>
      </div>
      <section class="cover-background" aria-labelledby="cover-background-title">
        <h2 id="cover-background-title">来源与研究背景</h2>
        <p v-for="point in casePoints.slice(2)" :key="point.text">{{ point.text }}</p>
      </section>
      <div class="cover-progress">
        <span v-if="status">{{ status }}</span>
        <span data-home-save-status role="status"></span>
      </div>
    </div>

    <section class="cover-molecule molecule-stage" aria-labelledby="cover-molecule-title">
      <div class="cover-model-head">
        <h2 id="cover-molecule-title">分子结构</h2>
        <button class="text-button" type="button" data-molecule="reset" @click.stop="onResetMolecule?.()">
          <span v-html="icon('history')"></span>复位
        </button>
      </div>
      <div id="molecule-viewer" data-molecule-id="isoquercitrin" aria-label="分子结构查看器">
        <p class="molecule-loading">正在准备分子结构…</p>
      </div>
      <div class="cover-identities" role="group" aria-label="选择分子结构">
        <button
          v-for="(item, index) in identities" :key="item.name" class="identity-tile"
          type="button" :data-identity="index" aria-controls="identity-detail molecule-viewer"
          :aria-pressed="index === selected" @click.stop="select(index)"
        >{{ item.name }}</button>
      </div>
      <section class="cover-structure-details" aria-labelledby="cover-structure-title">
        <h2 id="cover-structure-title">结构解读与来源</h2>
        <div id="identity-detail" class="home-identity-detail" aria-live="polite">
          <div v-html="identityHtml"></div>
          <div data-structure-source></div>
        </div>
      </section>
    </section>

    <HomeJourney class="cover-align-start" :show-experiment-link="Boolean(resume)" />
  </section>
</template>

<style scoped>
.home-cover {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, .93fr);
  grid-template-areas: "copy molecule" "journey molecule";
  grid-template-rows: auto 1fr;
  align-items: start;
  column-gap: clamp(24px, 5vw, 72px);
  row-gap: clamp(24px, 3vw, 40px);
  padding-block: clamp(40px, 11vh, 100px) 24px;
}

.cover-align-start {
  margin-inline-start: var(--course-prose-inset);
}

.cover-copy {
  grid-area: copy;
  padding-top: 14px;
  min-width: 0;
}

.cover-copy h1 {
  color: var(--ink);
  font-size: clamp(28px, 3.65vw, 54px);
  font-weight: 750;
  line-height: 1.23;
  letter-spacing: -.025em;
  margin: 0;
}

.cover-copy h1 span {
  display: block;
}

.cover-caption {
  max-width: 31em;
  margin: 20px 0 0;
  color: var(--muted);
  font-size: clamp(15px, 1.25vw, 18px);
  line-height: 1.8;
}

.cover-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 26px;
}

.cover-actions .button {
  min-height: 48px;
  padding-inline: 22px;
  font-size: 15px;
  text-decoration: none;
}

.cover-actions .button span,
.cover-model-head .text-button span {
  display: inline-flex;
}

.cover-actions :deep(.icon) {
  width: 18px;
  height: 18px;
}

.cover-background {
  max-width: 42em;
  margin-top: 20px;
  color: var(--muted);
  line-height: 1.75;
}

.cover-background h2,
.cover-structure-details h2 {
  margin: 0 0 6px;
  color: var(--ink);
  font-size: 16px;
}

.cover-background p + p {
  margin-top: 6px;
}

.cover-progress {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin-top: 7px;
  color: var(--muted);
  font-size: var(--fg-text-xs);
}

.cover-progress .warning {
  color: var(--fg-color-warning);
  font-weight: 600;
}

.cover-molecule {
  grid-area: molecule;
  min-width: 0;
  max-width: none;
  margin: 0;
  padding: 20px;
  border: 1px solid var(--line);
  border-radius: 20px;
  background: var(--card);
  box-shadow: var(--shadow);
}

.cover-model-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}

.cover-model-head h2 {
  margin: 0;
  font-size: 17px;
}

.cover-model-head .text-button {
  padding: 6px 10px;
}

.cover-model-head :deep(.icon) {
  width: 15px;
  height: 15px;
}

.cover-molecule #molecule-viewer {
  height: clamp(300px, 27vw, 390px);
  border-radius: 12px;
  background-color: #eff5f1;
  background-image: radial-gradient(#cbded3 1px, transparent 1px);
  background-size: 18px 18px;
}

.cover-identities {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 14px;
}

.cover-identities .identity-tile {
  justify-content: center;
  min-height: 36px;
  padding: 6px 10px;
  border-radius: 8px;
  font-size: 13px;
}

.cover-identities button[aria-pressed="true"] {
  color: var(--deep);
  background: var(--mint);
  border-color: #a3c7b8;
  font-weight: 700;
}

.cover-structure-details {
  border-top: 1px solid var(--line);
  margin-top: 14px;
  padding-top: 14px;
  color: var(--muted);
}

.cover-structure-details .home-identity-detail {
  padding-top: 0;
  font-size: 13px;
}

.cover-structure-details :deep(.structure-source) {
  max-width: none;
  margin: 12px 0 0;
  padding: 0;
  text-align: left;
}

@media (max-width: 880px) {
  .home-cover {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas: "copy" "molecule" "journey";
    grid-template-rows: auto;
    row-gap: 28px;
    padding-top: 28px;
  }

  .cover-copy {
    padding-top: 0;
  }

  .cover-caption {
    margin-top: 12px;
  }

  .cover-actions {
    margin-top: 18px;
  }
}

@media (max-width: 480px) {
  .cover-molecule {
    padding: 13px;
    border-radius: 16px;
  }

  .cover-molecule #molecule-viewer {
    height: 248px;
  }
}
</style>
