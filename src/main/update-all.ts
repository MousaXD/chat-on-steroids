/** One explicit command over the existing updater, connection and refresh owners. */
import { APP_VERSION } from './version.js';
import { consumeRequestedPluginRefreshStartup, requestPluginRefreshes } from './plugin-refresh.js';
import { startBridge } from './bridge.js';
import { connect, getStatus } from './connection.js';
import { getConfig } from './config.js';
import { wakeBrowserWork } from './browser-wake.js';
import type { UpdateAllResult } from '../shared/types.js';

let pass: Promise<UpdateAllResult> | null = null;

/** Explicit connector refresh only; cannot download or install software. */
export function updateAll(): Promise<UpdateAllResult> {
  if (pass) return pass;
  const run = (async (): Promise<UpdateAllResult> => {
    await startBridge();
    await connect();
    const tunnel = getConfig().tunnel;
    const surfaces = getStatus().surfaces.filter(surface => surface.id === 'core' || (surface.available && surface.tools.length > 0 &&
      (tunnel.kind !== 'openai' || (surface.id === 'desktop' ? tunnel.desktopTunnelId : tunnel.pluginsTunnelId)))).map(surface => surface.id);
    await requestPluginRefreshes(APP_VERSION, [...new Set(['core' as const, ...surfaces])]);
    wakeBrowserWork();
    return 'checking-connectors';
  })().finally(() => { if (pass === run) pass = null; });
  pass = run;
  return run;
}

/** One durable startup attempt per accepted connector request; never another install. */
export async function resumeUpdateRefresh(): Promise<void> {
  // Config saves replace the tunnel settings object. Preserve that incarnation as well as
  // its values, so a profile/tunnel A -> B -> A cannot borrow the old startup reservation.
  const tunnel = getConfig().tunnel, snapshot = JSON.stringify(tunnel);
  const current = () => getConfig().tunnel === tunnel && JSON.stringify(tunnel) === snapshot;
  if (!await consumeRequestedPluginRefreshStartup(current) || !current()) return;
  await startBridge();
  if (!current()) return;
  await connect(current);
  if (current()) wakeBrowserWork();
}
