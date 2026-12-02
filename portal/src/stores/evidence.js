import { reactive } from 'vue'

// Reactive projection of the evidence-comparison dialog. The engine fills it
// via showEvidence(); EvidenceDialog renders the shared comparison components.
export const evidence = reactive({
  open: false,
  tab: null,
  run: null,
  content: null,
  onPaperOpen: null,
})
