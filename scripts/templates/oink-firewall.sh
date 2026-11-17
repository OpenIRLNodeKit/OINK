#!/bin/sh
# SPDX-FileCopyrightText: 2026 OpenIRLNodeKit contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# OpenIRLNodeKit port guard.
#
# Two services cannot be confined to loopback by their own bind options:
#   * obs-websocket (4455) has no bind-address option and listens on 0.0.0.0.
#   * x11vnc's `-listen 127.0.0.1` still opens an IPv6 wildcard listener on 5900.
# x11vnc stays loopback-only. obs-websocket is reachable from private LAN
# ranges by default (dashboard "LAN access" toggle); when the dashboard writes
# $STACK_DIR/obs-ws-lan.disabled it falls back to loopback-only. The `inet`
# family covers IPv4 and IPv6 in one table. Idempotent: the table is recreated
# on every run.
set -eu

TABLE=oink
PORTS="5900"
LAN_DISABLED="$STACK_DIR/obs-ws-lan.disabled"

if nft list table inet "$TABLE" >/dev/null 2>&1; then
    nft delete table inet "$TABLE"
fi
nft add table inet "$TABLE"
nft add chain inet "$TABLE" input '{ type filter hook input priority -150 ; policy accept ; }'
for port in $PORTS; do
    nft add rule inet "$TABLE" input iifname != "lo" tcp dport "$port" drop
done
if [ -f "$LAN_DISABLED" ]; then
    nft add rule inet "$TABLE" input iifname != "lo" tcp dport 4455 drop
else
    # shortcut: private ranges only (RFC1918, ULA, link-local), not arbitrary
    # routed subnets; add explicit CIDR config when a routed LAN needs it.
    nft add rule inet "$TABLE" input iifname != "lo" tcp dport 4455 \
        ip saddr != { 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16 } drop
    nft add rule inet "$TABLE" input iifname != "lo" tcp dport 4455 \
        ip6 saddr != { fc00::/7, fe80::/10 } drop
fi
