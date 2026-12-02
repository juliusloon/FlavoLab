import { teachingOrigin } from './teachingPlan.ts'
import { createOperationId } from './ids.ts'
import type { DeepReadonly, LabSnapshot, TeachingPlan, TimelineEvent } from './types.ts'

// Recommended teaching schedules: every time point and volume is a teaching-set
// value (not reported in the literature), generated so a run can start without
// manual plan assembly. The timeline panel still allows per-event adjustment.
export function buildRecommendedPlan(s: DeepReadonly<LabSnapshot>, runId: string):
  { events: TimelineEvent[]; teachingPlan: TeachingPlan; pausePolicy: 'pause_on_due' } | null {
  const run = s.runs.find(r => r.id === runId)
  if (!run) return null
  const lots = s.reagentLots.filter(l => (l.sourceKind === 'teaching_fixture') === (run.dataKind === 'teaching_fixture'))
  const quercetin = lots.find(l => l.solutes.some(v => v.substanceId === 'quercetin'))
  const enzyme = lots.find(l => l.activities.length > 0)
  const targets = run.groupIds
    .map(gid => s.containers.find(c => c.runId === runId && c.groupId === gid && !s.parallelSources.some(p => p.containerId === c.id)))
    .filter((c): c is NonNullable<typeof c> => !!c)
  if (!targets.length) return null
  if ((run.routeMode === 'R1_fed_batch' || run.routeMode.startsWith('R3_')) && !quercetin) return null
  const version = run.planVersion + 1
  const events: TimelineEvent[] = []
  const add = (type: TimelineEvent['type'], minutes: number, targetId: string, spec: Record<string, unknown>) => {
    events.push({
      id: createOperationId(runId + ':recommended'), runId, type, dueAtMs: minutes * 60000, targetId,
      actionSpecification: {
        ...spec, planVersion: version, assignmentKind: 'teacher_task',
        ...(type === 'sample' ? { samplingMode: 'serial' } : {}),
      },
      dependencies: [], sameTimeOrder: events.length + 1, status: 'scheduled', sourceKind: 'teaching_fixture',
      actualExecutedAtMs: null, executionOperationId: null, delayMs: null, skipReason: null,
    })
  }
  for (const c of targets) {
    if (run.routeMode === 'R1_standard') {
      add('sample', 25, c.id, { label: '25min 取样 20µL（教学设定）', volumeUl: 20 })
    } else if (run.routeMode === 'R1_fed_batch') {
      add('feed', 60, c.id, { label: '60min 补底物 50µL（教学设定）', lotId: quercetin!.id, volumeUl: 50 })
      if (enzyme) add('enzyme_feed', 120, c.id, { label: '120min 补酶 20µL（教学设定）', lotId: enzyme.id, volumeUl: 20 })
      add('feed', 240, c.id, { label: '240min 补底物 50µL（教学设定）', lotId: quercetin!.id, volumeUl: 50 })
      add('sample', 720, c.id, { label: '720min 取样 20µL（教学设定）', volumeUl: 20 })
    } else if (run.routeMode === 'R2_hydrolysis') {
      for (const m of [30, 60, 90]) add('sample', m, c.id, { label: m + 'min 取样 100µL（教学设定）', volumeUl: 100 })
    } else if (run.routeMode === 'R3_shake_flask') {
      add('feed', 720, c.id, { label: '720min 投槲皮素 1000µL（教学设定）', lotId: quercetin!.id, volumeUl: 1000 })
      add('sample', 1440, c.id, { label: '1440min 取样 100µL（教学设定）', volumeUl: 100 })
    } else {
      add('feed', 1440, c.id, { label: '1440min 投槲皮素 1000µL（教学设定）', lotId: quercetin!.id, volumeUl: 1000 })
      add('feed', 2880, c.id, { label: '2880min 补槲皮素 1000µL（教学设定）', lotId: quercetin!.id, volumeUl: 1000 })
      add('sample', 2900, c.id, { label: '2900min 取样 100µL（教学设定）', volumeUl: 100 })
    }
  }
  const endpointMin = run.routeMode === 'R1_standard' ? 30 : run.routeMode === 'R1_fed_batch' ? 780
    : run.routeMode === 'R2_hydrolysis' ? 95 : run.routeMode === 'R3_shake_flask' ? 1560 : 2940
  add('endpoint', endpointMin, runId, { label: endpointMin + 'min 记录终点（教学设定）' })
  const teachingPlan: TeachingPlan = {
    version: 1, planVersion: version, status: 'confirmed',
    requiredGroupIds: [...run.groupIds], requiredEventIds: events.map(e => e.id),
    samplingStrategy: 'serial', timeOrigin: teachingOrigin(run.routeMode),
    allowExtraSamples: true, scheduleSource: 'teacher_config',
    note: '推荐教学计划：各时点与用量为教学设定（文献未报告，不补为已知）；可在时间轴高级区逐条调整。',
  }
  return { events, teachingPlan, pausePolicy: 'pause_on_due' }
}
