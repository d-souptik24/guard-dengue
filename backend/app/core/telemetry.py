"""
GuardDengue — Optional Arize Phoenix / OpenTelemetry Instrumentation
"""
from contextlib import contextmanager
import logging
from typing import Any

logger = logging.getLogger("guarddengue.telemetry")


def init_telemetry(enabled: bool, endpoint: str, project_name: str) -> bool:
    """Register Phoenix OTel tracing when enabled; log and return False on failure."""
    if not enabled:
        return False

    try:
        from phoenix.otel import register

        register(
            project_name=project_name,
            endpoint=endpoint,
            auto_instrument=True,
        )
        logger.info("Phoenix tracing initialized (project=%s, endpoint=%s)", project_name, endpoint)
        return True
    except Exception as exc:
        logger.warning("Phoenix tracing unavailable (%s); continuing without telemetry", exc)
        return False


def _set_io_attrs(span: Any, question: str | None = None, answer: str | None = None, route: str | None = None, verdict: str | None = None) -> None:
    if span is None:
        return
    if question is not None:
        span.set_attribute("input.value", question)
    if answer is not None:
        span.set_attribute("output.value", answer)
    if route is not None:
        span.set_attribute("guarddengue.route", route)
    if verdict is not None:
        span.set_attribute("guarddengue.verdict", verdict)


@contextmanager
def pipeline_trace_span(question: str):
    """Wrap pipeline execution in an OpenInference CHAIN span and annotate the root HTTP span."""
    try:
        from opentelemetry import trace

        parent_span = trace.get_current_span()
        _set_io_attrs(parent_span, question=question)
        tracer = trace.get_tracer("guarddengue.pipeline")
        with tracer.start_as_current_span("guarddengue.pipeline") as span:
            span.set_attribute("openinference.span.kind", "CHAIN")
            _set_io_attrs(span, question=question)
            state_box: dict[str, Any] = {}
            yield state_box
            if state_box:
                _set_io_attrs(
                    span,
                    answer=state_box.get("answer"),
                    route=state_box.get("route"),
                    verdict=state_box.get("verdict"),
                )
                _set_io_attrs(
                    parent_span,
                    answer=state_box.get("answer"),
                    route=state_box.get("route"),
                    verdict=state_box.get("verdict"),
                )
    except Exception:
        yield {}
