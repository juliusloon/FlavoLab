<script setup>
</script>

<template>
  <dialog id="settings-dialog" aria-labelledby="settings-title">
    <header class="dialog-heading">
      <div><span class="settings-kicker">PREFERENCES</span>
        <h2 id="settings-title">实验空间设置</h2>
        <p>调整阅读体验，管理实验空间工具。</p>
      </div><button class="close-button" type="button" data-close-dialog aria-label="关闭设置">×</button>
    </header>
    <div class="settings-groups">
      <section class="settings-group">
        <h3>显示与体验</h3>
        <label class="setting-row" for="reduce-motion"><span><strong>减少动态效果</strong><small>减少引导动画，直接查看页面内容。</small></span><input type="checkbox" id="reduce-motion" role="switch"></label>
        <div class="setting-row"><span><strong>回看案例导入</strong><small>重新浏览目标分子、合成难点和现行制备路线。</small></span><button class="button secondary" data-action="replay-intro">重新查看</button></div>
      </section>
      <section class="settings-group">
        <h3>开发与预览</h3>
        <label class="setting-row" for="developer-mode"><span><strong>开发模式</strong><small>仅开放阶段预览；文献审核及提交仍受限，本次预览不保存。</small></span><input type="checkbox" id="developer-mode" role="switch"></label>
      </section>
      <details class="settings-group settings-details">
        <summary>更多工具</summary>
        <nav class="fg-developer-links" aria-label="开发者模式页面">
          <a href="#/experiments?view=retro" data-close-dialog>逆合成演练</a>
          <a href="#/experiments?view=history" data-close-dialog>实验记录</a>
        </nav>
      </details>
      <details class="settings-group settings-details fg-evidence-info">
        <summary>资料与来源</summary>
        <p>机器反馈不等于实验观测；请查阅来源与使用范围。</p>
        <div class="actions"><a href="#/experiments?view=literature" data-close-dialog>文献与方法资料</a></div>
      </details>
    </div>
  </dialog>
</template>
