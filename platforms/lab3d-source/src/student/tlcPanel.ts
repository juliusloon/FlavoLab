import type { RouteSession } from './types.ts'
import { physical } from './direct.ts'
export function renderTlcPanel(s: RouteSession): string {
  const stage = Math.min(4, physical(s).cursor), labels = ['核对编号', '分别点样', '展开', '干燥／显色', '比较并记录']
  const notes = [
  '本环节比较芦丁、异槲皮苷对照与 0、60、240 min 样品。TLC 与 HPLC 使用同编号样品的不同分析份。',
  '分别用洁净点样工具取各分析份，在基线上轻触形成小点，干燥后再展开。此处以按钮演示，不改变进样瓶液量。',
  '点样基线高于初始溶剂液面。展开时溶剂前沿上升，组分因迁移差异分离。',
  '展开后标记溶剂前沿并干燥，按方法显色。此处的显色处理与样品加热终止是两种操作。',
  '比较标准品与样品通道，获得初步定性线索。迁移位置相近不能单独确认身份；本图无实测斑点、Rf 或定量信息。'
  ]
  const svg = '<svg viewBox="0 0 330 176" role="img" aria-label="TLC 分阶段原理示意，无实测斑点"><rect x="8" y="10" width="314" height="134" rx="5" fill="#f6f0dd" stroke="#9caa9d"/><path d="M16 126H314" stroke="#748476" stroke-dasharray="4 3"/>'+(['芦丁','异槲皮苷','0 min','60 min','240 min']).map((name,i)=>'<text x="'+(36+i*64)+'" y="164" text-anchor="middle" font-size="10" fill="#32544a">'+name+'</text>'+(stage>=2?'<circle cx="'+(36+i*64)+'" cy="126" r="3" fill="#526e62"/>':'')+(stage>=4?'<rect x="'+(24+i*64)+'" y="48" width="24" height="57" rx="7" fill="#aac3ba" opacity=".4"/><text x="'+(36+i*64)+'" y="79" text-anchor="middle" font-size="9" fill="#456459">待测</text>':'')).join('')+(stage>=3?'<path class="tlc-front" d="M16 32H314" stroke="#3895b4" stroke-width="2"/><text x="20" y="25" font-size="9" fill="#397183">溶剂前沿示意</text>':'')+'</svg>'
  return '<h2>TLC · 初步定性对照</h2><p class="tlc-disclaimer">原理示意，非实测结果</p><ol class="tlc-stages">'+labels.map((n,i)=>'<li class="'+(i===stage?'current':i<stage?'done':'')+'">'+n+'</li>').join('')+'</ol>'+svg+'<p>'+notes[stage]+'</p><p class="method-note">分析份体积未给定，不编造分样量或回收率。HPLC 分析份保留用于后续过滤和检测。</p>'
}
