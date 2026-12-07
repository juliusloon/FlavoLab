import { h, nextTick, reactive, render } from 'vue';
import NotebookLayout from './NotebookLayout.vue';
import GuidedNotebook from './GuidedNotebook.vue';

// 容器仅投影当前 run；打开页面永远不会完成某个任务。
export function mountPaperNotebook({
  dialog, launcher, content, getRun, onNote, onRead, renderReport, onReportRender,
  savePaperExcerpt, updatePlanInput, literatureCatalog, exportReport, printReport,
  submitNotebookReport, notebookToFinal, startPaperExperiment, askPaperHint,
  reviewPaperExcerpt, summarizePaperEvidence
}) {
  const papers = content.routes.map(route => ({
    route,
    ...content.learning.paper_digests.papers[route.source_id],
    id: route.source_id,
    source: content.sources.find(s => s.source_id === route.source_id)
  }));
  const tabState = reactive({ selected: 'report', open: false, revision: 0, comparison: 'all', workPaper: null, workRevision: 0 });
  let runId = null;
  function build() {
    render(null, dialog);
    render(h(NotebookLayout, {
      papers, content, state: tabState, run: getRun(), saveNote: onNote,
      saveExcerpt: savePaperExcerpt, updateField: updatePlanInput, catalog: literatureCatalog,
      onSelect: select, onClose: () => dialog.close(), onOpenTab: open, onToFinal: notebookToFinal,
      onPaperStart: startPaperExperiment, onPaperHint: askPaperHint, onPaperReview: reviewPaperExcerpt,
      onSummarize: summarizePaperEvidence
    }), dialog);
    runId = getRun().id;
  }
  function refresh() {
    if (!dialog.open) return;
    if (runId !== getRun().id) {
      build();
      select('report');
      return;
    }
    if (tabState.selected !== 'report') {
      const p = papers.find(p => p.id === tabState.selected);
      if (p) {
        tabState.workPaper = p.id;
        tabState.workRevision++;
      }
      return;
    }
    const host = dialog.querySelector('#notebook-page-report'), scroll = host.scrollTop;
    const paneScroll = [...host.querySelectorAll('[data-nb-scroll]')].map(el => [el.dataset.nbScroll, el.scrollTop]);
    const sections = [...host.querySelectorAll('details[id]')], opened = new Set(sections.filter(el => el.open).map(el => el.id));
    const search = host.querySelector('[data-nb-search]')?.value || '';
    const deviation = host.querySelector('#nb-deviation')?.value || '';
    const fingerprint = getRun().notebook.finalSubmission?.fingerprint || '';
    const manualDraft = host.dataset.reportFingerprint === fingerprint ? [...host.querySelectorAll('#nb-manual [name]')].map(el => [el.name, el.value]) : [];
    if (getRun().scoringVersion === 'notebook-100-v1' && getRun().journeyVersion === 1 && getRun().notebook.guidedReading) {
      if (!host._vnode) host.replaceChildren();
      render(h(GuidedNotebook, { run: { ...getRun() }, content, updateField: updatePlanInput, onExportReport: exportReport, onPrint: printReport, onSubmit: submitNotebookReport, onToFinal: notebookToFinal, onOpenTab: open }), host);
    } else {
      if (host._vnode) render(null, host);
      host.innerHTML = renderReport();
    }
    host.dataset.reportFingerprint = fingerprint;
    for (const [name, value] of manualDraft) {
      const el = host.querySelector('#nb-manual')?.elements.namedItem(name);
      if (el) el.value = value;
    }
    if (sections.length) for (const el of host.querySelectorAll('details[id]')) el.open = opened.has(el.id);
    const searchInput = host.querySelector('[data-nb-search]');
    if (searchInput) {
      searchInput.value = search;
      for (const el of host.querySelectorAll('details.nb-section')) el.hidden = !el.textContent.toLowerCase().includes(search.toLowerCase());
    }
    const reason = host.querySelector('#nb-deviation');
    if (reason) reason.value = deviation;
    onReportRender?.(host);
    for (const [pane, top] of paneScroll) {
      const el = host.querySelector(`[data-nb-scroll="${pane}"]`);
      if (el) el.scrollTop = top;
    }
    host.scrollTop = scroll;
  }
  function select(id, focus = false) {
    if (!['report', 'compare', ...papers.map(p => p.id)].includes(id)) id = 'report';
    tabState.selected = id;
    tabState.revision++;
    for (const tab of dialog.querySelectorAll('[data-notebook-tab]')) {
      const active = tab.dataset.notebookTab === id;
      if (active && focus) tab.focus();
    }
    if (id === 'report') nextTick(() => { if (dialog.open && tabState.selected === 'report') refresh(); });
    else if (id !== 'compare') {
      refresh();
      onRead(id);
    }
  }
  function open(id) {
    if (runId !== getRun().id || !dialog.children.length) {
      tabState.selected = 'report';
      tabState.comparison = 'all';
      build();
    }
    if (!dialog.open) dialog.showModal();
    select(id || 'report');
    tabState.open = true;
    launcher.setAttribute('aria-expanded', 'true');
  }
  dialog.addEventListener('close', () => {
    launcher.setAttribute('aria-expanded', 'false');
    tabState.open = false;
  });
  dialog.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-notebook-close')) dialog.close();
    else if (button.dataset.notebookTab) select(button.dataset.notebookTab);
    else if (button.dataset.notebook) select(button.dataset.notebook);
    else return; // 报告控件由应用的委托监听器处理。
    event.stopPropagation();
  });
  dialog.addEventListener('keydown', event => {
    const tab = event.target.closest('[role="tab"]');
    if (!tab) return;
    const tabs = [...dialog.querySelectorAll('[role="tab"]')], index = tabs.indexOf(tab);
    const target = { ArrowDown: (index + 1) % tabs.length, ArrowUp: (index + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
    if (target !== undefined) {
      event.preventDefault();
      select(tabs[target].dataset.notebookTab, true);
    }
  });
  launcher.addEventListener('click', () => open('report'));
  return { open, refresh, close: () => dialog.close() };
}
