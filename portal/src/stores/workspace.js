import { shallowRef, triggerRef } from 'vue'
import { freshState, hydrate } from '@lab/lab-state.js'

// 用 shallowRef 保留旧实验台 structuredClone 所需的纯对象，
// 同时让已提交的工作区变更可被观察。
export function createWorkspaceStore() {
  const active = shallowRef(freshState())
  return {
    get state() { return active.value },
    replace(next) { active.value = next; return active.value },
    hydrate(serialized) { return this.replace(hydrate(serialized)) },
    notify() { triggerRef(active) },
  }
}
