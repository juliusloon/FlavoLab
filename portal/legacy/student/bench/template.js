// Trusted view fragments come from the existing learning/plan renderers.
// Layout belongs to bench-workspace.css; instrument widgets to bench.css.
export function benchTemplate({heading, lesson, plan, actions}) {
  return `
    <section class="bench-column" aria-label="实验操作台">
      ${heading}
      <div class="scene-wrap">
        <svg id="lab-scene" viewBox="0 0 1120 710" role="group" aria-label="可交互实验台场景"></svg>
        <div id="bench-feedback" role="status" aria-live="polite" hidden></div>
        <div class="scene-watermark">器材为示意 · 液面不代表反应产量</div>
      </div>
      <div class="bench-status">
        <div><span class="status-key">当前容器</span><strong id="vessel-status"></strong></div>
        <div><span class="status-key">实验时间</span><strong id="clock-status">尚未启动</strong></div>
        <div><span class="status-key">样品</span><strong id="sample-status">尚未建立</strong></div>
      </div>
    </section>
    <aside class="inspector fg-panel" aria-label="实验操作与思考">
      <nav class="panel-tabs" aria-label="右侧面板">
        <button type="button" data-panel="equipment" aria-pressed="true">器材操作</button>
        <button type="button" data-panel="learning" aria-pressed="false">任务思考</button>
        <button type="button" data-panel="plan" aria-pressed="false">实验方案</button>
      </nav>
      <div class="bench-inspector-body">
        <div class="next-action">
          <span id="next-number"></span>
          <div><strong id="next-title"></strong><p id="next-copy"></p></div>
          <button type="button" id="locate-next">定位器材 ↗</button>
        </div>
        <div class="bench-lesson" data-bench-panel="learning" hidden>${lesson}</div>
        <div class="bench-plan" data-bench-panel="plan" hidden>${plan}</div>
        <div class="equipment-panel" data-bench-panel="equipment">
          <div id="transfer-progress" aria-label="本次加样进度" hidden></div>
          <div id="inspector-content"></div>
        </div>
      </div>
      <footer class="bench-stage-footer">${actions}</footer>
    </aside>
    <dialog id="bench-drawer" aria-labelledby="bench-drawer-title">
      <div class="dialog-heading">
        <h2 id="bench-drawer-title"></h2>
        <button type="button" class="close-button" data-command="close-drawer" aria-label="关闭方法说明">×</button>
      </div>
      <div id="bench-drawer-body"></div>
    </dialog>
    <div id="drag-ghost" aria-hidden="true" hidden>反应容器</div>`;
}
