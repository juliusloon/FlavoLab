// TASK-086 parity harness (test-only, not part of the shipped UI).
//
// Why this exists: in the current engine the full-page task view is not
// reachable through any live dispatch — render() nulls `activeTask` for
// notebook-100-v1 runs (engine.js:142), practice-100-v1 workbench renders the
// upgrade page (engine.js:161), and pageKey() only returns 'task' behind those
// same gates, so pageHost never receives the 'task' key from the seam. The
// only legacy caller of taskView() is the bench lesson for practice runs at
// stages 1-3. This harness boots the REAL engine on the REAL legacy shell (so
// document-level submit/input/change delegation is live and identical to
// /lab/), renders the legacy reference via the REAL taskView() function, and
// exposes __mountVue() which replaces #main-content through the REAL
// pageHost.sync('task', payload) — the same call the seam uses — re-applying
// the engine's post-render bindings both times. The test opens one page for
// the legacy reference and one for the Vue mount with the same seed/hash and
// compares DOM, #main-content screenshots and delegated interactions.
const main = document.querySelector('#main-content')

// The dev server cannot proxy /content and /api, so route the engine's two
// content fetches at the real files and stub the health check exactly like the
// Playwright route mock used in the other TASK-086 parity tests.
const rawFetch = window.fetch.bind(window)
window.fetch = (url, options) => {
  const target = String(url)
  if (target.includes('demo-content.json')) return rawFetch(new URL('../../../legacy/student/content/demo-content.json', import.meta.url).href, options)
  if (target.includes('literature-analysis.json')) return rawFetch(new URL('../../../legacy/student/content/literature-analysis.json', import.meta.url).href, options)
  if (target.includes('/api/health')) return Promise.resolve(new Response(JSON.stringify({ configured: false }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
  return rawFetch(url, options)
}

const activeTask = (location.hash.match(/^#\/task\/(0[1-9]|1[0-9]|2[0-4])$/) || [])[1] || '17'

const { loadContent } = await import('/src/services/content.js')
const { startLab } = await import('/src/lab/engine.js')
await startLab(await loadContent())
await new Promise(resolve => {
  // The shell ships a static <p class="loading"> placeholder; wait for the
  // engine's first real render (which also saves and sets the status line).
  const tick = () => (main.firstElementChild && !main.querySelector('p.loading') && document.querySelector('#save-status')?.textContent ? resolve() : setTimeout(tick, 50))
  tick()
})

const [{ taskView, bindTaskNarrative }, { bindInquiryTools }, { hydrate, STORAGE_KEY }, { isAdminPass }] = await Promise.all([
  import('@lab/views/inquiry.js'),
  import('@lab/views/inquiry-tools.js'),
  import('@lab/lab-state.js'),
  import('@lab/learning-state.js'),
])

const state = hydrate(localStorage.getItem(STORAGE_KEY))
const content = await (await window.fetch(new URL('../../../legacy/student/content/demo-content.json', import.meta.url).href)).json()
const run = state.current
const evalInfo = run.learning.entries[activeTask]?.eval ?? null

// The post-render tail render() applies to a taskView page (engine.js:202-215),
// mirrored here so both the reference and the Vue mount get identical treatment.
function bindTaskPage(vue = false) {
  bindInquiryTools(main, {
    onDraftNote(note) {
      const input = main.querySelector('.learning-form textarea[name=note]')
      if (input) { input.value = note; input.dispatchEvent(new Event('input', { bubbles: true })) }
      main.querySelector('.learning-feedback')?.remove()
      main.querySelector('.task-actions button[data-task],.task-actions button[data-action="stage-workspace"]')?.remove()
    },
  })
  if (!vue) bindTaskNarrative(main, activeTask)
  for (const el of main.querySelectorAll('textarea[minlength]')) {
    if (el.name === 'note' && el.form?.classList.contains('learning-form')) el.form.noValidate = isAdminPass(el.value)
    el.dataset.answerMin ??= el.getAttribute('minlength')
    el.minLength = isAdminPass(el.value) ? 0 : Number(el.dataset.answerMin)
    el.setCustomValidity('')
  }
}

// Legacy reference render through the real taskView(), then the Vue mount via
// the real pageHost. The test calls __mountVue after capturing the reference.
const { render } = await import('vue')
render(null, main)
main.innerHTML = taskView(run, content, activeTask, evalInfo)
bindTaskPage()
window.__legacyRendered = true

window.__mountVue = async () => {
  const { pageHost } = await import('/src/lab/pageHost.js')
  const { submitLearning, handleLearningInput, selectIdentity, chooseRoute, askTaskTutor, acceptScore, goStageWorkspace, comparePapers } = await import('/src/lab/engine.js')
  await pageHost.sync(main, 'task', {
    state,
    compareId: '',
    content,
    page: { kind: 'task', id: activeTask, path: `/task/${activeTask}` },
    activeTask,
    developerMode: false,
    selectedSample: '',
    literatureCatalog: null,
    introRetry: {},
    replayIntro: false,
    view: 'workbench',
    onLearningSubmit: submitLearning,
    onLearningInput: handleLearningInput,
    onIdentitySelect: selectIdentity,
    onChooseRoute: chooseRoute,
    onAskTaskTutor: askTaskTutor,
    onCompare: comparePapers,
    onAcceptScore: acceptScore,
    onStageWorkspace: goStageWorkspace,
  })
  bindTaskPage(true)
  window.__vueMounted = true
}
