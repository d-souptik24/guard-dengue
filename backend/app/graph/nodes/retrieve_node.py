"""
GuardDengue — LangGraph Node: Knowledge Base Retrieval (Zone 4)
"""
from typing import Any
from app.schemas.state import DengueGraphState
from app.retrieval.engine import retrieval_engine

def retrieve_node(state: DengueGraphState) -> dict[str, Any]:
    chunks, ok, coverage, reason_codes, requested_scope, latency = retrieval_engine.retrieve(
        state["question"], top_k=5, return_details=True
    )

    try:
        from opentelemetry import trace

        span = trace.get_current_span()
        if span:
            span.set_attribute("guarddengue.coverage_status", coverage)
            span.set_attribute("guarddengue.chunk_ids", [c.id for c in chunks])
            span.set_attribute("guarddengue.top_scores", [c.score for c in chunks])
    except Exception:
        pass

    serialized_chunks = [chunk.model_dump() for chunk in chunks]

    trace_step = {
        "node": "retrieve_node",
        "evidence_count": len(chunks),
        "evidence_ok": ok,
        "coverage_status": coverage,
        "coverage_reason_codes": reason_codes,
        "requested_scope": requested_scope,
        "latency_ms": latency,
    }

    return {
        "evidence": serialized_chunks,
        "evidence_ok": ok,
        "coverage_status": coverage,
        "coverage_reason_codes": reason_codes,
        "retrieval_latency_ms": latency,
        "trace_steps": [trace_step],
    }
