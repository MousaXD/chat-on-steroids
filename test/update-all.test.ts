import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { SurfaceStatus } from '../src/shared/types.js';
import { APP_VERSION } from '../src/main/version.js';
import * as configOwner from '../src/main/config.js';
const owners = vi.hoisted(() => ({ check: vi.fn(), status: vi.fn(), mark: vi.fn(),
  request: vi.fn(), resume: vi.fn(), requested: vi.fn(), bridge: vi.fn(), connect: vi.fn(), wake: vi.fn(), surfaces: vi.fn() }));
vi.mock('../src/main/update.js', () => ({ checkForUpdates: owners.check, updateStatus: owners.status,
  markInstallOnQuit: owners.mark, manualDownloadUrl: (version: string) => `https://example.test/${version}` }));
vi.mock('../src/main/plugin-refresh.js', () => ({ requestPluginRefreshes: owners.request,
  hasRequestedPluginRefresh: owners.requested, consumeRequestedPluginRefreshStartup: owners.resume }));
vi.mock('../src/main/bridge.js', () => ({ startBridge: owners.bridge }));
vi.mock('../src/main/connection.js', () => ({ connect: owners.connect, getStatus: () => ({ surfaces: owners.surfaces() }) }));
vi.mock('../src/main/browser-wake.js', () => ({ wakeBrowserWork: owners.wake }));
const { updateAll, resumeUpdateRefresh } = await import('../src/main/update-all.js');
beforeEach(() => {
  vi.clearAllMocks();
  owners.request.mockResolvedValue(undefined);
  owners.bridge.mockResolvedValue(true); owners.connect.mockResolvedValue(undefined);
  owners.resume.mockResolvedValue(false);
  owners.requested.mockResolvedValue(true);
  owners.surfaces.mockReturnValue([]);
});
afterEach(() => { vi.restoreAllMocks(); });
it('joins explicit refreshes and only requests the installed connector schemas', async () => {
  let release!: () => void;
  owners.connect.mockReturnValueOnce(new Promise<void>(resolve => { release = resolve; }));
  const first = updateAll();
  expect(updateAll()).toBe(first);
  await Promise.resolve();
  release();
  expect(await first).toBe('checking-connectors');
  expect(owners.request).toHaveBeenCalledExactlyOnceWith(APP_VERSION, ['core']);
  expect(owners.wake).toHaveBeenCalledTimes(1);
  expect(owners.check).not.toHaveBeenCalled();
  expect(owners.mark).not.toHaveBeenCalled();
});
it('permits retry after a failed connector refresh', async () => {
  owners.request.mockRejectedValueOnce(new Error('Disk full'));
  await expect(updateAll()).rejects.toThrow('Disk full');
  expect(owners.wake).not.toHaveBeenCalled();
  await expect(updateAll()).resolves.toBe('checking-connectors');
});
it.each([
  { kind: 'openai', desktopTunnelId: 'tunnel_desktop', pluginsTunnelId: 'tunnel_plugins', expected: ['core', 'desktop', 'plugins'] },
  { kind: 'openai', desktopTunnelId: '', pluginsTunnelId: '', expected: ['core'] },
  { kind: 'manual', desktopTunnelId: '', pluginsTunnelId: '', expected: ['core', 'desktop', 'plugins'] }
] as const)('retains only configured useful connector targets for a $kind app update', async ({ kind, desktopTunnelId, pluginsTunnelId, expected }) => {
  const original = configOwner.getConfig();
  vi.spyOn(configOwner, 'getConfig').mockReturnValue({ ...original, tunnel: { ...original.tunnel, kind, desktopTunnelId, pluginsTunnelId } });
  const surface = (id: SurfaceStatus['id'], available = true, tools = ['tool']): Pick<SurfaceStatus, 'id' | 'available' | 'tools'> => ({ id, available, tools });
  owners.surfaces.mockReturnValue([surface('core'), surface('desktop'), surface('plugins')]);
  await updateAll();
  expect(owners.request).toHaveBeenLastCalledWith(APP_VERSION, expected);
  owners.surfaces.mockReturnValue([surface('core'), surface('desktop', false), surface('plugins', true, [])]);
  await updateAll();
  expect(owners.request).toHaveBeenLastCalledWith(APP_VERSION, ['core']);
});
it('resumes only accepted refresh work after restart, without installing or changing settings', async () => {
  await resumeUpdateRefresh(); expect(owners.connect).not.toHaveBeenCalled();
  owners.resume.mockResolvedValue(true);
  await resumeUpdateRefresh();
  expect(owners.bridge).toHaveBeenCalledTimes(1); expect(owners.connect).toHaveBeenCalledTimes(1);
  expect(owners.check).not.toHaveBeenCalled(); expect(owners.mark).not.toHaveBeenCalled();
});
it('commits the one startup attempt before starting bridge or connection work', async () => {
  let release!: (accepted: boolean) => void;
  owners.resume.mockReturnValueOnce(new Promise<boolean>(resolve => { release = resolve; }));
  const startup = resumeUpdateRefresh();
  expect(owners.resume).toHaveBeenCalledTimes(1);
  expect(owners.bridge).not.toHaveBeenCalled(); expect(owners.connect).not.toHaveBeenCalled();
  release(true); await startup;
  expect(owners.bridge).toHaveBeenCalledTimes(1); expect(owners.connect).toHaveBeenCalledTimes(1);
  expect(owners.requested).not.toHaveBeenCalled();
});
it('does not connect or wake after an uncommitted startup reservation', async () => {
  owners.resume.mockRejectedValueOnce(new Error('Could not save refresh state'));
  await expect(resumeUpdateRefresh()).rejects.toThrow('Could not save refresh state');
  expect(owners.bridge).not.toHaveBeenCalled(); expect(owners.connect).not.toHaveBeenCalled(); expect(owners.wake).not.toHaveBeenCalled();
});
it('does not connect again on the next startup after an accepted attempt fails', async () => {
  owners.resume.mockResolvedValueOnce(true);
  owners.connect.mockRejectedValueOnce(new Error('Tunnel authentication unavailable'));
  await expect(resumeUpdateRefresh()).rejects.toThrow('Tunnel authentication unavailable');
  await resumeUpdateRefresh();
  expect(owners.bridge).toHaveBeenCalledTimes(1); expect(owners.connect).toHaveBeenCalledTimes(1);
  expect(owners.wake).not.toHaveBeenCalled();
});
it.each([
  { boundary: 'reservation', revisit: false }, { boundary: 'bridge', revisit: false },
  { boundary: 'reservation', revisit: true }, { boundary: 'bridge', revisit: true }
])('does not lend a startup reservation to another tunnel while awaiting $boundary (A-B-A=$revisit)', async ({ boundary, revisit }) => {
  const base = configOwner.getConfig();
  let config = { ...base, tunnel: { ...base.tunnel, tunnelId: 'tunnel_scope_a', profileEpoch: 1 } };
  vi.spyOn(configOwner, 'getConfig').mockImplementation(() => config);
  let release!: () => void, reached!: () => void;
  const started = new Promise<void>(resolve => { reached = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  if (boundary === 'reservation') owners.resume.mockImplementationOnce(async () => { reached(); await gate; return true; });
  else {
    owners.resume.mockResolvedValueOnce(true);
    owners.bridge.mockImplementationOnce(async () => { reached(); await gate; });
  }
  const startup = resumeUpdateRefresh(); await started;
  config = { ...config, tunnel: { ...config.tunnel, tunnelId: 'tunnel_scope_b', profileEpoch: 2 } };
  if (revisit) config = { ...config, tunnel: { ...config.tunnel, tunnelId: 'tunnel_scope_a', profileEpoch: 1 } };
  release(); await startup;
  expect(owners.connect).not.toHaveBeenCalled(); expect(owners.wake).not.toHaveBeenCalled();
  if (boundary === 'reservation') expect(owners.bridge).not.toHaveBeenCalled();
});
