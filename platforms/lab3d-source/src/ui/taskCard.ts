import { taskSentence } from './practicalHudModel.ts'
import { volumeControlModel } from '../interaction/volumeControl.ts'
import { renderVolumeInput } from './volumeInput.ts'
import { renderChoreographyControls, type ChoreographyControls } from './choreographyControls.ts'
import type { FrontChecklistItem } from '../teaching/frontChecklist.ts'
import { prerequisiteTarget } from '../teaching/frontChecklist.ts'
import type { PresentedControl } from '../interaction/presentationPort.ts'
import { analysisReviewLabel, presentedControlLabel, guideVolumeText, guideDisabledReason, manualText, guideCopy } from './language.ts'
import type { GuideState } from '../teaching/steps.ts'
import { escapeHtml as escape } from './practicalPanels.ts'

interface TaskCardOptions {
  groupLabel: string
  teachingPlan: boolean
  controls?: readonly PresentedControl[]
  feedbackText?: string
  frontPhase?: boolean
  tipAttached?: boolean
  statusText?: string
  checklist?: FrontChecklistItem[]
  automation?: ChoreographyControls
  viewLabel?: string
  objectLabel?: string
}
const value = (v: number | null | undefined) => v == null || !Number.isFinite(v) ? '待确认' : guideVolumeText(v)
const copy = (text: string) => manualText(text).replace(/undefined|null|—(?:（未知）)?/g, '待确认')
/** 仅对既有动作做只读组织，不在此判定可用性与完成。 */
export function renderTaskCard(guide: GuideState, options: TaskCardOptions): string {
  const action = guide.primaryAction
  const addition = guide.addition
  const a = options.automation
  const busy = a?.busy ?? false
  const automatic = a?.state.mode === 'auto'
  const dosing = !!addition?.enrolled && ['choose', 'volume', 'retrieve', 'aspirate', 'dispense'].includes(guide.currentSmallStepId ?? '')
  const checklist = options.checklist ?? []
  const step = Math.max(1, guide.steps.findIndex(s => s.id === guide.currentStepId) + 1)
  const controls = options.controls ?? []
  const task = taskSentence(guide, options.groupLabel)
  const state = dosing && addition
    ? '<div class="guide-dose guide-state-line" aria-label="当前移液状态">' +
      '<strong class="guide-reagent-name">' + escape(addition.reagentName) + '</strong>' +
      renderVolumeInput(volumeControlModel({
        value: addition.pending ? addition.pendingVolumeUl : addition.volumeUl,
        presets: addition.presets, remaining: addition.plannedRemainingUl,
        suggested: addition.suggestedVolumeUl, pending: addition.pending,
        enabled: addition.enrolled && !busy,
      }), 'task', (guide.context?.runId ?? '') + '|' + (guide.context?.groupId ?? '') + '|' + addition.lotId, { label: '拟操作体积' }) +
      (addition.volumeUl === null ? '<span class="state-chip">尚未选择量程</span>' : '') +
      (addition.pending ? '<span class="state-chip">已吸 ' + escape(value(addition.pendingVolumeUl)) + ' · 待排液</span>' : '') +
      '<span class="state-chip" data-actual-added>实际已加入 ' + escape(value(addition.addedFromLotUl)) +
      ' · 总量 ' + escape(value(addition.containerVolumeUl)) + ' ／ 目标 ' + escape(value(addition.targetVolumeUl)) + '</span>' +
      '<small class="guide-source-kind">' + escape(addition.sourceLabel) + '</small>' +
      (addition.suggestedVolumeUl !== null
        ? '<small data-suggested-volume="' + addition.suggestedVolumeUl + '">建议本次档位：' + escape(value(addition.suggestedVolumeUl)) + '</small>' : '') +
      '</div>'
    : '<div class="guide-state-line">' +
      (options.objectLabel ? '<span class="state-chip">' + escape(options.objectLabel) + '</span>' : '') + '</div>'
  let primaryButton = ''
  if (busy) {
    primaryButton = '<button type="button" class="guide-primary" data-auto-stop>' +
      (a?.state.status === 'demo' ? '停止演示' : '停止后续动作') + '</button>'
  } else if (automatic) {
    primaryButton = '<button type="button" class="guide-primary" data-auto-run ' + (a?.blockedReason ? 'disabled' : '') +
      ' title="' + escape(a?.blockedReason ?? '按当前任务完成一次合法操作') + '">自动完成本次操作</button>'
  } else if (action) {
    primaryButton = '<button type="button" class="guide-primary" data-guide-action="' + escape(action.id) +
      '" data-coarse-action="' + escape(action.actionId) + '" ' + (action.enabled ? '' : 'disabled ') +
      'title="' + escape(guideDisabledReason(action.disabledReason ?? action.label)) + '">' + escape(copy(action.label)) + '</button>'
  }
  return '<header class="guide-card-status guide-eyebrow"><span>第 ' + step + ' 步 · ' + escape(options.groupLabel) +
    ' · 已完成 ' + guide.completedCount + '/' + guide.steps.length + ' 步</span><span data-current-view>' +
    escape(options.viewLabel ?? '本路线全景') + '</span></header>' +
    '<div class="guide-task-copy"><h2 id="guide-task-title" title="' + escape(guide.title) + '">' + escape(copy(task.instruction)) +
    '</h2><p class="guide-success-cue">' + escape(copy(task.success)) + '</p></div>' +
    '<div class="guide-task-controls" data-primary-zone>' +
    primaryButton +
    (addition?.canDiscard ? '<button type="button" class="guide-secondary" data-guide-discard>弃液</button>' : '') +
    (guide.goalEntityId ? '<button type="button" class="guide-secondary" data-guide-locate aria-label="前往当前操作位">⌖ 去操作</button>' : '') +
    (automatic && !busy && a?.blockedReason ? '<small class="guide-unavailable">' + escape(a.blockedReason) + '</small>' : '') +
    (!busy && !automatic && action && !action.enabled
      ? '<small class="guide-unavailable" role="note">' + escape(guideDisabledReason(action.disabledReason ?? guideCopy.incomplete)) + '</small>' : '') +
    (dosing && !options.tipAttached
      ? '<small class="guide-tip-reminder" role="note">请先准备洁净枪头或加液耗材，再取液（教学示意）。</small>' : '') + '</div>' +
    '<div data-feedback-slot></div>' +
    (guide.analysisStates?.length
      ? '<p class="guide-analysis-status" aria-label="必需样品分析状态">' + guide.analysisStates.map((a, i) =>
        '样品 ' + (i + 1) + '：' + escape(analysisReviewLabel(a.status)) + (a.sourceKind === 'teaching_fixture' ? '（教学数据）' : '') +
        ' · 原反应回算' + (a.canBackCalculateReaction ? '有依据' : '依据待补')).join('；') + '</p>' : '') +
    '<div class="guide-state-wrap">' + state +
    (options.statusText && (!dosing || /非实测|非传感器实测/.test(options.statusText))
      ? '<small class="state-chip guide-device-status" data-device-status>' + escape(copy(options.statusText)) + '</small>' : '') +
    '</div>' +
    (checklist.length > 1
      ? '<details class="guide-subchecklist" data-fold="checklist"><summary>本步试剂 ' + checklist.filter(i => i.done).length + '/' +
        checklist.length + ' 已加 · 展开清单</summary><ul class="front-checklist" aria-label="本步试剂清单">' +
        checklist.map(item =>
          '<li data-current="' + item.current + '"><button type="button" data-guide-source="' +
          escape(item.entityId.replace(/^reagent:/, '')) + '" ' + (addition?.pending ? 'disabled' : '') +
          ' aria-label="定位' + escape(item.label) + '"><span>' + (item.done ? '✓ 已加' : '○ 待加') + ' ' + escape(item.label) +
          '</span><small>' + escape(item.source) + ' · 计划 ' + escape(value(item.plannedUl)) +
          ' · 已加 ' + escape(value(item.addedUl)) + ' · 定位</small></button></li>').join('') +
        '</ul></details>' : '') +
    '<div class="guide-advanced">' +
    (a
      ? '<details class="guide-automation" data-fold="automation"><summary>操作辅助</summary><div data-guide-mode-slot>' +
        renderChoreographyControls(a) + '</div></details>'
      : '<div data-guide-mode-slot></div>') +
    '<details class="guide-basis guide-missing" data-fold="basis"><summary>' +
    (guide.missing.length ? '<span class="missing-dot" role="img" aria-label="有待完成事项"></span>' : '') +
    '详情与依据' + (guide.missing.length ? ' · ' + guide.missing.length + ' 项待完成' : '') + '</summary>' +
    '<div class="guide-detail-body"><p>' + escape(options.teachingPlan ? guideCopy.planTeaching : guideCopy.planReference) +
    '</p><p>' + escape(copy(guide.preparationNote)) + '</p>' +
    (dosing && addition
      ? '<p>' + escape(addition.sourceLabel) + ' · 本批次已加 ' + escape(value(addition.addedFromLotUl)) +
        ' · 计划还需 ' + escape(value(addition.plannedRemainingUl)) + '</p><p>' + escape(copy(addition.doseReason)) + '</p>' : '') +
    (guide.missing.length
      ? '<ul>' + guide.missing.map(m =>
        '<li>' + escape(guideDisabledReason(m)) +
        (options.frontPhase
          ? ' <button type="button" data-repair-entity="' + escape(prerequisiteTarget(m, guide.goalEntityId)) + '">定位</button>' : '') +
        '</li>').join('') + '</ul>'
      : '<p>当前无额外待完成事项。</p>') + '</div></details>' +
    (controls.length
      ? '<details class="guide-equivalent-controls" data-fold="controls"><summary>文字操作（兜底）</summary><div>' +
        controls.map(control =>
          '<span title="' + escape(guideDisabledReason(control.reason ?? control.label)) + '"><button type="button" data-presented-control="' +
          escape(control.id) + '" ' + (control.enabled ? '' : 'disabled ') + '>' + escape(presentedControlLabel(control.id, control.label)) + '</button>' +
          (!control.enabled ? '<small class="guide-control-reason">' + escape(guideDisabledReason(control.reason)) + '</small>' : '') +
          '</span>').join('') + '</div></details>' : '') + '</div>'
}
