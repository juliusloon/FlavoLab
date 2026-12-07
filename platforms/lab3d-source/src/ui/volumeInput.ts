import type { VolumeControlModel } from '../interaction/volumeControl.ts'
import { escapeHtml as escape } from './practicalPanels.ts'
export function renderVolumeInput(model: VolumeControlModel, location: 'task' | 'scene' | 'sample' | 'protocol', key: string, options: { label?: string; purpose?: 'sample' | 'reference' } = {}) {
  const disabled = model.disabled ? ' disabled' : ''
  const label = options.label ?? (location === 'scene' ? '移液器设定量' : '本次移液量')
  return '<div class="volume-editor" data-volume-editor="' + location + '" data-volume-purpose="' + (options.purpose ?? 'transfer') +
    '" data-volume-key="' + escape(key) + '"><label for="volume-' + location + '">' + escape(label) + '（μL）</label><div class="volume-input-row">' +
    '<button type="button" data-volume-step="-1" aria-label="减小到上一可用档位"' + disabled + '>−</button>' +
    '<input id="volume-' + location + '" data-volume-input="' + location + '" type="number" inputmode="decimal" step="any" ' +
    (model.min === null ? '' : 'min="' + model.min + '" max="' + model.max + '" ') +
    'value="' + (model.value ?? '') + '" placeholder="--" aria-describedby="volume-note-' + location + '"' + disabled + '>' +
    '<button type="button" data-volume-step="1" aria-label="增大到下一可用档位"' + disabled + '>+</button></div>' +
    (model.suggested === null ? '' : '<button type="button" data-volume-suggested="' + model.suggested + '"' + disabled + '>填入建议值 ' + model.suggested + ' μL</button>') +
    '<small id="volume-note-' + location + '" data-volume-note>' +
    escape(model.reason || (model.min === null ? '用量待确认' : '可用 ' + model.min + '–' + model.max + ' μL；输入后吸附至合法档位')) + '</small></div>'
}
