export interface Rect { left: number; top: number; right: number; bottom: number }
export interface OverlayInsets { top: number; bottom: number; left: number }

let overlayInsets: OverlayInsets | null = null
export function getOverlayInsets() { return overlayInsets }
export function setOverlayInsets({ top, bottom, left }: OverlayInsets): boolean {
 const next = {
  top: Math.min(top, innerHeight / 2),
  bottom: Math.min(bottom, innerHeight / 3),
  left: Math.min(left, innerWidth / 2),
 }
 if (overlayInsets?.top === next.top && overlayInsets.bottom === next.bottom && overlayInsets.left === next.left) return false
 overlayInsets = next
 const style = document.documentElement.style
 style.setProperty('--overlay-hud-top', next.top + 'px')
 style.setProperty('--overlay-hud-bottom', next.bottom + 'px')
 style.setProperty('--overlay-hud-left', next.left + 'px')
 return true
}
const area = (r: Rect) => Math.max(0, r.right - r.left) * Math.max(0, r.bottom - r.top)
const overlap = (a: Rect, b: Rect) => area({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) })
export function chooseFreeViewport(width: number, height: number, blocked: Rect[], insets?: OverlayInsets): Rect {
 const outer = {
  left: Math.max(18, insets?.left ?? 0),
  top: Math.max(width <= 600 ? 69 : 40, insets?.top ?? 0),
  right: width - 18,
  bottom: height - Math.max(56, insets?.bottom ?? 0),
 }
 const obstacles = blocked.map(r => ({ left: r.left - 12, top: r.top - 12, right: r.right + 12, bottom: r.bottom + 12 }))
 const xs = [outer.left, outer.right, ...obstacles.flatMap(r => [Math.max(outer.left, Math.min(outer.right, r.left)), Math.max(outer.left, Math.min(outer.right, r.right))])].sort((a, b) => a - b)
 const ys = [outer.top, outer.bottom, ...obstacles.flatMap(r => [Math.max(outer.top, Math.min(outer.bottom, r.top)), Math.max(outer.top, Math.min(outer.bottom, r.bottom))])].sort((a, b) => a - b)
 let best = outer, score = -1
 for (const left of xs) for (const right of xs) for (const top of ys) for (const bottom of ys) {
  const r = { left, right, top, bottom }
  if (right - left < 120 || bottom - top < 100 || obstacles.some(b => overlap(r, b) > 0)) continue
  const v = area(r)
  if (v > score) { best = r; score = v }
 }
 return best
}
export function cameraViewport(width: number, height: number): Rect {
 const blocked = ['guide', 'lab-rail', 'operation-panel', 'development-inspector'].flatMap(id => {
  const e = document.getElementById(id)
  return e && !e.hidden ? [e.getBoundingClientRect()] : []
 })
 return chooseFreeViewport(width, height, blocked, overlayInsets ?? undefined)
}
export function positionFloatingHud(protectedRects: Rect[]): void {
 const width = innerWidth
 const height = innerHeight
 const top = width <= 600 ? 158 : 100
 const bottom = height - 75
 const guide = document.getElementById('guide')!
 const panel = document.getElementById('operation-panel')!
 const placed: Rect[] = []
 for (const element of [panel, guide]) {
  if (element.hidden) continue
  const rect = element.getBoundingClientRect()
  const w = rect.width
  const h = Math.min(rect.height, bottom - top)
  const candidates = [{ x: 16, y: top }, { x: width - w - 16, y: top }, { x: 16, y: bottom - h }, { x: width - w - 16, y: bottom - h }]
  let best = candidates[0], bestScore = Infinity
  for (const c of candidates) {
   const r = { left: c.x, top: c.y, right: c.x + w, bottom: c.y + h }
   const score = protectedRects.reduce((sum, b) => sum + overlap(r, b), 0) + placed.reduce((sum, b) => sum + overlap(r, b) * 20, 0)
   if (score < bestScore) { best = c; bestScore = score }
  }
  element.style.left = Math.max(10, best.x) + 'px'
  element.style.top = Math.max(top, best.y) + 'px'
  element.style.right = 'auto'
  element.style.bottom = 'auto'
  placed.push({ left: best.x, top: best.y, right: best.x + w, bottom: best.y + h })
 }
}
