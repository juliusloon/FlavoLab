<script setup>
import { icon } from '@lab/ui.js'
import { dock } from '../../stores/dock.js'

function openSettings() { document.querySelector('#settings-dialog')?.showModal() }
</script>

<template>
  <footer data-site-controls class="fg-site-controls" aria-label="实验空间">
    <a class="brand workspace-brand" id="nav-home" data-site-page="home" href="#/home" aria-label="FlavoGlycoLab 实验总览" aria-current="page"><svg viewBox="0 0 36 36" aria-hidden="true"><path d="m18 3 13 7v16l-13 7L5 26V10Z" /><path d="m18 10 7 4v8l-7 4-7-4v-8Z" /></svg><span class="brand-name">Flavo<b>Glyco</b>Lab</span></a>
    <button type="button" id="workspace-more" class="workspace-more" popovertarget="workspace-menu" aria-label="更多" aria-haspopup="menu" aria-expanded="false" aria-controls="workspace-menu"><svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></svg></button>
    <button v-if="dock.courseShell" type="button" class="workspace-settings workspace-more" aria-label="设置"
      title="设置" aria-haspopup="dialog" aria-controls="settings-dialog" @click="openSettings"><span v-html="icon('sliders')"></span></button>
    <button type="button" id="workspace-collapse" class="workspace-collapse" data-toggle-sidebar="bottom" aria-label="收起侧栏" title="收起侧栏"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4v16M15 6l-6 6 6 6" /></svg></button>
  </footer>
</template>
