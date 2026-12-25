import { afterEach, expect, it, vi } from 'vitest';
import { loadMission } from '../../../src/pages/home/arrival';

const missingChunk = new TypeError('Failed to fetch dynamically imported module');
const unavailable = () => Promise.reject(missingChunk);

function browser(onLine: boolean) {
  const replace = vi.fn();
  vi.stubGlobal('location', { replace });
  vi.stubGlobal('navigator', { onLine });
  return replace;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('opens the current mission entry when a deployment removes the deferred chunk', async () => {
  const replace = browser(true);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  expect(await loadMission(unavailable)).toBeUndefined();
  expect(replace).toHaveBeenCalledTimes(1);
  expect(replace).toHaveBeenCalledWith('./shift.html?from=komachi');
});

it('keeps the hub available for retry when offline', async () => {
  const replace = browser(false);
  await expect(loadMission(unavailable)).rejects.toBe(missingChunk);
  expect(replace).not.toHaveBeenCalled();
});

it('does not navigate on unrelated errors', async () => {
  const replace = browser(true);
  const failure = new SyntaxError();
  await expect(loadMission(() => Promise.reject(failure))).rejects.toBe(failure);
  expect(replace).not.toHaveBeenCalled();
});
