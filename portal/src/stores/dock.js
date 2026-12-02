import { reactive } from 'vue'

// Reactive view of the workspace side docks (workflow stages, mainline
// quests, bench step rail). The engine writes into this store; the dock
// components render it declaratively.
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
