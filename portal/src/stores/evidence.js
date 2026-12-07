import { reactive } from 'vue'

// 证据对照对话框的响应式投影：引擎经 showEvidence() 填充，
// EvidenceDialog 渲染共享的对照组件。
export const evidence = reactive({
  open: false,
  tab: null,
  run: null,
  content: null,
  onPaperOpen: null,
})
