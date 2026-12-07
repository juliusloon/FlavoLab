import { reactive } from 'vue'

// 导师对话的响应式视图：业务规则归引擎，由引擎写入本 store，
// TutorPanel 以声明方式渲染。
export const tutor = reactive({
  run: null,
  content: null,
  openPaper: null,
  activeTask: null,
  busy: false,
  analyzeMode: false,
  error: '',
  revision: 0,
})

export function tutorTouch() {
  tutor.revision += 1
}
