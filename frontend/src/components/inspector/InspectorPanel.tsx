/**
 * InspectorPanel — Live Observability Panel ("Observability" / "তথ্য সূত্র")
 *
 * Renders live step-by-step trace updates, retrieved WHO 2025 passages,
 * and verification timings using GuardDengue semantic tokens and GIGW 3.0
 * high-contrast compatibility. Docks beside the workspace on desktop (>=1024px)
 * and opens as an accessible drawer on smaller viewports.
 */
import { useEffect } from 'react'
import { useSettings } from '@/store/settings'
import { useTrace } from '@/store/trace'
import { SOURCE_DISPLAY } from '@/constants'
import type { RouteType, TraceStepState, TraceStepStatus, VerdictType } from '@/types'
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  Info,
  ListChecks,
  Loader2,
  MinusCircle,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react'

interface InspectorPanelProps {
  onClose?: () => void
}

const ROUTE_LABELS: Record<RouteType, { en: string; bn: string; badge: string }> = {
  urgent: {
    en: 'Emergency check',
    bn: 'জরুরি পরীক্ষা',
    badge: 'bg-zone-emergency-bg text-zone-emergency border-zone-emergency-border',
  },
  medication: {
    en: 'Medicine warning',
    bn: 'ওষুধের সতর্কতা',
    badge: 'bg-zone-medication-bg text-zone-medication border-zone-medication-border',
  },
  education: {
    en: 'WHO guidance',
    bn: 'WHO নির্দেশিকা',
    badge: 'bg-zone-verified-bg text-zone-verified border-zone-verified-border',
  },
  uncertain: {
    en: 'Out of scope',
    bn: 'আওতার বাইরে',
    badge: 'bg-zone-uncertain-bg text-zone-uncertain border-zone-uncertain-border',
  },
}

const STEP_LABELS: Record<TraceStepStatus['id'], { en: string; bn: string }> = {
  screener: { en: 'Safety check', bn: 'নিরাপত্তা পরীক্ষা' },
  retrieve: { en: 'WHO search', bn: 'WHO অনুসন্ধান' },
  draft: { en: 'Draft reply', bn: 'খসড়া উত্তর' },
  verify: { en: 'Answer check', bn: 'উত্তর যাচাই' },
  publish: { en: 'Final reply', bn: 'চূড়ান্ত উত্তর' },
}

const STEP_STATUS_LABELS: Record<TraceStepState, { en: string; bn: string; cls: string }> = {
  pending: { en: 'Waiting', bn: 'অপেক্ষমাণ', cls: 'text-wb-text-muted' },
  running: { en: 'Running', bn: 'চলছে', cls: 'text-zone-medication' },
  done: { en: 'Done', bn: 'সম্পন্ন', cls: 'text-zone-verified' },
  skipped: { en: 'Skipped', bn: 'বাদ', cls: 'text-wb-text-muted' },
  failed: { en: 'Failed', bn: 'ব্যর্থ', cls: 'text-zone-emergency' },
}

const VERDICT_LABELS: Record<VerdictType, { en: string; bn: string }> = {
  pass: { en: 'Passed', bn: 'উত্তীর্ণ' },
  revise: { en: 'Needs revision', bn: 'সংশোধন প্রয়োজন' },
  reject: { en: 'Abstained', bn: 'উত্তর স্থগিত' },
  template_bypass: { en: 'Safety rule reply', bn: 'নিরাপত্তা নিয়মের উত্তর' },
}

const COVERAGE_LABELS: Record<'complete' | 'partial' | 'unavailable', { en: string; bn: string; cls: string }> = {
  complete: {
    en: 'Complete',
    bn: 'সম্পূর্ণ',
    cls: 'bg-zone-verified-bg text-zone-verified border-zone-verified-border',
  },
  partial: {
    en: 'Partial',
    bn: 'আংশিক',
    cls: 'bg-zone-medication-bg text-zone-medication border-zone-medication-border',
  },
  unavailable: {
    en: 'Unavailable',
    bn: 'পাওয়া যায়নি',
    cls: 'bg-zone-emergency-bg text-zone-emergency border-zone-emergency-border',
  },
}

const CODE_LABELS: Record<string, { en: string; bn: string }> = {
  OUT_OF_SCOPE_QUERY: { en: 'Outside dengue scope', bn: 'ডেঙ্গু বিষয়ের বাইরে' },
  DENGUE_CLINICAL_EDUCATION: { en: 'General dengue question', bn: 'সাধারণ ডেঙ্গু প্রশ্ন' },
  EMERGENCY_RED_FLAG: { en: 'Emergency warning sign', bn: 'জরুরি বিপদ সংকেত' },
  CHRONIC_PRESCRIPTION_CAVEAT: { en: 'Long-term prescription notice', bn: 'নিয়মিত ওষুধের সতর্কতা' },
  UNKNOWN_MEDICATION_ESCALATE: { en: 'Unverified medicine notice', bn: 'অযাচাইকৃত ওষুধের সতর্কতা' },
  JURISDICTION_UNCONFIRMED: {
    en: 'Global WHO guide used (no country specified)',
    bn: 'বৈশ্বিক WHO নির্দেশিকা ব্যবহৃত',
  },
  LOCAL_PROTOCOL_UNAVAILABLE_GLOBAL_SUBSTITUTED: {
    en: 'Local Indian guide unreviewed; WHO guide used',
    bn: 'স্থানীয় নির্দেশিকা পর্যালোচিত নয়; WHO তথ্য ব্যবহৃত',
  },
  EXPLICIT_JURISDICTION_SOURCE_UNAVAILABLE: {
    en: 'Requested Indian protocol not yet reviewed',
    bn: 'চাহিদাকৃত ভারতীয় নির্দেশিকা এখনও পর্যালোচিত হয়নি',
  },
  NO_APPROVED_EVIDENCE: { en: 'No matching WHO passage found', bn: 'মানানসই WHO তথ্য পাওয়া যায়নি' },
  FIGURE_PENDING_REVIEW: { en: 'Referenced chart pending review', bn: 'সংশ্লিষ্ট চার্ট পর্যালোচনাধীন' },
}

function formatCodeLabel(code: string, isBn: boolean): string {
  if (CODE_LABELS[code]) return isBn ? CODE_LABELS[code].bn : CODE_LABELS[code].en
  if (code.startsWith('NSAID_CONTRAINDICATION:')) {
    const drug = code.split(':')[1] || 'NSAID'
    return isBn ? `নিষিদ্ধ ব্যথানাশক (${drug})` : `Avoid painkiller (${drug})`
  }
  if (code.startsWith('RED_FLAG:')) {
    const sign = code.split(':')[1] || 'warning sign'
    return isBn ? `বিপদ সংকেত: ${sign}` : `Warning sign: ${sign}`
  }
  const readable = code.toLowerCase().replace(/_/g, ' ')
  return readable.charAt(0).toUpperCase() + readable.slice(1)
}

function StepIcon({ status }: { status: TraceStepState }) {
  if (status === 'done') return <CheckCircle2 className="w-3.5 h-3.5 text-zone-verified shrink-0" aria-hidden="true" />
  if (status === 'running') return <Loader2 className="w-3.5 h-3.5 text-zone-medication animate-spin shrink-0" aria-hidden="true" />
  if (status === 'failed') return <XCircle className="w-3.5 h-3.5 text-zone-emergency shrink-0" aria-hidden="true" />
  if (status === 'skipped') return <MinusCircle className="w-3.5 h-3.5 text-wb-text-muted shrink-0" aria-hidden="true" />
  return <Clock className="w-3.5 h-3.5 text-wb-text-muted/70 shrink-0" aria-hidden="true" />
}

function formatMs(val?: number): string {
  return typeof val === 'number' ? `${val.toFixed(1)} ms` : '—'
}

export default function InspectorPanel({ onClose }: InspectorPanelProps) {
  const { settings, toggleInspector } = useSettings()
  const { trace } = useTrace()
  const isBn = settings.language === 'bn'
  const handleClose = onClose || toggleInspector

  useEffect(() => {
    if (!settings.inspectorMode) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [settings.inspectorMode, handleClose])

  if (!settings.inspectorMode) return null

  const screenerStep = trace.steps.find((s) => s.id === 'screener')
  const retrieveStep = trace.steps.find((s) => s.id === 'retrieve')
  const verifyDone = trace.steps.some((s) => s.id === 'verify' && s.status === 'done')
  const zone2Ms = trace.metrics?.zone2_screener_ms ?? screenerStep?.latencyMs
  const searchSkipped = !trace.isOfflineFallback && retrieveStep?.status === 'skipped'

  return (
    <>
      {/* Mobile / tablet backdrop (<1024px) */}
      <div
        onClick={handleClose}
        aria-hidden="true"
        className="fixed inset-0 z-40 bg-black/45 lg:hidden"
      />

      <aside
        aria-label={isBn ? 'তথ্য সূত্র প্যানেল' : 'Observability panel'}
        className="fixed inset-y-0 right-0 z-50 w-full sm:w-[400px] shadow-2xl lg:static lg:z-auto lg:w-[380px] xl:w-[420px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen lg:shadow-none bg-wb-surface border-l border-wb-border flex flex-col text-wb-text-main"
      >
        {/* ─── Header (Aligned to GuardDengue Saffron Palette) ──────────── */}
        <div className="px-4 py-3.5 bg-wb-amber-50 border-b border-wb-amber-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-wb-amber-100 text-wb-ochre-800 border border-wb-amber-200 flex items-center justify-center shrink-0">
              <Activity className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold tracking-tight text-wb-text-main truncate">
                {isBn ? 'তথ্য সূত্র' : 'Observability'}
              </h2>
              <p className="text-[11px] text-wb-text-muted truncate">
                {isBn ? 'উত্তর তৈরির ধাপ ও সূত্র' : 'How this answer was built'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-wb-text-muted hover:text-wb-text-main hover:bg-wb-amber-100 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-amber-700"
            aria-label={isBn ? 'তথ্য সূত্র বন্ধ করুন' : 'Close Observability panel'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ─── Content Body (Scrollable) ──────────────────────────────── */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
          {trace.status === 'idle' ? (
            <div className="p-4 rounded-xl bg-wb-canvas border border-wb-border space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-wb-text-main text-xs flex items-center gap-1.5">
                  <Info className="w-4 h-4 text-wb-ochre-800" aria-hidden="true" />
                  {isBn ? 'সিস্টেমের তথ্য' : 'System info'}
                </span>
                <span className="px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold bg-wb-amber-100 text-wb-ochre-800 border border-wb-amber-200">
                  v0.1-dev
                </span>
              </div>

              <div className="space-y-1.5 text-[11px] text-wb-text-muted border-t border-wb-border pt-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span>{isBn ? 'মূল নির্দেশিকা:' : 'Source guide:'}</span>
                  <span className="font-medium text-wb-text-main">WHO 2025</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span>{isBn ? 'মডেল মোড:' : 'Model mode:'}</span>
                  <span className="font-medium text-wb-text-main">
                    {isBn ? 'ডেমো (নমুনা)' : 'Demo (simulated)'}
                  </span>
                </div>
              </div>

              <p className="text-xs text-wb-text-muted leading-relaxed bg-wb-surface rounded-lg p-3 border border-wb-border">
                {isBn
                  ? 'কোন কোন ধাপ চলেছে এবং WHO-এর কোন অংশগুলো ব্যবহার করা হয়েছে তা দেখতে একটি প্রশ্ন করুন।'
                  : 'Ask a question to see what steps ran and which WHO passages were used.'}
              </p>
            </div>
          ) : (
            <>
              {/* 1. What happened */}
              <section className="p-3.5 rounded-xl bg-wb-canvas border border-wb-border space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-wb-text-main flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-wb-ochre-800" aria-hidden="true" />
                    {isBn ? 'কী হয়েছে' : 'What happened'}
                  </h3>
                  {trace.route ? (
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${ROUTE_LABELS[trace.route].badge}`}>
                      {isBn ? ROUTE_LABELS[trace.route].bn : ROUTE_LABELS[trace.route].en}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-zone-medication-bg text-zone-medication border border-zone-medication-border">
                      {isBn ? 'পরীক্ষা চলছে...' : 'Checking...'}
                    </span>
                  )}
                </div>

                {trace.query && (
                  <p className="text-[11px] text-wb-text-main bg-wb-surface rounded-lg px-2.5 py-1.5 border border-wb-border line-clamp-2">
                    “{trace.query}”
                  </p>
                )}

                {trace.isOfflineFallback && (
                  <div className="p-2 rounded-lg bg-zone-medication-bg border border-zone-medication-border text-[11px] text-zone-medication flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      {isBn
                        ? 'সার্ভারের সাথে সংযোগ হয়নি — অফলাইন নিরাপত্তা উত্তর দেখানো হয়েছে।'
                        : 'Offline fallback — server unreachable, built-in safety reply shown.'}
                    </span>
                  </div>
                )}

                <div className="space-y-1.5 text-[11px] text-wb-text-muted pt-1.5 border-t border-wb-border">
                  <div className="flex items-center justify-between gap-2">
                    <span>{isBn ? 'নিরাপত্তা পরীক্ষার সময়:' : 'Safety check time:'}</span>
                    <span className="font-mono font-medium text-wb-text-main">{formatMs(zone2Ms)}</span>
                  </div>
                  <div className="space-y-1">
                    <span className="block">{isBn ? 'প্রযোজ্য নিয়ম:' : 'Checks triggered:'}</span>
                    {trace.matchedRules.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {trace.matchedRules.map((rule) => (
                          <span
                            key={rule}
                            title={rule}
                            className="px-2 py-0.5 rounded bg-wb-surface border border-wb-border text-[10px] font-medium text-wb-text-main"
                          >
                            {formatCodeLabel(rule, isBn)}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-wb-text-muted">{isBn ? 'কোনোটিই নয়' : 'None'}</span>
                    )}
                  </div>
                </div>
              </section>

              {/* 2. Steps that ran */}
              <section className="p-3.5 rounded-xl bg-wb-canvas border border-wb-border space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-wb-text-main flex items-center gap-1.5">
                    <ListChecks className="w-3.5 h-3.5 text-wb-ochre-800" aria-hidden="true" />
                    {isBn ? 'যে ধাপগুলো চলেছে' : 'Steps that ran'}
                  </h3>
                  {trace.attempts > 1 && (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-zone-medication-bg text-zone-medication border border-zone-medication-border">
                      {isBn ? `${trace.attempts - 1} বার সংশোধন` : `Revised ${trace.attempts - 1}x`}
                    </span>
                  )}
                </div>

                <ul className="space-y-1.5">
                  {trace.steps.map((step) => {
                    const label = STEP_LABELS[step.id]
                    const st = STEP_STATUS_LABELS[step.status]
                    return (
                      <li
                        key={step.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-wb-surface border border-wb-border"
                      >
                        <div className="flex items-center gap-2">
                          <StepIcon status={step.status} />
                          <span className="text-[11px] font-medium text-wb-text-main">
                            {isBn ? label.bn : label.en}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[10px]">
                          {typeof step.latencyMs === 'number' && (
                            <span className="font-mono text-wb-text-muted">{step.latencyMs.toFixed(1)} ms</span>
                          )}
                          <span className={`font-semibold ${st.cls}`}>{isBn ? st.bn : st.en}</span>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </section>

              {/* 3. WHO passages found */}
              <section className="p-3.5 rounded-xl bg-wb-canvas border border-wb-border space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-wb-text-main flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-wb-ochre-800" aria-hidden="true" />
                    {isBn ? 'পাওয়া WHO নির্দেশিকা অংশ' : 'WHO passages found'}
                  </h3>
                  {trace.coverageStatus && (
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${COVERAGE_LABELS[trace.coverageStatus].cls}`}>
                      {isBn ? COVERAGE_LABELS[trace.coverageStatus].bn : COVERAGE_LABELS[trace.coverageStatus].en}
                    </span>
                  )}
                </div>

                {trace.coverageReasonCodes.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {trace.coverageReasonCodes.map((code) => (
                      <span
                        key={code}
                        title={code}
                        className="px-2 py-0.5 rounded bg-wb-surface border border-wb-border text-[10px] text-wb-text-muted"
                      >
                        {formatCodeLabel(code, isBn)}
                      </span>
                    ))}
                  </div>
                )}

                {searchSkipped ? (
                  <p className="text-[11px] text-wb-text-muted bg-wb-surface rounded-lg p-2.5 border border-wb-border">
                    {trace.route === 'uncertain'
                      ? isBn
                        ? 'প্রশ্নটি ডেঙ্গু নির্দেশিকার আওতার বাইরে থাকায় WHO নথি খোঁজা হয়নি।'
                        : 'Question was outside scope, so WHO search was skipped.'
                      : isBn
                        ? 'নিরাপত্তা পরীক্ষা সরাসরি উত্তর দিয়েছে, তাই WHO নথি খোঁজা হয়নি।'
                        : 'Safety check handled this directly, so WHO search was skipped.'}
                  </p>
                ) : trace.evidence.length > 0 ? (
                  <div className="space-y-2">
                    {trace.evidence.map((chunk, idx) => {
                      const pStart = chunk.metadata?.page_start
                      const pEnd = chunk.metadata?.page_end
                      const pageLabel =
                        typeof pStart === 'number'
                          ? typeof pEnd === 'number' && pEnd !== pStart
                            ? `pp. ${pStart}–${pEnd}`
                            : `p. ${pStart}`
                          : null
                      const rawSource = chunk.metadata?.source
                      const readableSource = (rawSource && SOURCE_DISPLAY[rawSource]) || rawSource
                      const chunkTitle = chunk.metadata?.section_path || readableSource || chunk.category
                      return (
                        <div
                          key={chunk.id || idx}
                          className="p-2.5 rounded-lg bg-wb-surface border border-wb-border space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <span className="font-semibold text-wb-text-main truncate">
                              {chunkTitle}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0 font-mono text-wb-text-muted">
                              {pageLabel && <span>{pageLabel}</span>}
                              {typeof chunk.score === 'number' && (
                                <span
                                  title={isBn ? 'মিলের স্কোর' : 'Match score'}
                                  className="px-1.5 py-0.5 rounded bg-wb-amber-50 border border-wb-amber-200 text-wb-ochre-800 font-semibold"
                                >
                                  {chunk.score.toFixed(3)}
                                </span>
                              )}
                            </div>
                          </div>
                          <p className="text-[11px] text-wb-text-muted leading-relaxed line-clamp-3">
                            {chunk.content}
                          </p>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <p className="text-[11px] text-wb-text-muted bg-wb-surface rounded-lg p-2.5 border border-wb-border">
                    {trace.status === 'running'
                      ? isBn ? 'WHO নির্দেশিকা খোঁজা হচ্ছে...' : 'Searching WHO passages...'
                      : isBn ? 'কোনো মানানসই WHO অংশ পাওয়া যায়নি।' : 'No matching WHO passages were found.'}
                  </p>
                )}
              </section>

              {/* 4. Answer check & timing */}
              <section className="p-3.5 rounded-xl bg-wb-canvas border border-wb-border space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-wb-text-main flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-wb-ochre-800" aria-hidden="true" />
                    {isBn ? 'উত্তর যাচাই ও সময়' : 'Answer check & timing'}
                  </h3>
                  {trace.verdict && (
                    <span className="text-[10px] font-semibold text-wb-text-main">
                      {isBn ? VERDICT_LABELS[trace.verdict].bn : VERDICT_LABELS[trace.verdict].en}
                    </span>
                  )}
                </div>

                <div className="space-y-1.5 text-[11px] text-wb-text-muted">
                  {verifyDone && typeof trace.verificationScore === 'number' && (
                    <div className="flex items-center justify-between">
                      <span>{isBn ? 'যাচাই স্কোর:' : 'Verification score:'}</span>
                      <span className="font-mono font-semibold text-wb-text-main">
                        {(trace.verificationScore * 100).toFixed(0)}% ({trace.verificationScore.toFixed(2)})
                      </span>
                    </div>
                  )}

                  {verifyDone && trace.conflictCounts && (
                    <div className="space-y-1 pt-1">
                      <span className="block text-[10px] text-wb-text-muted">
                        {isBn ? 'অসঙ্গতি:' : 'Conflicts:'}
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {([
                          ['input_conflicts', 'Input', 'প্রশ্ন'],
                          ['context_conflicts', 'Context', 'তথ্যসূত্র'],
                          ['fact_conflicts', 'Fact', 'তথ্য'],
                        ] as const).map(([key, en, bn]) => (
                          <div key={key} className="p-1.5 rounded bg-wb-surface border border-wb-border text-center">
                            <div className="text-[10px] text-wb-text-muted">{isBn ? bn : en}</div>
                            <div className="font-mono font-semibold text-wb-text-main">
                              {trace.conflictCounts?.[key] ?? 0}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {trace.violations.length > 0 && (
                    <div className="pt-1 space-y-1">
                      <span className="block text-[10px] font-medium text-zone-emergency">
                        {isBn ? 'সনাক্ত হওয়া সমস্যা:' : 'Issues found:'}
                      </span>
                      <ul className="space-y-1">
                        {trace.violations.map((v, i) => (
                          <li
                            key={i}
                            className="px-2 py-1 rounded bg-zone-emergency-bg border border-zone-emergency-border text-[10px] text-zone-emergency"
                          >
                            {v}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-wb-border">
                    {([
                      ['Total', 'মোট', trace.metrics?.total_latency_ms],
                      ['Safety check', 'নিরাপত্তা', zone2Ms],
                      ['Draft', 'খসড়া', trace.metrics?.model_generation_ms],
                      ['Verification', 'যাচাই', trace.metrics?.nli_verification_ms],
                    ] as const).map(([en, bn, val]) => (
                      <div key={en} className="flex items-center justify-between px-2 py-1 rounded bg-wb-surface border border-wb-border">
                        <span className="text-[10px] text-wb-text-muted">{isBn ? bn : en}</span>
                        <span className="font-mono text-[10px] font-medium text-wb-text-main">
                          {formatMs(val)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            </>
          )}
        </div>

        {/* ─── Footer Action ──────────────────────────────────────────── */}
        <div className="p-3 bg-wb-amber-50 border-t border-wb-amber-200 text-center">
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[44px] w-full py-2 rounded-lg text-xs font-semibold bg-wb-amber-100 text-wb-ochre-800 border border-wb-amber-200 hover:bg-wb-amber-200 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wb-amber-700"
          >
            {isBn ? 'বন্ধ করুন' : 'Close'}
          </button>
        </div>
      </aside>
    </>
  )
}
