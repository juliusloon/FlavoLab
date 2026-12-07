import type { GuideState } from '../teaching/steps.ts'
import type { TeachingSceneAdapter } from '../scene/guidedScene.ts'
import { studentRejection } from './language.ts'

/** 这里全部是可丢弃的UI状态；不访问Store，也不派发。 */
export function createGuideController(options: {
  shell: HTMLElement
  viewport: HTMLElement
  scene: Partial<TeachingSceneAdapter>
  continue?(): void
  locate(): void
  expandTools(): void
}) {
  const { shell, viewport, scene } = options
  const abort = new AbortController()
  const motion = matchMedia('(prefers-reduced-motion:reduce)')
  const bubble = document.createElement('aside')
  const error = document.createElement('aside')
  const tour = document.createElement('aside')
  bubble.className = 'teaching-bubble'
  bubble.setAttribute('role', 'note')
  bubble.hidden = true
  const badge = document.createElement('span')
  const copy = document.createElement('p')
  const caption = document.createElement('small')
  badge.className = 'teaching-bubble-number'
  bubble.append(badge, copy, caption)
  viewport.append(bubble)
  error.className = 'teaching-rejection'
  error.setAttribute('role', 'alert')
  error.hidden = true
  const lines = ['现状', '原因', '下一步'].map(label => {
    const p = document.createElement('p')
    const strong = document.createElement('strong')
    const span = document.createElement('span')
    strong.textContent = label + '：'
    p.append(strong, span)
    error.append(p)
    return span
  })
  const repair = document.createElement('button')
  const dismiss = document.createElement('button')
  repair.type = dismiss.type = 'button'
  repair.textContent = '去完成当前步骤'
  dismiss.textContent = '关闭提示'
  error.append(repair, dismiss)
  shell.append(error)
  tour.className = 'teaching-tour'
  tour.setAttribute('role', 'region')
  tour.setAttribute('aria-label', '操作台使用说明')
  tour.hidden = true
  const tourText = document.createElement('p')
  const next = document.createElement('button')
  const skip = document.createElement('button')
  next.type = skip.type = 'button'
  next.textContent = '继续讲解'
  skip.textContent = '跳过讲解'
  tour.append(tourText, next, skip)
  viewport.append(tour)
  let guide: GuideState | null = null
  let enabled = false
  let deviceCaption = ''
  let activity = ''
  let disposed = false
  let tourIndex = -1
  let seen = false
  const targets = ['#scene-viewport', '[data-guide-steps]', '[data-guide-task]']
  const explanations = [
    '实验台：在这里点选器材，按指引吸液、排液和使用设备。',
    '步骤条：查看当前步骤与已提交记录；回看不会重复执行实验。',
    '任务卡：阅读当前动作，也可用文字按钮完成与模型相同的操作。',
  ]
  try { seen = sessionStorage.getItem('lab-teaching-tour-v1') === 'seen' } catch {}
  function clearTourTarget() {
    for (const selector of targets) shell.querySelector(selector)?.classList.remove('teaching-tour-target')
  }
  function visual() {
    if (!guide) return
    const on = enabled && guide.enabled && tourIndex < 0
    scene.setTeachingGuide?.({
      enabled: on,
      stepKey: (guide.context?.runId ?? '') + '|' + (guide.context?.groupId ?? '') + '|' +
        guide.currentStepId + '|' + guide.currentSmallStepId + '|' + guide.goalEntityId,
      targetId: guide.goalEntityId, stepId: guide.currentStepId, smallStepId: guide.currentSmallStepId,
      recommendedLotIds: guide.addition?.candidates.map(l => l.id) ?? [], reducedMotion: motion.matches,
    })
    bubble.hidden = !on
    badge.textContent = String(Math.max(1, guide.steps.findIndex(s => s.id === guide!.currentStepId) + 1))
    copy.textContent = (activity || guide.instruction).split(/[；;]/)[0]
    const viewLabel = scene.getCurrentView?.().label
    caption.textContent = (viewLabel ? viewLabel + ' · ' : '') + deviceCaption
  }
  function showTour() {
    clearTourTarget()
    tour.hidden = tourIndex < 0
    if (tourIndex < 0) {
      visual()
      return
    }
    if (tourIndex === 1) options.expandTools()
    shell.querySelector(targets[tourIndex])?.classList.add('teaching-tour-target')
    tourText.textContent = explanations[tourIndex]
    next.textContent = tourIndex === 2 ? '开始操作' : '继续讲解'
    visual()
    position()
  }
  function finishTour() {
    seen = true
    tourIndex = -1
    try { sessionStorage.setItem('lab-teaching-tour-v1', 'seen') } catch {}
    showTour()
  }
  next.addEventListener('click', () => {
    if (tourIndex >= 2) finishTour()
    else {
      tourIndex++
      showTour()
    }
  }, { signal: abort.signal })
  skip.addEventListener('click', finishTour, { signal: abort.signal })
  repair.addEventListener('click', () => {
    error.hidden = true
    if (options.continue) options.continue()
    else options.locate()
  }, { signal: abort.signal })
  dismiss.addEventListener('click', () => { error.hidden = true }, { signal: abort.signal })
  motion.addEventListener('change', visual, { signal: abort.signal })
  function position() {
    if (disposed) return
    const width = Math.min(250, Math.max(0, viewport.clientWidth * 0.92))
    bubble.style.maxWidth = width + 'px'
    tour.style.maxWidth = width + 'px'
  }
  return {
    sync(nextGuide: GuideState, on: boolean, captionText = '') {
      guide = nextGuide
      enabled = on
      deviceCaption = captionText
      if (!enabled && tourIndex >= 0) {
        tourIndex = -1
        clearTourTarget()
        tour.hidden = true
      }
      if (enabled && guide.enabled && !seen && tourIndex < 0) {
        tourIndex = 0
        showTour()
      }
      visual()
      position()
    },
    position,
    setActivity(text: string) {
      activity = text
      visual()
      position()
    },
    reject(message: string, ruleId?: string) {
      const text = studentRejection(message, ruleId, guide?.instruction ?? '请先查看当前任务并定位器材。')
      lines[0].textContent = text.situation
      lines[1].textContent = text.reason
      lines[2].textContent = text.next
      error.hidden = false
    },
    dismiss() { error.hidden = true },
    isTourActive: () => tourIndex >= 0,
    dispose() {
      if (disposed) return
      disposed = true
      abort.abort()
      clearTourTarget()
      scene.setTeachingGuide?.({ enabled: false, stepKey: 'disposed', targetId: null, reducedMotion: true })
      bubble.remove()
      error.remove()
      tour.remove()
    },
  }
}
