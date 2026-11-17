'use strict';
// SPDX-FileCopyrightText: 2026 OpenIRLNodeKit contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

// Dashboard connection-info helper: reads the same NOALBS password the bridge
// authenticates with and reflects the firewall's LAN marker.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const STACK = fs.mkdtempSync(path.join(os.tmpdir(), 'oink-obs-info-'));
fs.mkdirSync(path.join(STACK, 'noalbs'), { recursive: true });
const CONFIG = path.join(STACK, 'noalbs', 'config.json');
fs.writeFileSync(CONFIG, JSON.stringify({ software: { password: 'test-password' } }));

process.env.OINK_STACK_DIR = STACK;
delete process.env.OBS_WS_PASSWORD;
const { getObsWebSocketInfo } = require('./obs-bridge.js');

test('returns the URL and password used by the bridge', () => {
  const info = getObsWebSocketInfo();
  assert.strictEqual(info.host, '127.0.0.1');
  assert.strictEqual(info.port, 4455);
  assert.strictEqual(info.url, 'ws://127.0.0.1:4455');
  assert.strictEqual(info.password, 'test-password');
  assert.strictEqual(info.lanEnabled, true);
});

test('URL follows the host the dashboard was opened on', () => {
  assert.strictEqual(getObsWebSocketInfo('192.168.8.122:8305').url,
    'ws://192.168.8.122:4455');
  assert.strictEqual(getObsWebSocketInfo('oink.example.com').url,
    'ws://oink.example.com:4455');
  assert.strictEqual(getObsWebSocketInfo('[fe80::1]:8305').url,
    'ws://[fe80::1]:4455');
});

test('https proxying yields wss', () => {
  assert.strictEqual(getObsWebSocketInfo('oink.example.com', 'https').url,
    'wss://oink.example.com:4455');
});

test('junk host header falls back to loopback', () => {
  assert.strictEqual(getObsWebSocketInfo('evil.com/<script>').url, 'ws://127.0.0.1:4455');
});

test('OBS_WS_PUBLIC_URL wins (odd port forward, TLS terminator)', () => {
  process.env.OBS_WS_PUBLIC_URL = 'wss://oink.example.com:8443/ws';
  assert.strictEqual(getObsWebSocketInfo('192.168.8.122:8305').url,
    'wss://oink.example.com:8443/ws');
  delete process.env.OBS_WS_PUBLIC_URL;
});

test('LAN marker disables LAN exposure', () => {
  const marker = path.join(STACK, 'obs-ws-lan.disabled');
  fs.writeFileSync(marker, '1\n');
  assert.strictEqual(getObsWebSocketInfo().lanEnabled, false);
  fs.rmSync(marker);
});

test('missing password throws (setup not run)', () => {
  fs.writeFileSync(CONFIG, JSON.stringify({ software: {} }));
  assert.throws(() => getObsWebSocketInfo(), /password unavailable/);
});
