'use client';
// SPDX-FileCopyrightText: 2026 OpenIRLNodeKit contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getObsWebSocketInfo,
  getObsWebSocketStatus,
  setObsWebSocketLan,
  type ObsWebSocketInfo,
  type ObsWebSocketStatus,
} from '../../lib/api';
import { useIntervalPolling } from '../../lib/useIntervalPolling';
import { Button, Field, Input, SecretField, Toggle } from '../ui';

const STATUS_MS = 5000;

interface Notice {
  tone: 'ok' | 'error';
  text: string;
}

export default function ObsWebSocketCard() {
  const [info, setInfo] = useState<ObsWebSocketInfo | null>(null);
  const [status, setStatus] = useState<ObsWebSocketStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lanBusy, setLanBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const probing = useRef(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setInfo(await getObsWebSocketInfo());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load OBS websocket credentials');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Full identify + GetVersion probe: "connected" means OBS accepted this
  // node's websocket password, not that a stream is live.
  const probe = useCallback(async () => {
    if (probing.current) return;
    probing.current = true;
    try {
      setStatus(await getObsWebSocketStatus());
    } catch {
      setStatus({ connected: false, obsVersion: null, obsWebSocketVersion: null });
    } finally {
      probing.current = false;
    }
  }, []);
  useIntervalPolling(probe, STATUS_MS);

  const handleLan = async (enabled: boolean) => {
    setLanBusy(true);
    setNotice(null);
    try {
      const lanEnabled = await setObsWebSocketLan(enabled);
      setInfo((current) => (current ? { ...current, lanEnabled } : current));
      setNotice({ tone: 'ok', text: lanEnabled ? 'LAN access enabled' : 'LAN access disabled' });
    } catch (e) {
      setNotice({ tone: 'error', text: e instanceof Error ? e.message : 'Failed to update LAN access' });
    } finally {
      setLanBusy(false);
    }
  };

  if (loading) {
    return <p className="text-xs text-text-secondary">Loading OBS websocket info…</p>;
  }

  if (error || !info) {
    return (
      <div className="space-y-3">
        <p className="text-xs font-medium text-danger" role="alert">
          {error || 'OBS websocket credentials unavailable'}
        </p>
        <Button variant="secondary" size="sm" onClick={() => void refresh()}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-xs" role="status">
        <span
          className={`h-2 w-2 rounded-full ${status?.connected ? 'bg-success' : 'bg-danger'}`}
          aria-hidden="true"
        />
        <span className="font-semibold text-text-primary">
          {status === null ? 'Checking…' : status.connected ? 'Connected' : 'Disconnected'}
        </span>
        {status?.connected && (
          <span className="text-text-secondary">
            OBS {status.obsVersion || 'unknown'} · obs-websocket{' '}
            {status.obsWebSocketVersion || 'unknown'}
          </span>
        )}
      </div>

      <Field
        label="Server URL"
        htmlFor="obs-ws-url"
        hint="Dial this from third-party OBS control tools. Other machines need the LAN toggle below."
      >
        <Input id="obs-ws-url" readOnly value={info.url} className="font-mono" />
      </Field>

      <SecretField
        id="obs-ws-password"
        label="Password"
        value={info.password}
        hint="Use this in third-party OBS control tools."
      />

      <Toggle
        label="Allow LAN access"
        description="Private networks only (RFC1918 / ULA / link-local). Off keeps 4455 loopback-only."
        checked={info.lanEnabled}
        disabled={lanBusy}
        onChange={(e) => void handleLan(e.target.checked)}
      />

      {notice && (
        <p
          className={`text-xs font-medium ${notice.tone === 'ok' ? 'text-success' : 'text-danger'}`}
          role={notice.tone === 'error' ? 'alert' : 'status'}
        >
          {notice.text}
        </p>
      )}
    </div>
  );
}
