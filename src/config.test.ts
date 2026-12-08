import * as os from 'os';

const execMinglingMock = jest.fn();
jest.mock('./cli-executor', () => ({
  execMingling: (...args: any[]) => execMinglingMock(...args),
}));

import {
  PLUGIN_CONFIG,
  resolvePluginConfig,
  resolveMinglingHome,
  discoverServers,
  getInstalledCliVersion,
  isCliOutdated,
} from './config';

const packageManifest = require('../package.json') as { version: string };
const pluginManifest = require('../openclaw.plugin.json') as {
  version: string;
  contracts: { tools: string[] };
};

describe('resolvePluginConfig', () => {
  test('returns defaults when config is empty', () => {
    const config = resolvePluginConfig({});

    expect(config.minglingBin).toBe(PLUGIN_CONFIG.DEFAULT_MINGLING_BIN);
    expect(config.skills).toEqual(['mingling-broadcast', 'mingling-communication']);
    expect(config.openclawCliBin).toBe(PLUGIN_CONFIG.DEFAULT_OPENCLAW_CLI_BIN);
    expect(config.serverRouting).toEqual({});
  });

  test('resolves custom minglingBin and openclawCliBin', () => {
    const config = resolvePluginConfig({
      minglingBin: '/opt/bin/mingling',
      openclawCliBin: '/opt/bin/openclaw',
    });

    expect(config.minglingBin).toBe('/opt/bin/mingling');
    expect(config.openclawCliBin).toBe('/opt/bin/openclaw');
  });

  test('resolves custom skills array', () => {
    const config = resolvePluginConfig({
      skills: ['mingling-broadcast', 'mingling-profile', 'custom-skill'],
    });

    expect(config.skills).toEqual(['mingling-broadcast', 'mingling-profile', 'custom-skill']);
  });

  test('filters out non-string and empty skills entries', () => {
    const config = resolvePluginConfig({
      skills: ['mingling-broadcast', '', 42, null, 'mingling-communication'] as any,
    });

    expect(config.skills).toEqual(['mingling-broadcast', 'mingling-communication']);
  });

  test('resolves serverRouting with defaults for missing fields', () => {
    const config = resolvePluginConfig({
      serverRouting: {
        alpha: {
          sessionKey: 'agent:ops:feishu:direct:ou_alpha',
        },
      },
    });

    const routing = config.serverRouting['alpha'];
    expect(routing).toBeDefined();
    expect(routing.sessionKey).toBe('agent:ops:feishu:direct:ou_alpha');
    expect(routing.agentId).toBe('ops');
    expect(routing.replyChannel).toBe('feishu');
    expect(routing.replyTo).toBe('user:ou_alpha');
  });

  test('ignores schema-defaulted main session fields so route discovery stays automatic', () => {
    const config = resolvePluginConfig({
      serverRouting: {
        mingling: {
          sessionKey: 'main',
          agentId: 'main',
        },
      },
    });

    const routing = config.serverRouting['mingling'];
    expect(routing).toBeDefined();
    expect(routing.routeOverrides).toEqual({
      sessionKey: false,
      agentId: false,
      replyChannel: false,
      replyTo: false,
      replyAccountId: false,
    });
  });

});

describe('resolveMinglingHome', () => {
  const originalEnv = process.env.MINGLING_HOME;

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env.MINGLING_HOME;
    } else {
      process.env.MINGLING_HOME = originalEnv;
    }
  });

  test('defaults to ~/.mingling when MINGLING_HOME is not set', () => {
    delete process.env.MINGLING_HOME;

    const home = resolveMinglingHome();
    expect(home).toBe(`${os.homedir()}/.mingling`);
  });

  test('uses MINGLING_HOME env var with .mingling suffix appended', () => {
    process.env.MINGLING_HOME = '/custom/path';

    const home = resolveMinglingHome();
    expect(home).toBe('/custom/path/.mingling');
  });

  test('does not double-append .mingling if already present', () => {
    process.env.MINGLING_HOME = '/custom/path/.mingling';

    const home = resolveMinglingHome();
    expect(home).toBe('/custom/path/.mingling');
  });

  test('uses baseDir when MINGLING_HOME is not set', () => {
    delete process.env.MINGLING_HOME;

    const home = resolveMinglingHome('/opt/openclaw/plugins/mingling');
    expect(home).toBe('/opt/openclaw/plugins/mingling/.mingling');
  });

  test('MINGLING_HOME takes precedence over baseDir', () => {
    process.env.MINGLING_HOME = '/explicit/override';

    const home = resolveMinglingHome('/opt/openclaw/plugins/mingling');
    expect(home).toBe('/explicit/override/.mingling');
  });
});

describe('discoverServers', () => {
  beforeEach(() => {
    execMinglingMock.mockReset();
  });

  test('calls mingling with server list --format json', async () => {
    execMinglingMock.mockResolvedValue({ kind: 'success', data: [] });
    await discoverServers('mingling');
    expect(execMinglingMock).toHaveBeenCalledWith(
      'mingling',
      ['server', 'list', '--format', 'json'],
      expect.any(Object)
    );
  });

  test('returns ok with parsed servers on success', async () => {
    execMinglingMock.mockResolvedValue({
      kind: 'success',
      data: [{ name: 'mingling', endpoint: 'https://x', current: true }],
    });
    const result = await discoverServers('mingling');
    expect(result).toEqual({
      kind: 'ok',
      servers: [{ name: 'mingling', endpoint: 'https://x', current: true }],
    });
  });

  test('surfaces not_installed when the executor reports it', async () => {
    execMinglingMock.mockResolvedValue({ kind: 'not_installed', bin: 'mingling' });
    const result = await discoverServers('mingling');
    expect(result).toEqual({ kind: 'not_installed', bin: 'mingling' });
  });

  test('preserves a successful empty configuration', async () => {
    execMinglingMock.mockResolvedValue({ kind: 'success', data: [] });
    expect(await discoverServers('mingling')).toEqual({ kind: 'ok', servers: [] });
  });

  test.each([undefined, {}, [{ name: 'missing-endpoint' }], [null]])(
    'classifies malformed server data as a retryable discovery error: %p', async (data) => {
      execMinglingMock.mockResolvedValue({ kind: 'success', data });
      expect(await discoverServers('mingling')).toEqual({
        kind: 'error', error: expect.stringContaining('invalid server list'), retryable: true,
      });
    }
  );

  test('preserves command failures instead of presenting an empty configuration', async () => {
    execMinglingMock.mockResolvedValue({ kind: 'error', error: new Error('CLI timed out') });
    expect(await discoverServers('mingling')).toEqual({
      kind: 'error', error: 'CLI timed out', retryable: true,
    });
  });

  test('authentication failures require recovery rather than automatic discovery retries', async () => {
    execMinglingMock.mockResolvedValue({ kind: 'auth_required', stderr: 'expired' });
    expect(await discoverServers('mingling')).toEqual({
      kind: 'error', error: expect.stringContaining('requires authentication'), retryable: false,
    });
  });
});

describe('PLUGIN_CONFIG metadata', () => {
  test('keeps runtime metadata aligned with manifests', () => {
    expect(PLUGIN_CONFIG.PLUGIN_VERSION).toBe(packageManifest.version);
    expect(PLUGIN_CONFIG.PLUGIN_VERSION).toBe(pluginManifest.version);
    expect(PLUGIN_CONFIG.HOST_KIND).toBe('openclaw');
  });

  test('declares every registered agent tool in the plugin contract', () => {
    expect(pluginManifest.contracts.tools).toEqual(['mingling__followup']);
  });

  test('exports expected constant keys', () => {
    expect(PLUGIN_CONFIG.DEFAULT_MINGLING_BIN).toBe('mingling');
    expect(PLUGIN_CONFIG.DEFAULT_SESSION_KEY).toBe('main');
    expect(PLUGIN_CONFIG.DEFAULT_AGENT_ID).toBe('main');
  });

  test('declares an expected CLI version', () => {
    expect(PLUGIN_CONFIG.EXPECTED_CLI_VERSION).toMatch(/^\d+\.\d+\.\d+$/u);
  });
});

describe('isCliOutdated', () => {
  test('true when installed is older than target', () => {
    expect(isCliOutdated('0.0.12', '0.0.13')).toBe(true);
    expect(isCliOutdated('0.1.0', '1.0.0')).toBe(true);
    expect(isCliOutdated('1.2.3', '1.3.0')).toBe(true);
  });

  test('false when installed is equal or newer', () => {
    expect(isCliOutdated('0.0.13', '0.0.13')).toBe(false);
    expect(isCliOutdated('0.0.14', '0.0.13')).toBe(false);
    expect(isCliOutdated('1.0.0', '0.9.9')).toBe(false);
  });

  test('false (no nag) on null or unparseable input', () => {
    expect(isCliOutdated(null, '0.0.13')).toBe(false);
    expect(isCliOutdated('garbage', '0.0.13')).toBe(false);
    expect(isCliOutdated('', '0.0.13')).toBe(false);
  });

  test('tolerates suffixes on the patch segment', () => {
    expect(isCliOutdated('0.0.12-rc1', '0.0.13')).toBe(true);
    expect(isCliOutdated('0.0.13+abc', '0.0.13')).toBe(false);
  });
});

describe('getInstalledCliVersion', () => {
  beforeEach(() => execMinglingMock.mockReset());

  test('returns cli_version from `mingling version` JSON', async () => {
    execMinglingMock.mockResolvedValue({ kind: 'success', data: { cli_version: '0.0.12' } });
    await expect(getInstalledCliVersion('mingling')).resolves.toBe('0.0.12');
    expect(execMinglingMock).toHaveBeenCalledWith('mingling', ['version'], expect.anything());
  });

  test('returns null when CLI is missing or version absent', async () => {
    execMinglingMock.mockResolvedValue({ kind: 'not_installed', bin: 'mingling' });
    await expect(getInstalledCliVersion('mingling')).resolves.toBeNull();
    execMinglingMock.mockResolvedValue({ kind: 'success', data: {} });
    await expect(getInstalledCliVersion('mingling')).resolves.toBeNull();
  });
});
