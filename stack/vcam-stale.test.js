'use strict';
// SPDX-FileCopyrightText: 2026 OpenIRLNodeKit contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

// Stale virtual-camera fd detection: OBS forks helpers that inherit the vcam
// device; only same-uid non-OBS holders may be cleared before a retry.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const STACK = fs.mkdtempSync(path.join(os.tmpdir(), 'oink-vcam-'));
fs.mkdirSync(path.join(STACK, 'noalbs'), { recursive: true });
fs.writeFileSync(path.join(STACK, 'noalbs', 'config.json'), JSON.stringify({ software: { password: 'x' } }));
process.env.OINK_STACK_DIR = STACK;
const { staleVcamHolders } = require('./obs-bridge.js');

function fakeProc(proc, pid, comm, fdTargets) {
  const base = path.join(proc, String(pid));
  fs.mkdirSync(path.join(base, 'fd'), { recursive: true });
  fs.writeFileSync(path.join(base, 'comm'), `${comm}\n`);
  fdTargets.forEach((target, i) => fs.symlinkSync(target, path.join(base, 'fd', String(i))));
}

test('returns nothing for an empty proc tree', () => {
  fs.mkdirSync(path.join(STACK, 'proc-empty'), { recursive: true });
  assert.deepStrictEqual(staleVcamHolders(path.join(STACK, 'proc-empty')), []);
});

test('finds forked helpers holding the vcam device, skips OBS and other fds', () => {
  const proc = path.join(STACK, 'proc');
  fakeProc(proc, 100, 'obs', ['/dev/video0']); // legitimate writer, never killed
  fakeProc(proc, 101, 'ThreadPoolSingl', ['/dev/null', '/dev/video0']);
  fakeProc(proc, 102, 'ffmpeg', ['/dev/null']);
  fakeProc(proc, 103, 'obs-browser-pag', ['/dev/video0']);
  fs.mkdirSync(path.join(proc, 'not-a-pid'), { recursive: true });
  assert.deepStrictEqual(staleVcamHolders(proc).sort((a, b) => a - b), [101, 103]);
});

test('survives a pid that vanished mid-scan', () => {
  const proc = path.join(STACK, 'proc-race');
  fakeProc(proc, 200, 'helper', ['/dev/video0']);
  fs.unlinkSync(path.join(proc, '200', 'comm'));
  assert.deepStrictEqual(staleVcamHolders(proc), []);
});
