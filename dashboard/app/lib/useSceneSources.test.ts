// SPDX-FileCopyrightText: 2026 OpenIRLNodeKit contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from './api';
import type { SceneSource } from './api';
import { useSceneSources } from './useSceneSources';

vi.mock('./api', () => ({
  getSceneSources: vi.fn(),
  setIngestMute: vi.fn(),
  setSceneSourceVisible: vi.fn(),
  setInputVolume: vi.fn(),
}));

const mockedGet = vi.mocked(api.getSceneSources);
const mockedMute = vi.mocked(api.setIngestMute);
const mockedVolume = vi.mocked(api.setInputVolume);

const camera: SceneSource = {
  name: 'Camera',
  sceneItemId: 1,
  kind: 'vlc_source',
  type: 'OBS_SOURCE_TYPE_INPUT',
  visible: true,
  muted: false,
  volumeDb: -6,
};

const overlay: SceneSource = {
  name: 'Overlay',
  sceneItemId: 2,
  kind: null,
  type: 'OBS_SOURCE_TYPE_SCENE',
  visible: true,
  muted: null,
  volumeDb: null,
};

describe('useSceneSources', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedGet.mockResolvedValue({ scene: 'main', sources: [camera, overlay] });
    mockedMute.mockResolvedValue(undefined);
    mockedVolume.mockResolvedValue(undefined);
  });

  it('loads the sources for the scene', async () => {
    const { result } = renderHook(() => useSceneSources('main'));
    await waitFor(() => expect(result.current.sources).toHaveLength(2));
    expect(mockedGet).toHaveBeenCalledWith('main');
    expect(result.current.scene).toBe('main');
  });

  it('optimistically mutes and calls the input-level endpoint', async () => {
    const { result } = renderHook(() => useSceneSources('main'));
    await waitFor(() => expect(result.current.sources).toHaveLength(2));
    await act(async () => {
      await result.current.toggleMute('Camera');
    });
    expect(mockedMute).toHaveBeenCalledWith('Camera', true);
    expect(result.current.sources[0].muted).toBe(true);
  });

  it('reverts and records an error when the OBS call fails', async () => {
    mockedMute.mockRejectedValueOnce(new Error('OBS is unreachable'));
    const { result } = renderHook(() => useSceneSources('main'));
    await waitFor(() => expect(result.current.sources).toHaveLength(2));
    await act(async () => {
      await result.current.toggleMute('Camera');
    });
    expect(result.current.sources[0].muted).toBe(false);
    expect(result.current.error).toContain('OBS is unreachable');
  });

  it('ignores toggles for scene sources without audio', async () => {
    const { result } = renderHook(() => useSceneSources('main'));
    await waitFor(() => expect(result.current.sources).toHaveLength(2));
    await act(async () => {
      await result.current.toggleMute('Overlay');
    });
    expect(mockedMute).not.toHaveBeenCalled();
  });

  it('sets volume', async () => {
    const { result } = renderHook(() => useSceneSources('main'));
    await waitFor(() => expect(result.current.sources).toHaveLength(2));
    await act(async () => {
      await result.current.setVolume('Camera', -20);
    });
    expect(mockedVolume).toHaveBeenCalledWith('Camera', -20);
    expect(result.current.sources[0].volumeDb).toBe(-20);
  });
});
