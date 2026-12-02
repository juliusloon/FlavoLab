import type { DeepReadonly, LabActionObservation, LabSnapshot, RouteMode, ValidationIssue } from '../lab/types.ts'

export interface AdvisorContext {
  requestId: string
  runId: string
  runRevision: number
  triggerType: 'user_help' | 'repeated_failure' | 'evidence_gap' | 'concept_conflict' | 'idle'
  routeMode: RouteMode
  workflowState: string
  learningObjective: string
  groupRole: string
  currentTask: string
  recentActions: unknown[]
  validatedFacts: Record<string, unknown>
  blockingRules: ValidationIssue[]
  missingInformation: string[]
  allowedNextActions: Array<{ id: string; label: string }>
  evidenceCards: Array<{ id: string; text: string; source: string }>
  studentQuestion?: string
}
export interface AdvisorReply {
  hintText: string
  focusTargetId: string | null
  suggestedActionId: string | null
  relatedRuleIds: string[]
  evidenceIds: string[]
  responseType: 'question' | 'action_hint' | 'evidence_gap'
  // Program-owned metadata, never trusted from the model's reply object.
  delivery?: {
    mode: 'rule' | 'ai'
    reason: 'offline' | 'proxy_unavailable' | 'timeout' | 'invalid_response' | 'proxy_configuration' | null
    requestId: string
    runId: string
    runRevision: number
  }
}
export interface AdvisorClient {
  requestHint(context: AdvisorContext, signal?: AbortSignal): Promise<AdvisorReply>
}
export interface AdvisorProxyEnvelope {
  requestId: string
  runId: string
  runRevision: number
  reply: AdvisorReply
}
export type AdvisorReadOnlyStore = Pick<LabStoreSurface, 'getSnapshot' | 'subscribe' | 'subscribeActions'>
interface LabStoreSurface {
  getSnapshot(): DeepReadonly<LabSnapshot>
  subscribe(listener: () => void): () => void
  subscribeActions(listener: (event: DeepReadonly<LabActionObservation>) => void): () => void
}
export interface AdvisorValidationObservation {
  runId: string
  operationType: string
  issues: ValidationIssue[]
}
export interface AdvisorTriggerIntent {
  runId: string
  triggerType: AdvisorContext['triggerType']
  problemKey: string
  ruleIds: string[]
  inviteOnly: boolean
}
export interface AdvisorTriggerPolicy {
  cooldownMs: number
  repeatedFailureThreshold: number
  idleEnabled: boolean
  idleMs: number
}
