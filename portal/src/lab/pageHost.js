import { Fragment, h, render } from 'vue'
import RetroSourceCard from '../components/shell/RetroSourceCard.vue'
import LegacyCourseBridge from '../components/shell/LegacyCourseBridge.vue'

// TASK-124: 首屏必需页（home/course）保持 eager；其余页面按需分包，
// 由 preload() 在引擎启动时并行预加载。sync() 对已就绪页面保持同步渲染；
// 未就绪时返回 Promise，engine.render() 将后渲染钩子门控到挂载之后。
const eagerModules = import.meta.glob(['../pages/HomePage.vue', '../pages/CoursePage.vue'], { eager: true })
const lazyModules = import.meta.glob(['../pages/*Page.vue', '!../pages/HomePage.vue', '!../pages/CoursePage.vue'])
const nameOf = path => {
  const base = path.split('/').pop().replace(/Page\.vue$/, '')
  return base.charAt(0).toLowerCase() + base.slice(1)
}
const pages = Object.fromEntries(Object.entries(eagerModules).map(([path, module]) => [nameOf(path), module.default]))
const loaders = Object.fromEntries(Object.entries(lazyModules).map(([path, load]) => [nameOf(path), load]))

// The bridge mounts synchronously once the page module is ready.
// Home, records, and papers keep their instances across updates; other pages
// keep their old replacement semantics until their setup values are reactive.
let generation = 0
function mount(el, view, payload) {
  if (!el._vnode) el.replaceChildren()
  const { showRetro, ...props } = payload
  if (!showRetro) { delete props.onRetroPapers; delete props.onRetroExport }
  if (view !== 'papers' && view !== 'task') delete props.onPaperOpen
  if (view !== 'papers') delete props.onCompareTab
  if (view !== 'records') delete props.onSelectRecord
  if (view !== 'bench') { delete props.onBenchMount; delete props.onBenchUnmount; delete props.onBenchMode }
  if (view !== 'analysis') { delete props.onNotebookToFinal; delete props.onEvidenceSelect }
  if (view !== 'intro') { delete props.onIntroEnter; delete props.onIntroNext; delete props.onIntroAdvance; delete props.onBeginQuest; delete props.onRecordCase }
  if (!['intro', 'stage', 'routeSelect', 'papers', 'home'].includes(view)) delete props.onNotebookTab
  if (view !== 'home' && view !== 'records') delete props.onNewExperiment
  if (view !== 'home') { delete props.onHomeSettings; delete props.onResetMolecule }
  if (view !== 'records') { delete props.onExportJson; delete props.onExportMd; delete props.onWorkbench }
  if (view !== 'bench') delete props.onBenchContinue
  if (!['task', 'bench'].includes(view)) delete props.onCompare
  if (view !== 'practice') delete props.onUpgradeLegacy
  if (view !== 'home' && view !== 'task') delete props.onIdentitySelect
  if (view !== 'task') { delete props.onLearningSubmit; delete props.onLearningInput; delete props.onChooseRoute; delete props.onAskTaskTutor; delete props.onAcceptScore; delete props.onStageWorkspace }
  if (view !== 'locked' && view !== 'unknown') {
    delete props.blockedReason
    delete props.resume
  }
  const page = h(pages[view], { ...props, key: ['home', 'records', 'papers', 'course'].includes(view) ? view : `${view}:${++generation}` })
  const tree = showRetro
    ? h(Fragment, [h(RetroSourceCard, { run: payload.state.current, content: payload.content, onPapers: props.onRetroPapers, onExport: props.onRetroExport }), page])
    : page
  const legacyStudy = ['routeSelect','notebook','stage','task','bench','analysis','papers','records','practice'].includes(view)
  render(legacyStudy ? h(Fragment, [h(LegacyCourseBridge), tree]) : tree, el)
}
export const pageHost = {
  isExternal(view) { return Object.hasOwn(pages, view) || Object.hasOwn(loaders, view) },
  preload() {
    for (const [view, load] of Object.entries(loaders)) {
      if (pages[view]) continue
      load().then(module => { pages[view] ??= module.default }).catch(() => {})
    }
  },
  sync(el, view, payload) {
    const token = (el._fgPageToken = (el._fgPageToken || 0) + 1)
    if (!this.isExternal(view)) {
      render(null, el)
      return true
    }
    if (pages[view]) {
      mount(el, view, payload)
      return true
    }
    // 保留现有 DOM 直到新页面就绪，避免闪出空白；更新的 sync 会作废本次挂载。
    return loaders[view]().then(module => {
      pages[view] ??= module.default
      if (token !== el._fgPageToken) return false
      mount(el, view, payload)
      return true
    }).catch(error => {
      console.warn('页面加载失败', view, error)
      return false
    })
  },
}