#!/usr/bin/python3
# SPDX-FileCopyrightText: 2026 OpenIRLNodeKit contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Refresh the dashboard CSP hashes in nginx.conf from the installed index.html.

The SPA's index.html carries inline bootstrap scripts, so nginx.conf holds a
sha256 per script. Copying a new web build without regenerating those hashes
serves a blank page (CSP blocks the bootstrap, React never mounts).

`oink setup` already renders the hashes; this helper covers ad-hoc copies and is
run automatically by oink-nginx.service (ExecStartPre) and oink-web-csp.path
(watches the installed web root).

Security ceiling: this trusts whatever is in the installed index.html. Anyone who
can write the web root can get their inline script hashed in, so the web root
must stay owned by the stack runtime user and out of reach of the nginx workers.

Usage: refresh-web-csp.py [--stack DIR] [--check] [--no-reload]
  --check      report staleness only (exit 1 when stale), never write
  --no-reload  write nginx.conf only; do not test/reload nginx (ExecStartPre)
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import os
import pathlib
import re
import subprocess
import sys

# Same expressions as scripts/stack.py::_csp_script_src so `oink setup` and this
# helper always agree.
SCRIPT_RE = re.compile(r"<script\b(?![^>]*\bsrc=)[^>]*>(.*?)</script>", re.I | re.S)
HEADER_RE = re.compile(
    r"(add_header Content-Security-Policy \"default-src 'self'; script-src )[^;]+;"
)

DEFAULT_STACK = pathlib.Path(
    os.environ.get("OINK_STACK_DIR", "/home/obsuser/oink/stack")
)


def csp_script_src(html: str) -> str | None:
    """'self' plus a sha256 per inline script in the SPA's index.html."""
    hashes = [
        "'sha256-" + base64.b64encode(hashlib.sha256(m.group(1).encode()).digest()).decode() + "'"
        for m in SCRIPT_RE.finditer(html)
    ]
    if not hashes:
        return None
    return " ".join(["'self'", *hashes])


def rewrite_conf(conf_text: str, script_src: str) -> str | None:
    """nginx.conf with the dashboard script-src replaced, or None if no header."""
    new, count = HEADER_RE.subn(lambda m: m.group(1) + script_src + ";", conf_text, count=1)
    return new if count == 1 else None


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--stack", type=pathlib.Path, default=DEFAULT_STACK)
    parser.add_argument("--check", action="store_true", help="report only; exit 1 when stale")
    parser.add_argument("--no-reload", action="store_true", help="never test/reload nginx")
    args = parser.parse_args(argv)

    index = args.stack / "web" / "build" / "client" / "index.html"
    conf = args.stack / "nginx.conf"
    if not index.is_file():
        print(f"skip: no installed index.html at {index}")
        return 0
    if not conf.is_file():
        print(f"skip: no nginx.conf at {conf}")
        return 0

    script_src = csp_script_src(index.read_text(encoding="utf-8", errors="replace"))
    if script_src is None:
        print("skip: index.html has no inline scripts")
        return 0
    text = conf.read_text(encoding="utf-8")
    new = rewrite_conf(text, script_src)
    if new is None:
        print("skip: dashboard Content-Security-Policy header not found", file=sys.stderr)
        return 0
    if new == text:
        print("csp current")
        return 0
    if args.check:
        print("csp stale: nginx.conf hashes do not match the installed index.html")
        return 1

    conf.write_text(new, encoding="utf-8")
    print("csp updated")
    if args.no_reload:
        return 0
    test = subprocess.run(
        ["/usr/sbin/nginx", "-t", "-c", str(conf)], capture_output=True, text=True
    )
    if test.returncode != 0:
        print(f"nginx -t failed, config updated but not applied:\n{test.stderr}", file=sys.stderr)
        return 1
    subprocess.run(["systemctl", "reload-or-restart", "oink-nginx"], check=False)
    return 0


if __name__ == "__main__":
    sys.exit(main())
