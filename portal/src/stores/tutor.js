import { reactive } from 'vue'

// Reactive view of the tutor conversation. The engine owns the business rules
// and writes into this store; TutorPanel renders it declaratively.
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
