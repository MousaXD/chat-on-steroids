/** Manual-only fork policy: no release polling, installer download, or execution. */
import { APP_VERSION } from './version.js';
import type { UpdateStatus } from '../shared/types.js';

export const MANUAL_RELEASES_PAGE = 'https://github.com/MousaXD/chat-on-steroids/releases';
export function manualDownloadUrl(): string { return MANUAL_RELEASES_PAGE; }
export function updateStatus(): UpdateStatus {
  return { current: APP_VERSION, latest: null, stage: 'idle', checkedAt: null, error: null, manualOnly: true };
}
