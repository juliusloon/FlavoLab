<script setup>
import { ref } from 'vue'
import RouteMap from '../course/RouteMap.vue'

const props = defineProps({
  content: { type: Object, required: true },
})

const section = ref(null)
const location = window.location

// The engine's own startIntroAssembly drives the act-3 assembly animation
// after this page mounts (post-render hooks are gated on page readiness).

const concepts = { R1: ['加一个糖', '体外双酶协作'], R2: ['去掉末端鼠李糖', '保留目标葡萄糖基'], R3: ['让细胞完成转化', '外加底物 · 胞内供体'] }
const sourceOf = route => props.content.sources.find(s => s.source_id === route.source_id)
</script>

<template>
  <section ref="section" class="intro-act intro-plan" data-act="3">
    <span class="intro-kicker">文献调研与实验路线</span>
    <h2>从候选路线到虚拟实验</h2>
    <p class="intro-plan-lead">我们围绕 FlavoRetro 找到的候选路线调研了五篇制备研究，把文献中的原料、关键操作和检测方法转化为四条主路线及 R3 工程菌拓展。学生和研究者都可以选择一条路线，在 3D 实验台上依次完成制备与检测，也可以选择两条路线比较。</p>
    <RouteMap @select="id => { location.hash='#/experiments?view=prepare&route='+id }" />
    <p class="intro-plan-lead">主探究①：R1 化学糖基化与 R3 双酶糖基化。主探究②：R2 化学水解与 R4 单酶水解。工程菌作为选做拓展。</p>
    <div class="intro-feature-stack">
      <div class="intro-assembly" data-intro-assembly>
        <div class="intro-assembly-copy">
          <span class="intro-assembly-label">你的实验记录</span>
          <h3>方案与结果，随本次实验保存</h3>
          <p>本次实验的方案、样品、检测与判断保存在同一条实验记录中；文献摘录仍可使用原来的笔记工具。</p>
          <span class="intro-dock-hint">进入实验后，可在结果页查看与导出记录</span>
        </div>
        <div class="intro-assembly-art"><img class="intro-report-sheet" :src="'./assets/intro/blank-report-first-page.png'" alt="空白实验报告第一页" draggable="false"><div class="intro-notebook-book" aria-hidden="true"><span class="intro-book-spine"></span><span class="intro-book-label">实验<br>笔记本</span><span class="intro-book-mark">＋</span></div></div>
      </div>
      <div class="intro-assistant-card">
        <div class="intro-assistant-copy">
          <span class="intro-assembly-label">你的实验搭档</span>
          <h3>文献阅读中的 AI 帮助</h3>
          <p>阅读研究时，可使用原有助手理解文献。实验台提供本次任务的具体操作提示与反应原理。</p>
          <span class="intro-dock-hint">阅读工具按需使用，不要求逐篇完成</span>
        </div>
        <div class="intro-assistant-art" aria-hidden="true"><svg :class="'icon '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-6 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" /></svg><span>AI</span></div>
      </div>
    </div>
  </section>
</template>
