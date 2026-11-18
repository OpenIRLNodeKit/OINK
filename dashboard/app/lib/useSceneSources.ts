// SPDX-FileCopyrightText: 2026 OpenIRLNodeKit contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getSceneSources,
  setIngestMute,
  setInputVolume,
  setSceneSourceVisible,
  type SceneSource,
} from './api';
import { useIntervalPolling } from './useIntervalPolling';

// Per-source control state for the controller board. Polled so external OBS
// changes stay in sync, with an optimistic flip and a revert/resync on failure.
// Mute and volume are input-level (all scenes); visibility belongs to the
// scene item.
const POLL_INTERVAL_MS = 4000;

export interface UseSceneSourcesResult {
  scene: string;
  sources: SceneSource[];
  loading: boolean;
  error: string | null;
  pending: string | null;
  toggleMute: (name: string) => Promise<void>;
  toggleVisibility: (name: string) => Promise<void>;
  setVolume: (name: string, volumeDb: number) => Promise<void>;
}

function message(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : fallback;
}

export function useSceneSources(sceneName: string): UseSceneSourcesResult {
  const [scene, setScene] = useState('');
  const [sources, setSources] = useState<SceneSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  const sceneRef = useRef(sceneName);
  const pendingRef = useRef<string | null>(null);
  const sourcesRef = useRef(sources);
  const previousScene = useRef(sceneName);
  // Bumped whenever a mutation starts so a poll that began before the mutation
  // cannot overwrite the optimistic state with pre-change data.
  const mutationVersion = useRef(0);
  useEffect(() => {
    sceneRef.current = sceneName;
    sourcesRef.current = sources;
  });

  const setPendingKey = (key: string | null) => {
    if (key) mutationVersion.current += 1;
    pendingRef.current = key;
    setPending(key);
  };

  const patch = useCallback((name: string, values: Partial<SceneSource>) => {
    setSources((prev) =>
      prev.map((s) => (s.name === name ? { ...s, ...values } : s)),
    );
  }, []);

  const load = useCallback(async (force = false) => {
    if (!force && pendingRef.current) return;
    const wanted = sceneRef.current;
    const version = mutationVersion.current;
    try {
      const data = await getSceneSources(wanted || undefined);
      if (sceneRef.current !== wanted) return; // scene switched mid-flight
      if (mutationVersion.current !== version) return; // mutation started mid-flight
      sourcesRef.current = data.sources;
      setScene(data.scene);
      setSources(data.sources);
      setError(null);
    } catch (e) {
      setError(message(e, 'Failed to load scene sources'));
    } finally {
      setLoading(false);
    }
  }, []);

  useIntervalPolling(load, POLL_INTERVAL_MS);

  // Reload immediately when the operator switches scene, instead of waiting
  // for the next poll.
  useEffect(() => {
    if (previousScene.current === sceneName) return;
    previousScene.current = sceneName;
    setSources([]);
    setLoading(true);
    void load(true);
  }, [sceneName, load]);

  const find = useCallback(
    (name: string) => sourcesRef.current.find((s) => s.name === name),
    [],
  );

  const flip = useCallback(
    async (name: string, field: 'muted' | 'visible') => {
      const current = find(name);
      const value = current?.[field];
      if (typeof value !== 'boolean') return;
      const next = !value;
      setPendingKey(`${name}:${field}`);
      setError(null);
      patch(name, { [field]: next });
      try {
        if (field === 'muted') await setIngestMute(name, next);
        else await setSceneSourceVisible(sceneRef.current, name, next);
      } catch (e) {
        patch(name, { [field]: value });
        setError(message(e, `Failed to update ${field} for "${name}"`));
      } finally {
        setPendingKey(null);
      }
    },
    [find, patch],
  );

  const toggleMute = useCallback(
    (name: string) => flip(name, 'muted'),
    [flip],
  );
  const toggleVisibility = useCallback(
    (name: string) => flip(name, 'visible'),
    [flip],
  );

  const setVolume = useCallback(
    async (name: string, volumeDb: number) => {
      const current = find(name);
      if (!current || typeof current.volumeDb !== 'number') return;
      setPendingKey(`${name}:volume`);
      setError(null);
      patch(name, { volumeDb });
      try {
        await setInputVolume(name, volumeDb);
      } catch (e) {
        patch(name, { volumeDb: current.volumeDb });
        setError(message(e, `Failed to set volume for "${name}"`));
      } finally {
        setPendingKey(null);
      }
    },
    [find, patch],
  );

  return {
    scene,
    sources,
    loading,
    error,
    pending,
    toggleMute,
    toggleVisibility,
    setVolume,
  };
}
