'use client';
// SPDX-FileCopyrightText: 2026 OpenIRLNodeKit contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect, useState } from 'react';
import type { SceneSource } from '../../lib/api';
import { Button } from '../ui';

export interface ControllerBoardProps {
  sources: SceneSource[];
  loading: boolean;
  pending: string | null;
  onToggleMute: (name: string) => void;
  onToggleVisibility: (name: string) => void;
  onVolume: (name: string, volumeDb: number) => void;
}

function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 9v6h3.5L12 19V5L7.5 9H4z" />
      {muted ? (
        <path d="M16 9.5l5 5M21 9.5l-5 5" />
      ) : (
        <>
          <path d="M15.5 9a4 4 0 010 6" />
          <path d="M18 6.5a7.5 7.5 0 010 11" />
        </>
      )}
    </svg>
  );
}

function EyeIcon({ hidden }: { hidden: boolean }) {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.75" />
      {hidden && <path d="M4 4l16 16" />}
    </svg>
  );
}

// Slider commits on release, not on every drag tick: one OBS call per adjustment.
// OBS reports long floats (e.g. -6.0206); round for display and commit.
function roundDb(value: number): number {
  return Math.round(value * 10) / 10;
}

function VolumeSlider({
  label,
  value,
  disabled,
  onCommit,
}: {
  label: string;
  value: number;
  disabled: boolean;
  onCommit: (volumeDb: number) => void;
}) {
  const [draft, setDraft] = useState(roundDb(value));
  useEffect(() => setDraft(roundDb(value)), [value]);
  const commit = () => {
    const next = roundDb(draft);
    if (next !== roundDb(value)) onCommit(next);
  };
  return (
    <label className="flex items-center gap-2 text-[11px] text-text-faint">
      Volume (all scenes)
      <input
        type="range"
        min={-100}
        max={6}
        step={0.1}
        value={draft}
        disabled={disabled}
        aria-label={`Volume for ${label}`}
        onChange={(e) => setDraft(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        className="h-1.5 w-28 cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-50"
      />
      <span className="w-12 tabular text-text-secondary">
        {draft.toFixed(1)} dB
      </span>
    </label>
  );
}

export default function ControllerBoard({
  sources,
  loading,
  pending,
  onToggleMute,
  onToggleVisibility,
  onVolume,
}: ControllerBoardProps) {
  if (loading && sources.length === 0) {
    return (
      <p className="text-sm text-text-faint" aria-live="polite">
        Loading sources…
      </p>
    );
  }

  if (sources.length === 0) {
    return (
      <p className="text-sm text-text-faint" aria-live="polite">
        No sources in this scene.
      </p>
    );
  }

  return (
    <div className="space-y-2 lg:grid lg:grid-cols-2 lg:items-start lg:gap-2 lg:space-y-0">
      {sources.map((source) => {
        const muted = source.muted === true;
        const hidden = source.visible === false;
        const audioReady = typeof source.muted === 'boolean';
        const busy = pending?.startsWith(`${source.name}:`) === true;
        return (
          <div
            key={source.sceneItemId}
            data-testid="controller-row"
            className={`rounded-control bg-bg-card/60 p-3 ring-1 ring-inset transition-opacity ${
              busy ? 'opacity-60' : ''
            } ${hidden ? 'ring-border-subtle' : 'ring-border'}`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-0 flex-1">
                <p
                  className={`truncate text-sm font-medium ${
                    hidden ? 'text-text-faint' : 'text-text-primary'
                  }`}
                >
                  {source.name}
                </p>
                <p className="text-[11px] text-text-faint">
                  {source.kind ?? source.type ?? 'Source'}
                  {hidden ? ' · Hidden' : ''}
                  {muted ? ' · Muted' : ''}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant={muted ? 'warning' : 'secondary'}
                  size="sm"
                  className="px-2"
                  onClick={() => onToggleMute(source.name)}
                  disabled={!audioReady || busy}
                  aria-pressed={muted}
                  aria-label={
                    muted ? `Unmute ${source.name}` : `Mute ${source.name}`
                  }
                  title={
                    audioReady
                      ? 'Mute source (all scenes)'
                      : 'Source has no audio'
                  }
                >
                  <SpeakerIcon muted={muted} />
                </Button>
                <Button
                  variant={hidden ? 'warning' : 'secondary'}
                  size="sm"
                  className="px-2"
                  onClick={() => onToggleVisibility(source.name)}
                  disabled={busy}
                  aria-pressed={hidden}
                  aria-label={
                    hidden ? `Show ${source.name}` : `Hide ${source.name}`
                  }
                  title={
                    hidden ? 'Show in this scene' : 'Hide in this scene'
                  }
                >
                  <EyeIcon hidden={hidden} />
                </Button>
              </div>
            </div>

            {audioReady && typeof source.volumeDb === 'number' && (
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                <VolumeSlider
                  label={source.name}
                  value={source.volumeDb}
                  disabled={busy}
                  onCommit={(db) => onVolume(source.name, db)}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
