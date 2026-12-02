import { onBeforeUnmount, ref } from 'vue'

export function usePaperReader(sourceId, onChange) {
  const expanded = ref(false)
  const status = ref('')
  const statusError = ref(false)
  const frameUrl = ref('')
  let timer, controller
  async function toggle() {
    expanded.value = !expanded.value
    onChange(expanded.value ? sourceId() : null)
    if (!expanded.value || frameUrl.value) return
    status.value = '正在加载论文 PDF…'
    statusError.value = false
    timer = setTimeout(() => { status.value = '加载较慢；若持续无显示，请稍后重试。' }, 8000)
    controller = new AbortController()
    try {
      const response = await fetch(`./api/paper/${sourceId()}`, { method: 'HEAD', signal: controller.signal })
      if (!response.ok || !(response.headers.get('Content-Type') || '').includes('application/pdf')) throw Error('unavailable')
      frameUrl.value = `./api/paper/${sourceId()}`
    } catch (error) {
      if (error.name === 'AbortError') return
      clearTimeout(timer)
      statusError.value = true
      status.value = '此入口暂未提供论文 PDF 在线阅读。'
    }
  }
  function loaded() { clearTimeout(timer); status.value = '' }
  onBeforeUnmount(() => { clearTimeout(timer); controller?.abort() })
  return { expanded, status, statusError, frameUrl, toggle, loaded }
}
