import { guideStepStatusLabel } from './language.ts'
import type { GuideState } from '../teaching/steps.ts'
import { escapeHtml as escape } from './practicalPanels.ts'

/** 只读导航：选中已完成步骤仅选中其对应器材。 */
export function renderStepTimeline(guide: GuideState): string {
  if (!guide.enabled) return '<p class="guide-note">开始练习后显示当前组的操作步骤。</p>'
  return '<ol class="guide-steps" aria-label="当前组实验步骤">' + guide.steps.map((step, index) => {
    const status = step.status === 'locked' ? '先完成上一步' : guideStepStatusLabel(step.status)
    let marker: string | number = index + 1
    if (step.status === 'complete') marker = '✓'
    else if (step.status === 'skipped') marker = '—'
    return '<li data-guide-status="' + step.status + '"><button type="button" data-guide-step="' + escape(step.id) + '" ' +
      (step.status === 'locked' ? 'disabled ' : '') + (step.status === 'current' ? 'aria-current="step" ' : '') +
      'title="' + escape(status) + '"><span class="guide-step-number" aria-hidden="true">' + marker +
      '</span><span>' + escape(step.title) + '<small>' + escape(status) + '</small></span></button></li>'
  }).join('') + '</ol>'
}
