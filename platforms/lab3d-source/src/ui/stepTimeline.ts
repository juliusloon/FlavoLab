import { guideStepStatusLabel } from './language.ts'
import type { GuideState } from '../teaching/steps.ts'
import { escapeHtml as escape } from './practicalPanels.ts'

/** Read-only navigation: selecting a completed step only selects its apparatus. */
export function renderStepTimeline(guide: GuideState): string {
  if (!guide.enabled) return '<p class="guide-note">开始练习后显示当前组的操作步骤。</p>'
  return '<ol class="guide-steps" aria-label="当前组实验步骤">' + guide.steps.map((step, index) => {
    const status = step.status==='locked'?'先完成上一步':guideStepStatusLabel(step.status)
    return '<li data-guide-status="' + step.status + '"><button type="button" data-guide-step="' + escape(step.id) + '" ' +
      (step.status === 'locked' ? 'disabled ' : '') + (step.status === 'current' ? 'aria-current="step" ' : '') +
      'title="' + escape(status) + '"><span class="guide-step-number" aria-hidden="true">' + (step.status === 'complete' ? '✓' : step.status === 'skipped' ? '—' : index + 1) +
      '</span><span>' + escape(step.title) + '<small>' + escape(status) + '</small></span></button></li>'
  }).join('') + '</ol>'
}
