import { reactive } from 'vue'

// 工作台侧栏（流程阶段、主线任务、实验台步骤栏）的响应式视图。
// 引擎写入本 store，dock 组件以声明方式渲染。
export const dock = reactive({
  run: null,
  content: null,
  activeTask: null,
  developerMode: false,
  view: '',
  page: null,
  courseShell: false,
  course: null,
  notebookOpen: false,
  notebookRunId: '',
  notebookPaperId: '',
  benchHtml: '',
  revision: 0,
})

export function dockTouch() {
  dock.revision += 1
}
