# SPDX-FileCopyrightText: 2026 OpenIRLNodeKit contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Tests for the dashboard CSP refresh helper and its systemd wiring.

A web build copied without regenerating nginx.conf's inline-script hashes serves
a blank page (CSP blocks the SPA bootstrap), so the helper must be exact,
idempotent, and reachable from both the nginx unit and the path watcher.
"""

from __future__ import annotations

import base64
import hashlib
import importlib.util
import pathlib

import stack

SCRIPT_DIR = pathlib.Path(__file__).resolve().parent.parent / "scripts"
TEMPLATES = SCRIPT_DIR / "templates"
INDEX = "<html><body><script>boot()</script><script>stream()</script></body></html>"
HEADER = (
    '    add_header Content-Security-Policy "default-src \'self\'; '
    "script-src 'self' 'sha256-stale='; style-src 'self';" " always;\n"
)


def _load_helper():
    spec = importlib.util.spec_from_file_location(
        "refresh_web_csp", TEMPLATES / "refresh-web-csp.py"
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _stack_dir(tmp_path: pathlib.Path, index: str | None = INDEX) -> pathlib.Path:
    web_root = tmp_path / "web" / "build" / "client"
    web_root.mkdir(parents=True)
    if index is not None:
        (web_root / "index.html").write_text(index)
    (tmp_path / "nginx.conf").write_text(HEADER, encoding="utf-8")
    return tmp_path


def _hashes(html: str) -> list[str]:
    return [
        "sha256-" + base64.b64encode(hashlib.sha256(part.encode()).digest()).decode()
        for part in ("boot()", "stream()")
    ]


def test_csp_script_src_matches_stack_py(tmp_path, capsys):
    web_csp = _load_helper()
    value = web_csp.csp_script_src(INDEX)
    assert value == " ".join(["'self'", *[f"'{h}'" for h in _hashes(INDEX)]])
    assert stack._csp_script_src(_stack_dir(tmp_path) / "web" / "build" / "client") == value


def test_rewrite_only_touches_dashboard_header():
    web_csp = _load_helper()
    out = web_csp.rewrite_conf(HEADER, "'self' 'sha256-new='")
    assert "script-src 'self' 'sha256-new='" in out
    assert "sha256-stale" not in out
    assert "style-src 'self';" in out  # untouched


def test_main_updates_then_is_idempotent(tmp_path, capsys):
    web_csp = _load_helper()
    stack_dir = _stack_dir(tmp_path)
    assert web_csp.main(["--stack", str(stack_dir), "--no-reload"]) == 0
    conf = (stack_dir / "nginx.conf").read_text()
    for digest in _hashes(INDEX):
        assert digest in conf
    assert "csp updated" in capsys.readouterr().out

    assert web_csp.main(["--stack", str(stack_dir), "--no-reload"]) == 0
    assert "csp current" in capsys.readouterr().out


def test_check_reports_stale_without_writing(tmp_path, capsys):
    web_csp = _load_helper()
    stack_dir = _stack_dir(tmp_path)
    assert web_csp.main(["--stack", str(stack_dir), "--check"]) == 1
    assert "csp stale" in capsys.readouterr().out
    assert "sha256-stale" in (stack_dir / "nginx.conf").read_text()


def test_missing_index_or_header_is_a_noop(tmp_path, capsys):
    web_csp = _load_helper()
    no_index = _stack_dir(tmp_path / "a", index=None)
    assert web_csp.main(["--stack", str(no_index), "--check"]) == 0
    assert "skip: no installed index.html" in capsys.readouterr().out

    no_header = _stack_dir(tmp_path / "b")
    (no_header / "nginx.conf").write_text("worker_processes 1;\n")
    assert web_csp.main(["--stack", str(no_header), "--check"]) == 0
    capsys.readouterr()
    assert (no_header / "nginx.conf").read_text() == "worker_processes 1;\n"


def test_nginx_unit_refreshes_csp_before_start(cfg):
    unit = stack._render_unit(cfg, "oink-nginx.service")
    assert "ExecStartPre=-" in unit
    assert "refresh-web-csp.py --stack" in unit
    assert "$STACK_DIR" not in unit


def test_path_unit_watches_installed_web_root():
    path_unit = (TEMPLATES / "oink-web-csp.path").read_text()
    assert "PathChanged=$STACK_DIR/web/build/client" in path_unit
    assert "Unit=oink-web-csp.service" in path_unit
    service = (TEMPLATES / "oink-web-csp.service").read_text()
    assert "ExecStart=$OINK_LIBEXEC/refresh-web-csp.py --stack $STACK_DIR" in service


def test_unit_path_keeps_known_suffixes():
    assert stack._unit_path("oink-nginx") == pathlib.Path(
        "/etc/systemd/system/oink-nginx.service"
    )
    assert stack._unit_path("oink-web-csp.path") == pathlib.Path(
        "/etc/systemd/system/oink-web-csp.path"
    )
