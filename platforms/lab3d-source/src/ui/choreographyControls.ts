import type { PlaybackSnapshot } from '../interaction/operationOrchestrator.ts'
import { escapeHtml as escape } from './practicalPanels.ts'
export interface ChoreographyControls {
  state: PlaybackSnapshot
  busy: boolean
  blockedReason: string | null
}
export function renderChoreographyControls({ state, busy }: ChoreographyControls) {
  let status = ''
  if (busy) {
    status = '<small data-playback-status>' + escape(state.label) + ' · ' +
      Math.min(state.index + 1, state.total) + '/' + state.total +
      (state.status === 'waiting' ? ' · 等待处理计时' : '') + '</small>'
  } else if (state.message) {
    status = '<small data-playback-status>' + escape(state.message) + '</small>'
  }
  return '<div class="choreography-modes" role="group" aria-label="操作模式">' +
    (['manual', 'auto'] as const).map(mode =>
      '<button type="button" data-operation-mode="' + mode + '" aria-pressed="' + (state.mode === mode) + '">' +
      (mode === 'manual' ? '手动操作' : '自动辅助') + '</button>').join('') +
    '<button type="button" data-action-demo ' + (busy ? 'disabled' : '') + '>▶ 演示动作（不计账）</button></div>' +
    '<div class="choreography-speed" role="group" aria-label="动画速度">' +
    ([1, 2] as const).map(speed =>
      '<button type="button" data-action-speed="' + speed + '" aria-pressed="' + (state.speed === speed) + '">' +
      speed + '×</button>').join('') + '<small>仅动画</small></div>' +
    status
}
