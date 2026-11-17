// SPDX-FileCopyrightText: 2026 OpenIRLNodeKit contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import ObsWebSocketCard from './ObsWebSocketCard';

vi.mock('../../lib/api', async () => {
  const actual = await vi.importActual<typeof import('../../lib/api')>('../../lib/api');
  return {
    ...actual,
    getObsWebSocketInfo: vi.fn(),
    getObsWebSocketStatus: vi.fn(),
    setObsWebSocketLan: vi.fn(),
  };
});

const INFO: api.ObsWebSocketInfo = {
  host: '127.0.0.1',
  port: 4455,
  url: 'ws://127.0.0.1:4455',
  password: 'super-secret-pw',
  lanEnabled: true,
};

describe('ObsWebSocketCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.getObsWebSocketInfo).mockResolvedValue(INFO);
    vi.mocked(api.getObsWebSocketStatus).mockResolvedValue({
      connected: true,
      obsVersion: '31.0.0',
      obsWebSocketVersion: '5.5.0',
    });
  });

  it('shows the websocket URL, password, and live connection status', async () => {
    render(<ObsWebSocketCard />);

    await screen.findByDisplayValue('ws://127.0.0.1:4455');
    expect(screen.getByDisplayValue('super-secret-pw')).toBeInTheDocument();
    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(screen.getByText(/OBS 31\.0\.0/)).toBeInTheDocument();
  });

  it('reports a disconnected websocket without hiding the credentials', async () => {
    vi.mocked(api.getObsWebSocketStatus).mockResolvedValue({
      connected: false,
      obsVersion: null,
      obsWebSocketVersion: null,
    });
    render(<ObsWebSocketCard />);

    expect(await screen.findByText('Disconnected')).toBeInTheDocument();
    expect(screen.getByDisplayValue('super-secret-pw')).toBeInTheDocument();
  });

  it('toggles LAN access and updates the switch from the server result', async () => {
    vi.mocked(api.setObsWebSocketLan).mockResolvedValue(false);
    const user = userEvent.setup();
    render(<ObsWebSocketCard />);

    const toggle = await screen.findByRole('checkbox');
    expect(toggle).toBeChecked();
    await user.click(toggle);

    await waitFor(() => expect(api.setObsWebSocketLan).toHaveBeenCalledWith(false));
    expect(await screen.findByText('LAN access disabled')).toBeInTheDocument();
    expect(toggle).not.toBeChecked();
  });

  it('shows an error when credentials cannot be read', async () => {
    vi.mocked(api.getObsWebSocketInfo).mockRejectedValue(new Error('password unavailable'));
    render(<ObsWebSocketCard />);

    expect(await screen.findByRole('alert')).toHaveTextContent('password unavailable');
  });
});
