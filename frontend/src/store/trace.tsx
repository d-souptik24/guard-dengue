/**
 * GuardDengue — Live Pipeline Trace Store
 */
import { createContext, useCallback, useContext, useReducer, type ReactNode } from 'react'
import type { GuardDengueResponse, PipelineTrace, StreamEvent, TraceStepState, TraceStepStatus } from '@/types'

type StepId = TraceStepStatus['id']
type StepPatch = Partial<Record<StepId, { status: TraceStepState; latencyMs?: number }>>

const makeSteps = (s: Partial<Record<StepId, TraceStepState>> = {}): TraceStepStatus[] => [
  { id: 'screener', status: s.screener ?? 'pending' },
  { id: 'retrieve', status: s.retrieve ?? 'pending' },
  { id: 'draft', status: s.draft ?? 'pending' },
  { id: 'verify', status: s.verify ?? 'pending' },
  { id: 'publish', status: s.publish ?? 'pending' },
]

const patchSteps = (steps: TraceStepStatus[], patch: StepPatch): TraceStepStatus[] =>
  steps.map((step) => (patch[step.id] ? { ...step, ...patch[step.id] } : step))

const INITIAL_TRACE: PipelineTrace = {
  status: 'idle', query: '', matchedRules: [], steps: makeSteps(),
  evidence: [], coverageReasonCodes: [], attempts: 0, violations: [], isOfflineFallback: false,
}

type Action =
  | { type: 'START'; query: string }
  | { type: 'EVENT'; event: StreamEvent }
  | { type: 'FALLBACK'; response: GuardDengueResponse }

function applyEvent(state: PipelineTrace, evt: StreamEvent): PipelineTrace {
  const kind = evt.event || evt.type
  const d = evt.data || evt.payload || {}
  const rules = Array.isArray(d.matched_rules) ? d.matched_rules : state.matchedRules
  const violations = Array.isArray(d.violations) ? d.violations : state.violations
  const score = typeof d.verification_score === 'number' ? d.verification_score : state.verificationScore

  if (kind === 'screener_triage') {
    const isEdu = d.route === 'education'
    const patch: StepPatch = isEdu
      ? { screener: { status: 'done', latencyMs: d.latency_ms }, retrieve: { status: 'running' } }
      : { screener: { status: 'done', latencyMs: d.latency_ms }, retrieve: { status: 'skipped' }, draft: { status: 'skipped' }, verify: { status: 'skipped' }, publish: { status: 'running' } }
    const metrics = typeof d.latency_ms === 'number'
      ? { total_latency_ms: 0, zone2_screener_ms: d.latency_ms, model_generation_ms: 0, nli_verification_ms: 0 }
      : state.metrics
    return { ...state, route: d.route ?? state.route, matchedRules: rules, metrics, steps: patchSteps(state.steps, patch) }
  }
  if (kind === 'template_bypass') {
    return {
      ...state, route: d.route ?? state.route, verdict: d.verdict ?? 'template_bypass', matchedRules: rules,
      evidence: Array.isArray(d.evidence) ? d.evidence : state.evidence,
      steps: patchSteps(state.steps, { screener: { status: 'done' }, retrieve: { status: 'skipped' }, draft: { status: 'skipped' }, verify: { status: 'skipped' }, publish: { status: 'running' } }),
    }
  }
  if (kind === 'retrieval_complete') {
    const hasEv = (d.evidence_count ?? d.evidence?.length ?? 0) > 0
    const patch: StepPatch = hasEv
      ? { retrieve: { status: 'done', latencyMs: d.latency_ms }, draft: { status: 'running' } }
      : { retrieve: { status: 'done', latencyMs: d.latency_ms }, draft: { status: 'skipped' }, verify: { status: 'skipped' }, publish: { status: 'running' } }
    return {
      ...state, evidence: Array.isArray(d.evidence) ? d.evidence : state.evidence,
      coverageStatus: d.coverage_status ?? state.coverageStatus,
      coverageReasonCodes: Array.isArray(d.coverage_reason_codes) ? d.coverage_reason_codes : state.coverageReasonCodes,
      steps: patchSteps(state.steps, patch),
    }
  }
  if (kind === 'revision_triggered') {
    return {
      ...state, attempts: typeof d.attempt === 'number' ? d.attempt : state.attempts,
      verificationScore: score, violations,
      steps: patchSteps(state.steps, { draft: { status: 'running' }, verify: { status: 'pending' } }),
    }
  }
  if (kind === 'verification_audit') {
    const vStatus: TraceStepState = d.verdict === 'pass' ? 'done' : d.verdict === 'revise' ? 'running' : 'failed'
    return {
      ...state, verdict: d.verdict ?? state.verdict, verificationScore: score,
      conflictCounts: d.conflict_counts ?? state.conflictCounts, violations,
      steps: patchSteps(state.steps, { draft: { status: 'done' }, verify: { status: vStatus, latencyMs: d.latency_ms }, ...(d.verdict === 'pass' ? { publish: { status: 'running' } } : {}) }),
    }
  }
  if (kind === 'answer_publish' || kind === 'answer_abstain') {
    const route = d.route ?? state.route
    const verdict = d.verdict ?? (kind === 'answer_abstain' ? 'reject' : state.verdict)
    const skipSearch = verdict === 'template_bypass' || route === 'urgent' || route === 'medication' || (kind === 'answer_abstain' && (d.reason === 'out_of_scope' || route === 'uncertain'))
    const noEv = kind === 'answer_abstain' && d.reason === 'insufficient_evidence'
    const patch: StepPatch = skipSearch
      ? { screener: { status: 'done' }, retrieve: { status: 'skipped' }, draft: { status: 'skipped' }, verify: { status: 'skipped' }, publish: { status: 'done' } }
      : noEv
        ? { screener: { status: 'done' }, retrieve: { status: 'done' }, draft: { status: 'skipped' }, verify: { status: 'skipped' }, publish: { status: 'done' } }
        : { screener: { status: 'done' }, retrieve: { status: 'done' }, draft: { status: 'done' }, verify: { status: kind === 'answer_abstain' ? 'failed' : 'done' }, publish: { status: 'done' } }
    return {
      ...state, status: 'complete', route, verdict, matchedRules: rules,
      evidence: Array.isArray(d.evidence) && d.evidence.length > 0 ? d.evidence : state.evidence,
      coverageStatus: d.coverage_status ?? state.coverageStatus,
      coverageReasonCodes: Array.isArray(d.coverage_reason_codes) ? d.coverage_reason_codes : state.coverageReasonCodes,
      attempts: typeof d.attempts === 'number' ? d.attempts : state.attempts,
      verificationScore: score, conflictCounts: d.conflict_counts ?? state.conflictCounts,
      violations, metrics: d.metrics ?? state.metrics, isOfflineFallback: false,
      steps: patchSteps(state.steps, patch),
    }
  }
  return state
}

function traceReducer(state: PipelineTrace, action: Action): PipelineTrace {
  if (action.type === 'START') return { ...INITIAL_TRACE, status: 'running', query: action.query, steps: makeSteps({ screener: 'running' }) }
  if (action.type === 'EVENT') return applyEvent(state, action.event)
  const r = action.response
  return {
    ...state, status: 'complete', route: r.route, verdict: r.verdict, matchedRules: r.matched_rules ?? [],
    evidence: r.evidence ?? [], coverageStatus: r.coverage_status, coverageReasonCodes: r.coverage_reason_codes ?? [],
    attempts: r.attempts ?? 0, verificationScore: undefined, conflictCounts: r.conflict_counts,
    violations: r.violations ?? [], metrics: r.metrics, isOfflineFallback: true,
    steps: makeSteps({ screener: 'skipped', retrieve: 'skipped', draft: 'skipped', verify: 'skipped', publish: 'done' }),
  }
}

interface TraceContextValue {
  trace: PipelineTrace
  startTrace: (query: string) => void
  applyStreamEvent: (event: StreamEvent) => void
  markFallback: (response: GuardDengueResponse) => void
}

const TraceContext = createContext<TraceContextValue | null>(null)

export function TraceProvider({ children }: { children: ReactNode }) {
  const [trace, dispatch] = useReducer(traceReducer, INITIAL_TRACE)
  const startTrace = useCallback((query: string) => dispatch({ type: 'START', query }), [])
  const applyStreamEvent = useCallback((event: StreamEvent) => dispatch({ type: 'EVENT', event }), [])
  const markFallback = useCallback((response: GuardDengueResponse) => dispatch({ type: 'FALLBACK', response }), [])
  return (
    <TraceContext.Provider value={{ trace, startTrace, applyStreamEvent, markFallback }}>
      {children}
    </TraceContext.Provider>
  )
}

export function useTrace(): TraceContextValue {
  const ctx = useContext(TraceContext)
  if (!ctx) throw new Error('useTrace must be used within TraceProvider')
  return ctx
}
