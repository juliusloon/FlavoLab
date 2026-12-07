/** 布局变化只重设投影尺寸；仅在启动与真实窗口缩放时重适配一次。
 * 该策略与DOM解耦，使笔记本/工具栏回流无法重置学生的缩放。
 */
export function createViewportRefitPolicy() {
  let previousWidth: number | null = null
  let previousHeight: number | null = null
  return (windowWidth: number, windowHeight: number): boolean => {
    const changed = previousWidth !== windowWidth || previousHeight !== windowHeight
    previousWidth = windowWidth
    previousHeight = windowHeight
    return changed
  }
}
