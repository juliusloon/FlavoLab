import type { LabSnapshot, RunState } from './types.ts'
import { createContainerLedger } from './ledger.ts'
import { createExperimentClock } from './timeline.ts'

// Applied only to the Store's private transaction candidate. Reset discards the
// current reaction, not stock consumption or historical successful receipts.
export function resetRunCandidate(state: LabSnapshot, run: RunState): void {
  const parallel = new Set(state.parallelSources.filter(p => p.runId === run.id).map(p => p.containerId))
  const removedSamples = new Set(state.samples.filter(s => s.runId === run.id).map(s => s.id))
  state.containers = state.containers.filter(c => !parallel.has(c.id)).map(c => {
    if (c.runId !== run.id) return c
    const empty = createContainerLedger({ id: c.id, runId: c.runId, groupId: c.groupId,
      capacityUl: c.capacityUl, maxWorkingVolumeUl: c.maxWorkingVolumeUl,
      targetVolumeUl: c.targetVolumeUl, dmsoBudgetUl: c.dmsoBudgetUl })
    empty.revision = c.revision + 1
    return empty
  })
  for (const id of parallel) delete state.ledgerPolicies[id]
  state.parallelSources = state.parallelSources.filter(p => p.runId !== run.id)
  for (const group of state.groups.filter(g => g.runId === run.id)) group.preparation = {
    containerReady: false, substratePresent: false, conditionsConfigured: false, enzymePresent: false, cellsPresent: false,
  }
  state.samples = state.samples.filter(s => s.runId !== run.id)
  state.sampleLedgers = state.sampleLedgers.filter(s => s.runId !== run.id)
  state.sampleProcessingSteps = state.sampleProcessingSteps.filter(s => !removedSamples.has(s.sampleId))
  state.analysisHandoffs = state.analysisHandoffs.filter(h => h.runId !== run.id)
  state.rawChromatograms = state.rawChromatograms.filter(s => s.runId !== run.id)
  state.analysisResults = state.analysisResults.filter(r => r.runId !== run.id)
  state.analysisEvidenceGaps = state.analysisEvidenceGaps.filter(g => g.runId !== run.id)
  // Calibration versions are shared analysis evidence, not reaction balances;
  // retain them so a different run's dependency is never removed by this reset.
  state.timelineEvents = state.timelineEvents.filter(e => e.runId !== run.id)
  state.timelineOperations = state.timelineOperations.filter(o => o.runId !== run.id)
  run.phase = 'draft'
  run.planVersion += 1
  state.clocks = state.clocks.map(c => c.runId === run.id ? createExperimentClock(run.id, run.planVersion) : c)
}
