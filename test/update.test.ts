import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import * as update from '../src/main/update.js';
import { APP_VERSION } from '../src/main/version.js';

it('reports manual-only status without pretending to have checked a release', () => {
  expect(update.updateStatus()).toEqual({
    current: APP_VERSION, latest: null, stage: 'idle', checkedAt: null, error: null, manualOnly: true
  });
  expect(update.manualDownloadUrl()).toBe('https://github.com/MousaXD/chat-on-steroids/releases');
});

it('has no network, staging or executable handoff implementation', () => {
  expect(Object.keys(update).sort()).toEqual(['MANUAL_RELEASES_PAGE', 'manualDownloadUrl', 'updateStatus']);
  const main = readFileSync(new URL('../src/main/index.ts', import.meta.url), 'utf8');
  expect(main).not.toMatch(/startUpdateChecks|applyStagedUpdate|installingVersion|onInstallerTakeover/);
  const source = readFileSync(new URL('../src/main/update.ts', import.meta.url), 'utf8');
  expect(source).not.toMatch(/node:child_process|node:fs|fetch\s*\(|setInterval\s*\(|setTimeout\s*\(/);
});
