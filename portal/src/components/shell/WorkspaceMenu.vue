<script setup>
import { icon } from '@lab/ui.js'
</script>

<template>
  <div id="workspace-menu" class="workspace-menu" popover="auto" role="menu" aria-label="实验空间操作">
    <a role="menuitem" href="#/experiments"><span v-html="icon('plus')"></span>选择实验任务</a>
    <a role="menuitem" id="nav-records" data-site-page="records" href="./index.html#/experiments?view=history"><span v-html="icon('history')"></span>实验记录</a>
    <button type="button" role="menuitem" id="settings-button" aria-haspopup="dialog" aria-controls="settings-dialog"><span v-html="icon('sliders')"></span>设置</button>
    <p id="save-status" role="status">准备实验空间…</p>
  </div>
</template>
