import type { LabStore, WorkbenchContext, RestoreResult } from './types.ts'
import { LAB_STORAGE_KEY, serializeLabState, restoreLabState } from './persistence.ts'

export interface LocalStoragePort {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}
export interface SaveStatus {
  state: 'ready' | 'saved' | 'unavailable' | 'invalid'
  message: string
  savedAt: string | null
}
export interface LocalPersistenceController {
  saveNow(manual?: boolean): boolean
  scheduleSave(): void
  getStatus(): SaveStatus
  subscribe(listener: () => void): () => void
  dispose(): void
}
export function readLocalLab(storage: LocalStoragePort | null): {
  raw: unknown; restored: RestoreResult | null; status: SaveStatus
} {
  if (!storage) return { raw: null, restored: null, status: { state: 'unavailable', message: '浏览器本地存储不可用；可下载实验摘要或完整记录。', savedAt: null } }
  try {
    const text = storage.getItem(LAB_STORAGE_KEY)
    if (text === null) return { raw: null, restored: null, status: { state: 'ready', message: '尚无本地保存记录；实验操作后自动保存。', savedAt: null } }
    if (text.length > 20000000) throw new TypeError('本地记录超过20MB原型限制')
    const raw: unknown = JSON.parse(text)
    const restored = restoreLabState(raw)
    if (!restored.accepted) return { raw, restored, status: { state: 'invalid', message: '本地记录未通过校验，未部分恢复，也未自动覆盖：' + restored.issues[0]?.message, savedAt: null } }
    return { raw, restored, status: { state: 'saved', message: restored.issues[0]?.message ?? '已恢复本地记录。', savedAt:
      typeof raw === 'object' && raw !== null && 'savedAt' in raw && typeof raw.savedAt === 'string' ? raw.savedAt : null } }
  } catch { return { raw: null, restored: null, status: { state: 'invalid', message: '本地记录无法读取或解析；未自动覆盖。可下载当前记录，或明确点击“保存当前会话到本地”覆盖。', savedAt: null } } }
}
export function createLocalPersistence(options: {
  store: LabStore; storage: LocalStoragePort | null; getContext: () => WorkbenchContext | null; initialStatus: SaveStatus
  setTimer?: (callback: () => void, delay: number) => ReturnType<typeof setTimeout>
  clearTimer?: (timer: ReturnType<typeof setTimeout>) => void
}): LocalPersistenceController {
  let status = { ...options.initialStatus }
  let disposed = false
  let timer: ReturnType<typeof setTimeout> | null = null
  let automaticAllowed = status.state !== 'invalid'
  const listeners = new Set<() => void>()
  const later = options.setTimer ?? setTimeout
  const clear = options.clearTimer ?? clearTimeout
  const notify = () => { for (const listener of [...listeners]) listener() }
  function saveNow(manual = false): boolean {
    if (disposed || !manual && !automaticAllowed) return false
    if (timer !== null) {
      clear(timer)
      timer = null
    }
    try {
      if (!options.storage) throw new Error('本地存储不可用')
      const document = serializeLabState(options.store.getSnapshot(), options.getContext())
      const json = JSON.stringify(document)
      if (json.length > 20000000) throw new Error('当前记录超过本原型20MB保存限制')
      options.storage.setItem(LAB_STORAGE_KEY, json)
      automaticAllowed = true
      status = { state: 'saved', savedAt: document.savedAt, message: '已保存到本浏览器；刷新后主时钟与样品时钟暂停，不补算离线时间。' }
      notify()
      return true
    } catch (error) {
      status = { ...status, state: 'unavailable', message: '保存失败，内存实验仍保留，旧本地记录未主动删除；请下载记录：' +
        (error instanceof Error ? error.message : '存储错误') }
      notify()
      return false
    }
  }
  function scheduleSave(): void {
    // 从首个脏通知起节流：持续走秒的时钟不能像每次重置的防抖那样
    // 无限推迟自动保存。
    if (disposed || !automaticAllowed || timer !== null) return
    timer = later(() => {
      timer = null
      saveNow()
    }, 750)
  }
  const unsubscribe = options.store.subscribe(scheduleSave)
  return { saveNow, scheduleSave, getStatus: () => ({ ...status }),
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    dispose() {
      if (disposed) return
      saveNow()
      disposed = true
      unsubscribe()
      if (timer !== null) clear(timer)
      timer = null
      listeners.clear()
    },
  }
}
