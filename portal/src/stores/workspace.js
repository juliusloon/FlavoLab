import { shallowRef, triggerRef } from 'vue'
import { freshState, hydrate } from '@lab/lab-state.js'

// A shallow ref preserves the plain objects consumed by the legacy bench's
// structuredClone calls while making committed workspace changes observable.
export function createWorkspaceStore() {
  const active = shallowRef(freshState())
  return {
    get state() { return active.value },
    replace(next) { active.value = next; return active.value },
    hydrate(serialized) { return this.replace(hydrate(serialized)) },
    notify() { triggerRef(active) },
  }
}
