'use client';
// SPDX-FileCopyrightText: 2026 OpenIRLNodeKit contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import ControllerBoard from '../components/islands/ControllerBoard';
import NoalbsToggle from '../components/islands/NoalbsToggle';
import SceneSwitcher from '../components/islands/SceneSwitcher';
import { useNoalbs } from '../lib/useNoalbs';
import { useObsScenes } from '../lib/useObsScenes';
import { useSceneSources } from '../lib/useSceneSources';

export default function Controller() {
  const obsScenes = useObsScenes();
  const noalbs = useNoalbs();
  const controls = useSceneSources(obsScenes.current);
  const sceneLabel = controls.scene || obsScenes.current || 'active scene';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Controller</h2>
          <p className="mt-0.5 text-sm text-text-secondary">
            Mute, show, and tune every source in the active scene.
          </p>
        </div>
        <NoalbsToggle
          running={noalbs.running}
          pending={noalbs.pending}
          error={noalbs.error}
          onToggle={noalbs.toggle}
        />
      </div>

      <div className="surface p-5">
        <h3 className="text-sm font-semibold tracking-tight">Scenes</h3>
        <p className="mt-0.5 text-[13px] text-text-secondary">
          Switch the active OBS scene.
        </p>
        <div className="mt-4">
          <SceneSwitcher
            {...obsScenes}
            managedScenes={noalbs.managedScenes}
            managedActive={noalbs.active}
            grid
          />
        </div>
      </div>

      <div className="surface p-5">
        <div className="pb-4">
          <h3 className="text-sm font-semibold tracking-tight">Sources</h3>
          <p className="mt-0.5 text-[13px] text-text-secondary">{sceneLabel}</p>
        </div>

        <ControllerBoard
          sources={controls.sources}
          loading={controls.loading}
          pending={controls.pending}
          onToggleMute={controls.toggleMute}
          onToggleVisibility={controls.toggleVisibility}
          onVolume={controls.setVolume}
        />

        {controls.error && (
          <p className="mt-3 text-xs text-danger" role="alert" aria-live="polite">
            {controls.error}
          </p>
        )}
      </div>

      <p className="text-[11px] text-text-faint">
        Mute and volume are input-level and apply in every scene. Visibility
        applies to this scene only.
      </p>
    </div>
  );
}
