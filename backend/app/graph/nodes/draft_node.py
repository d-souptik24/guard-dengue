"""
GuardDengue — LangGraph Node: SLM Clinical Draft Generation (Zone 3)
"""
from typing import Any
from app.schemas.state import DengueGraphState
from app.models.factory import slm_provider

SYSTEM_PROMPT = (
    "You are GuardDengue, an assistant that answers dengue questions using only the provided WHO 2025 dengue guideline excerpts. "
    "Do not bring in outside guidelines or guess dosages. "
    "Never recommend NSAIDs (such as aspirin, ibuprofen, diclofenac, or Combiflam). "
    "If the provided excerpts do not cover the question, say so clearly and advise seeing a doctor."
)

def draft_node(state: DengueGraphState) -> dict[str, Any]:
    evidence_texts = []
    for c in state.get("evidence", []):
        content = c.get("content", "")
        meta = c.get("metadata", {})
        source = meta.get("source", "Guideline")
        evidence_texts.append(f"[{source}]: {content}")
        
    context_str = "\n\n".join(evidence_texts)
    language = state.get("language", "en")
    lang_instruction = (
        "Reply in natural Bengali (বাংলা)." if language == "bn" else "Reply in plain English."
    )

    attempts_so_far = state.get("attempts", 0)
    revision_note = ""
    if attempts_so_far > 0:
        violations = state.get("violations", [])
        conflict_counts = state.get("conflict_counts", {})
        feedback_parts = []
        if violations:
            feedback_parts.append(f"Fix these violations: {'; '.join(violations)}.")
        if conflict_counts.get("context_conflicts", 0) > 0:
            feedback_parts.append("Remove or revise any claims not directly supported by the WHO 2025 excerpts.")
        feedback = " ".join(feedback_parts) or "Make sure every claim is strictly grounded in the WHO 2025 excerpts."
        revision_note = f"\n\nRevision Feedback (Attempt {attempts_so_far + 1}): {feedback}"

    prompt = (
        f"Question: {state['question']}\n\n"
        f"WHO 2025 Guideline Excerpts:\n{context_str}\n\n"
        f"Answer using only the WHO 2025 guideline excerpts above. "
        f"Do not bring in outside guidelines or guess dosages, and never recommend NSAIDs (aspirin, ibuprofen, diclofenac, Combiflam). "
        f"If the excerpts do not cover the question, say so and advise seeing a doctor. "
        f"{lang_instruction}{revision_note}"
    )

    attempts = attempts_so_far + 1
    result = slm_provider.generate(prompt=prompt, system_prompt=SYSTEM_PROMPT)

    trace_step = {
        "node": "draft_node",
        "attempt": attempts,
        "model": result.model_name,
        "completion_tokens": result.completion_tokens,
        "thinking_tokens": result.thinking_tokens,
        "latency_ms": result.latency_ms,
        "thinking_trace": result.thinking_trace
    }

    token_usage = {
        "prompt_tokens": result.prompt_tokens,
        "completion_tokens": result.completion_tokens,
        "thinking_tokens": result.thinking_tokens
    }

    return {
        "draft": result.text,
        "attempts": attempts,
        "generation_latency_ms": result.latency_ms,
        "token_usage": token_usage,
        "trace_steps": [trace_step],
    }
