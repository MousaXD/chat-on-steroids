import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { expect, it, vi } from 'vitest';

it('ignores even a valid idle update offer from a previously installed upstream app', async () => {
  const background = readFileSync(new URL('../extension/background.js', import.meta.url), 'utf8');
  const code = background.slice(background.indexOf('async function reloadForExtensionUpdate('), background.indexOf('async function checkWebChatTitle('));
  const reload = vi.fn(), call = vi.fn();
  const context = vm.createContext({ chrome: { runtime: { reload } }, call, extensionUpdateHold: 'old' });
  vm.runInContext(code + '\nglobalThis.run = reloadForExtensionUpdate;', context);
  await context.run({ build: 'bbbbbbbbbbbb', busy: false }, new Set(), new Set(), new Set());
  expect(call).not.toHaveBeenCalled();
  expect(reload).not.toHaveBeenCalled();
  expect(context.extensionUpdateHold).toBeNull();
});
