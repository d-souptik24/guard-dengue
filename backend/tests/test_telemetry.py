"""
GuardDengue — Unit Tests: Optional Telemetry Initialization
"""
import builtins
import sys
import types

from app.core.telemetry import init_telemetry, pipeline_trace_span


def test_init_telemetry_disabled_returns_false():
    assert init_telemetry(
        enabled=False,
        endpoint="http://localhost:6006/v1/traces",
        project_name="guard-dengue",
    ) is False


def test_init_telemetry_missing_package_fails_gracefully(monkeypatch):
    real_import = builtins.__import__

    def _missing_phoenix(name, *args, **kwargs):
        if name == "phoenix" or name.startswith("phoenix."):
            raise ImportError("phoenix.otel not installed")
        return real_import(name, *args, **kwargs)

    monkeypatch.setattr(builtins, "__import__", _missing_phoenix)

    assert init_telemetry(
        enabled=True,
        endpoint="http://localhost:6006/v1/traces",
        project_name="guard-dengue",
    ) is False


def test_init_telemetry_offline_phoenix_fails_gracefully(monkeypatch):
    fake_phoenix = types.ModuleType("phoenix")
    fake_otel = types.ModuleType("phoenix.otel")

    def _offline_register(**kwargs):
        raise ConnectionError("Phoenix collector offline")

    fake_otel.register = _offline_register
    fake_phoenix.otel = fake_otel
    monkeypatch.setitem(sys.modules, "phoenix", fake_phoenix)
    monkeypatch.setitem(sys.modules, "phoenix.otel", fake_otel)

    assert init_telemetry(
        enabled=True,
        endpoint="http://localhost:6006/v1/traces",
        project_name="guard-dengue",
    ) is False


def test_init_telemetry_enabled_registers_when_available(monkeypatch):
    recorded: dict[str, object] = {}
    fake_phoenix = types.ModuleType("phoenix")
    fake_otel = types.ModuleType("phoenix.otel")

    def _ok_register(**kwargs):
        recorded.update(kwargs)

    fake_otel.register = _ok_register
    fake_phoenix.otel = fake_otel
    monkeypatch.setitem(sys.modules, "phoenix", fake_phoenix)
    monkeypatch.setitem(sys.modules, "phoenix.otel", fake_otel)

    assert init_telemetry(
        enabled=True,
        endpoint="http://localhost:6006/v1/traces",
        project_name="guard-dengue",
    ) is True
    assert recorded == {
        "project_name": "guard-dengue",
        "endpoint": "http://localhost:6006/v1/traces",
        "auto_instrument": True,
    }


def test_pipeline_trace_span_populates_io_without_error():
    with pipeline_trace_span("What are dengue warning signs?") as trace_box:
        trace_box.update({"answer": "Seek care for abdominal pain.", "route": "education", "verdict": "pass"})
    assert trace_box["route"] == "education"
