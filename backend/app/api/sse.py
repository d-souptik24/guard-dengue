"""
GuardDengue — Server-Sent Events (SSE) Stream Generator (Zone 5)

Streams real-time LangGraph execution milestones from clinical_pipeline.astream():
  1. screener_triage: Zone 2 sub-20ms determination
  2. template_bypass: Immediate emergency / medication bypass
  3. retrieval_complete: Zone 4 evidence chunks and coverage
  4. verification_audit: Zone 5 claim NLI scores, conflicts, and violations
  5. revision_triggered: Bounded revision retry when verdict == "revise"
  6. answer_publish: Final verified answer or terminal bypass release
  7. answer_abstain: Fallback clinical referral
"""
import json
import time
from typing import Any, AsyncGenerator
from sse_starlette.sse import ServerSentEvent

from app.core.telemetry import pipeline_trace_span
from app.schemas.chat import ChatRequest
from app.schemas.state import DengueGraphState
from app.graph.workflow import clinical_pipeline


def build_initial_state(req: ChatRequest, session_id: str) -> DengueGraphState:
    """Build the canonical initial LangGraph state for REST and SSE endpoints."""
    return {
        "session_id": session_id,
        "question": req.message,
        "language": req.language or "en",
        "history": [{"role": m.role, "content": m.content} for m in req.history],
        "client_timestamp": req.client_timestamp,
        "route": "uncertain",
        "matched_rules": [],
        "intent_description": "",
        "zone2_latency_ms": 0.0,
        "evidence": [],
        "evidence_ok": False,
        "coverage_status": "unavailable",
        "coverage_reason_codes": [],
        "retrieval_latency_ms": 0.0,
        "draft": "",
        "attempts": 0,
        "generation_latency_ms": 0.0,
        "verdict": "reject",
        "verification_score": 0.0,
        "conflict_counts": {},
        "extracted_claims": [],
        "violations": [],
        "verification_latency_ms": 0.0,
        "answer": "",
        "is_fallback": False,
        "safety_disclaimer": "",
        "telephony_action": None,
        "trace_steps": [],
        "token_usage": {},
    }


def format_sse_chunk(event: str, data: dict[str, Any]) -> ServerSentEvent:
    """Formats a typed ServerSentEvent conforming to sse-starlette."""
    return ServerSentEvent(event=event, data=json.dumps(data, ensure_ascii=False), sep="\n")


def _build_terminal_payload(state: dict[str, Any], start_total: float) -> dict[str, Any]:
    total_latency = (time.perf_counter() - start_total) * 1000.0
    return {
        "session_id": state["session_id"],
        "route": state.get("route", "uncertain"),
        "verdict": state.get("verdict", "reject"),
        "answer": state.get("answer", ""),
        "evidence": state.get("evidence", []),
        "evidence_ok": state.get("evidence_ok", False),
        "coverage_status": state.get("coverage_status", "unavailable"),
        "coverage_reason_codes": state.get("coverage_reason_codes", []),
        "attempts": state.get("attempts", 0),
        "is_fallback": state.get("is_fallback", False),
        "safety_disclaimer": state.get("safety_disclaimer", ""),
        "matched_rules": state.get("matched_rules", []),
        "telephony_action": state.get("telephony_action"),
        "verification_score": state.get("verification_score", 0.0),
        "conflict_counts": state.get("conflict_counts", {}),
        "extracted_claims": state.get("extracted_claims", []),
        "violations": state.get("violations", []),
        "metrics": {
            "total_latency_ms": round(total_latency, 2),
            "zone2_screener_ms": state.get("zone2_latency_ms", 0.0),
            "model_generation_ms": state.get("generation_latency_ms", 0.0),
            "nli_verification_ms": state.get("verification_latency_ms", 0.0),
        },
    }


async def stream_pipeline_events(req: ChatRequest) -> AsyncGenerator[ServerSentEvent, None]:
    """Executes clinical_pipeline via LangGraph astream and streams canonical stage events."""
    start_total = time.perf_counter()
    session_id = req.session_id or f"sess_{int(time.time())}"
    initial_state = build_initial_state(req, session_id)
    state: dict[str, Any] = dict(initial_state)

    with pipeline_trace_span(req.message) as trace_box:
        async for chunk in clinical_pipeline.astream(initial_state, stream_mode="updates"):
            for node_name, updates in chunk.items():
                if not isinstance(updates, dict):
                    continue
                state.update(updates)

                if node_name == "screener_node":
                    yield format_sse_chunk(
                        "screener_triage",
                        {
                            "route": state.get("route", "uncertain"),
                            "matched_rules": state.get("matched_rules", []),
                            "intent": state.get("intent_description", ""),
                            "dial_108": state.get("telephony_action") is not None,
                            "latency_ms": state.get("zone2_latency_ms", 0.0),
                            "node": "screener_node",
                            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                        },
                    )

                elif node_name in ("urgent_node", "medication_node"):
                    yield format_sse_chunk(
                        "template_bypass",
                        {
                            "route": state.get("route"),
                            "verdict": state.get("verdict", "template_bypass"),
                            "answer": state.get("answer", ""),
                            "telephony_action": state.get("telephony_action"),
                            "matched_rules": state.get("matched_rules", []),
                            "safety_disclaimer": state.get("safety_disclaimer", ""),
                            "evidence": state.get("evidence", []),
                            "node": node_name,
                        },
                    )
                    yield format_sse_chunk("answer_publish", _build_terminal_payload(state, start_total))

                elif node_name == "retrieve_node":
                    yield format_sse_chunk(
                        "retrieval_complete",
                        {
                            "evidence_count": len(state.get("evidence", [])),
                            "coverage_status": state.get("coverage_status", "unavailable"),
                            "coverage_reason_codes": state.get("coverage_reason_codes", []),
                            "evidence": state.get("evidence", []),
                            "latency_ms": state.get("retrieval_latency_ms", 0.0),
                            "node": "retrieve_node",
                        },
                    )

                elif node_name == "verify_node":
                    verdict = state.get("verdict", "reject")
                    yield format_sse_chunk(
                        "verification_audit",
                        {
                            "verdict": verdict,
                            "verification_score": state.get("verification_score", 0.0),
                            "conflict_counts": state.get("conflict_counts", {}),
                            "extracted_claims": state.get("extracted_claims", []),
                            "violations": state.get("violations", []),
                            "latency_ms": state.get("verification_latency_ms", 0.0),
                            "node": "verify_node",
                        },
                    )
                    if verdict == "revise" and state.get("attempts", 0) < 2:
                        yield format_sse_chunk(
                            "revision_triggered",
                            {
                                "attempt": state.get("attempts", 0),
                                "verification_score": state.get("verification_score", 0.0),
                                "violations": state.get("violations", []),
                                "node": "verify_node",
                            },
                        )

                elif node_name == "publish_node":
                    yield format_sse_chunk("answer_publish", _build_terminal_payload(state, start_total))

                elif node_name == "abstain_node":
                    if state.get("route") != "education":
                        reason = "out_of_scope"
                    elif not state.get("evidence_ok", False):
                        reason = "insufficient_evidence"
                    else:
                        reason = "verification_failed"
                    payload = _build_terminal_payload(state, start_total)
                    payload["reason"] = reason
                    yield format_sse_chunk("answer_abstain", payload)

        trace_box.update({
            "answer": state.get("answer", ""),
            "route": state.get("route"),
            "verdict": state.get("verdict"),
        })
