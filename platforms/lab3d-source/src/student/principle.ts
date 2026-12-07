import type { RouteId } from './types.ts'

const images: Record<string, { file: string; label: string; cid: number }> = {
  quercetin: { file: 'quercetin', label: '槲皮素', cid: 5280343 },
  isoquercitrin: { file: 'isoquercitrin', label: '异槲皮苷 · 槲皮素 3-O-β-D-葡萄糖苷', cid: 5280804 },
  rutin: { file: 'rutin', label: '芦丁', cid: 5280805 },
}
const explanations: Record<RouteId, { title: string; text: string; names: string[]; source: string }> = {
  'chem-synthesis': { title: '保护方式与产物鉴定', text: '从槲皮素的羟基分布出发。按当前方案暂时保护部分羟基，再进行糖基化、分离和脱保护。记录你的预测，用后续核磁参照判断接糖位置。', names: ['quercetin'], source: 'https://doi.org/10.1016/j.tet.2011.03.110' },
  'chem-acid': { title: '芦丁及两种水解产物', text: '对照各分子保留的糖基。异槲皮苷保留葡萄糖，槲皮素不含糖基。本页展示各结构，反应结果由本轮的两种产物得率判断。', names: ['rutin', 'isoquercitrin', 'quercetin'], source: 'https://academicjournals.org/journal/AJB/article-full-text-pdf/A85320B27141' },
  R1: { title: '双酶反应中的糖供体', text: 'AtUGT78D2 将 UDP-葡萄糖的葡萄糖基转给槲皮素，释放 UDP。GmSUS 利用蔗糖和 UDP 再生 UDP-葡萄糖，同时生成果糖。比较起始供体相同的组，判断再生酶的作用。', names: ['quercetin', 'isoquercitrin'], source: 'https://doi.org/10.1007/s10600-019-02712-9' },
  R3: { title: '细胞转化的底物与产物', text: '分别识别槲皮素和异槲皮苷。产物浓度和剩余底物由相应标准品辅助检测，结合本轮投料量比较结果。', names: ['quercetin', 'isoquercitrin'], source: 'https://doi.org/10.1186/s12934-024-02390-5' },
  R2: { title: '鼠李糖苷酶的底物与产物', text: '芦丁的末端鼠李糖经水解脱除后，葡萄糖仍保留在槲皮素上，形成异槲皮苷。观察本轮 60 min 和 240 min 样品中的目标糖苷，结合检测结果选择终点。', names: ['rutin', 'isoquercitrin'], source: 'https://doi.org/10.1007/s10529-015-1792-6' },
}
export function showReactionPrinciple(route: RouteId, planId?: string, intermediateIdentified = false) {
  const data = route === 'chem-synthesis' && planId === 'scheme-2002' ? { ...explanations[route], source: 'https://doi.org/10.1016/S0040-4039(02)01264-9' } : explanations[route]
  const dialog = document.createElement('dialog')
  dialog.className = 'reaction-principle'
  dialog.setAttribute('aria-label', data.title)
  const title = document.createElement('h2')
  title.textContent = data.title
  const text = document.createElement('p')
  text.textContent = data.text
  const gallery = document.createElement('div')
  gallery.className = 'molecular-gallery'
  for (const name of data.names) {
    const molecule = images[name]
    const figure = document.createElement('figure')
    const img = document.createElement('img')
    img.src = new URL(import.meta.env.BASE_URL + 'molecules/' + molecule.file + '.svg', location.href).href
    img.alt = molecule.label
    const caption = document.createElement('figcaption')
    caption.textContent = molecule.label
    const link = document.createElement('a')
    link.href = 'https://pubchem.ncbi.nlm.nih.gov/compound/' + molecule.cid
    link.target = '_blank'
    link.rel = 'noopener'
    link.textContent = '查看结构来源'
    figure.append(img, caption, link)
    gallery.append(figure)
  }
  if (route === 'chem-synthesis' && intermediateIdentified) {
    const figure = document.createElement('figure')
    const img = document.createElement('img')
    const caption = document.createElement('figcaption')
    let name = 'protected-ketal'
    if (planId === 'position-5') name = 'protected-benzyl'
    else if (planId === 'position-7') name = 'protected-ketal-benzyl'
    img.src = new URL(import.meta.env.BASE_URL + 'molecules/' + name + '.svg', location.href).href
    img.alt = '本组受保护的槲皮素'
    caption.textContent = '本组糖基化起始物 · 高亮为已保护的氧原子'
    figure.append(img, caption)
    gallery.append(figure)
  }
  const source = document.createElement('a')
  source.href = data.source
  source.target = '_blank'
  source.rel = 'noopener'
  source.textContent = '查看本路线原研究'
  const close = document.createElement('button')
  close.textContent = '返回实验台'
  close.onclick = () => dialog.close()
  dialog.append(title, text, gallery, source, close)
  dialog.addEventListener('close', () => dialog.remove(), { once: true })
  document.body.append(dialog)
  dialog.showModal()
}
