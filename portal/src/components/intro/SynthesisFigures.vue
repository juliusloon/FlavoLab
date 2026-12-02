<script setup>
const props = defineProps({
  block: { type: Object, required: true },
  content: { type: Object, required: true },
})

const asset = figure => `./assets/literature/${figure.asset}`
const sourceOf = figure => props.content.sources.find(s => s.source_id === figure.source_id)
</script>

<template>
  <div class="synthesis-figures">
    <section v-for="(figure, index) in block.figures || []" :key="figure.id" class="synthesis-challenge" :aria-labelledby="`challenge-${figure.id}`">
      <h3 :id="`challenge-${figure.id}`"><span aria-hidden="true">{{ String(index + 1).padStart(2, '0') }}</span>{{ figure.title }}</h3>
      <p>{{ figure.text }}</p>
      <figure>
        <a class="literature-image" :href="asset(figure)" target="_blank" rel="noopener noreferrer" :aria-label="`查看大图：${figure.title}`"><img :src="asset(figure)" :width="figure.width" :height="figure.height" :alt="figure.alt" decoding="async"><span>查看大图 ↗</span></a>
        <figcaption>
          <p>{{ figure.caption }}</p>
          <a :href="`./api/paper/${figure.source_id}#page=${figure.pdf_page}`" target="_blank" rel="noopener noreferrer">{{ sourceOf(figure).label }} · {{ figure.locator }} ↗</a>
        </figcaption>
      </figure>
    </section>
  </div>
  <p class="synthesis-summary">{{ block.summary }}</p>
  <details class="literature-rights">
    <summary>配图来源与使用说明</summary>
    <p>配图裁自三篇论文原图，保留原有标注；Pei 图 1b 与 Niu 图 4A 仅展示对应分面。图片权利归原作者及出版方，不适用本项目原创内容许可。页面展示依所有者授权，出版方许可状态见来源登记。</p>
  </details>
</template>
