<script setup>
defineProps({
  onHomeSettings: { type: Function, default: null },
  resume: { type: String, required: true },
})
</script>

<template>
  <div class="home-bottom"><section class="home-features"><h2>继续探索</h2><div class="home-feature-list"><article><div><h3>FlavoRetro 逆合成工作台</h3><p>按异槲皮苷结构搜索并检查候选及其来源。</p><a href="/retro/?course=isoquercitrin" target="_blank" rel="noopener noreferrer">打开逆合成工作台 ↗</a></div></article><article><div><h3>沉浸式 3D 实验室</h3><p>同源集成的三维实验台：拖拽器材、路线演练与课程模式；记录独立保存。</p><a href="./lab3d/">进入 3D 实验室 →</a></div></article><article><div><h3>当前实验</h3><p>继续本平台的文献、方案、器材演练与实验报告。</p><a :href="'#' + resume">返回实验 →</a></div></article></div></section><section class="home-utilities"><h2>其他功能</h2><div><a class="home-utility" href="#/records"><svg :class="'icon '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11a9 9 0 1 1 2.6 7.4M3 4v7h7M12 7v5l3 2"/></svg><span><strong>实验记录</strong><small>查看和导出记录</small></span></a><button class="home-utility" type="button" data-action="home-settings" aria-haspopup="dialog" aria-controls="settings-dialog" @click.stop="onHomeSettings && onHomeSettings()"><svg :class="'icon '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h7M15 5h5M4 12h2M10 12h10M4 19h10M18 19h2"/><circle cx="13" cy="5" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="19" r="2"/></svg><span><strong>设置</strong><small>调整实验空间</small></span></button></div></section></div>
</template>
