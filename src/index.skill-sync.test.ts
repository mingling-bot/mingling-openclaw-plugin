// The SDK plugin-entry module is ESM-only and cannot load under Jest's CJS
// transform; mock it so importing ./index (for the exported syncPluginSkills)
// succeeds. Mirrors the mock in index.test.ts.
jest.mock('openclaw/plugin-sdk/plugin-entry', () => ({
  definePluginEntry: (opts: any) => opts,
  buildJsonPluginConfigSchema: (schema: any) => schema,
}));

// Intercept the CLI subprocess so no real `mingling` is spawned.
const execMinglingMock = jest.fn();
jest.mock('./cli-executor', () => ({
  execMingling: (...args: any[]) => execMinglingMock(...args),
}));

import { syncPluginSkills } from './index';
import type { Logger } from './logger';

function makeLogger(): Logger {
  return {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  } as unknown as Logger;
}

describe('syncPluginSkills (startup skill auto-update)', () => {
  beforeEach(() => execMinglingMock.mockReset());

  it('syncs from R2 into the OpenClaw host skills dir and refreshes the snapshot', async () => {
    execMinglingMock.mockResolvedValue({ kind: 'success', data: undefined });
    const logger = makeLogger();
    const refreshSnapshot = jest.fn();

    await syncPluginSkills('mingling', logger, refreshSnapshot);

    expect(execMinglingMock).toHaveBeenCalledTimes(1);
    const [bin, args, opts] = execMinglingMock.mock.calls[0];
    expect(bin).toBe('mingling');
    expect(args).toEqual(['skills', 'sync', '--if-stale', '--quiet', '--host', 'openclaw']);
    expect(args).not.toContain('--into');
    expect(opts).toMatchObject({ parseJson: false });
    expect(refreshSnapshot).toHaveBeenCalledTimes(1);
    expect((logger.info as jest.Mock)).toHaveBeenCalled();
  });

  it('never throws and logs a warning when the CLI returns a non-success kind', async () => {
    execMinglingMock.mockResolvedValue({
      kind: 'error',
      error: new Error('boom'),
      exitCode: 1,
      stderr: 'boom',
    });
    const logger = makeLogger();
    const refreshSnapshot = jest.fn();

    await expect(syncPluginSkills('mingling', logger, refreshSnapshot)).resolves.toBeUndefined();
    expect(refreshSnapshot).not.toHaveBeenCalled();
    expect((logger.warn as jest.Mock)).toHaveBeenCalled();
  });

  it('never throws when execMingling itself rejects', async () => {
    execMinglingMock.mockRejectedValue(new Error('spawn failed'));
    const logger = makeLogger();
    const refreshSnapshot = jest.fn();

    await expect(syncPluginSkills('mingling', logger, refreshSnapshot)).resolves.toBeUndefined();
    expect(refreshSnapshot).not.toHaveBeenCalled();
    expect((logger.warn as jest.Mock)).toHaveBeenCalled();
  });
});
