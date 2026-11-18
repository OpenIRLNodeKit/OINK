// SPDX-FileCopyrightText: 2026 OpenIRLNodeKit contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { SceneSource } from '../../lib/api';
import ControllerBoard from './ControllerBoard';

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

function props(overrides: Partial<ComponentProps<typeof ControllerBoard>> = {}) {
  return {
    sources: [camera, overlay],
    loading: false,
    pending: null,
    onToggleMute: vi.fn(),
    onToggleVisibility: vi.fn(),
    onVolume: vi.fn(),
    ...overrides,
  };
}

describe('ControllerBoard', () => {
  it('renders a row per source', () => {
    render(<ControllerBoard {...props()} />);
    expect(screen.getAllByTestId('controller-row')).toHaveLength(2);
    expect(screen.getByText('Camera')).toBeInTheDocument();
    expect(screen.getByText('Overlay')).toBeInTheDocument();
  });

  it('calls the mute, visibility, and both handlers', async () => {
    const user = userEvent.setup();
    const handlers = props();
    render(<ControllerBoard {...handlers} />);

    await user.click(screen.getByRole('button', { name: 'Mute Camera' }));
    expect(handlers.onToggleMute).toHaveBeenCalledWith('Camera');

    await user.click(screen.getByRole('button', { name: 'Hide Camera' }));
    expect(handlers.onToggleVisibility).toHaveBeenCalledWith('Camera');
  });

  it('disables audio controls for sources without an input', () => {
    render(<ControllerBoard {...props()} />);
    const overlayRow = screen.getAllByTestId('controller-row')[1];
    expect(
      within(overlayRow).getByRole('button', { name: 'Mute Overlay' }),
    ).toBeDisabled();
  });

  it('commits volume on release', () => {
    const handlers = props();
    render(<ControllerBoard {...handlers} />);
    const slider = screen.getByRole('slider', { name: 'Volume for Camera' });
    fireEvent.change(slider, { target: { value: '-20' } });
    fireEvent.pointerUp(slider);
    expect(handlers.onVolume).toHaveBeenCalledWith('Camera', -20);
  });

  it('renders empty and loading states', () => {
    render(<ControllerBoard {...props({ sources: [], loading: true })} />);
    expect(screen.getByText('Loading sources…')).toBeInTheDocument();
    render(<ControllerBoard {...props({ sources: [], loading: false })} />);
    expect(screen.getByText('No sources in this scene.')).toBeInTheDocument();
  });
});
