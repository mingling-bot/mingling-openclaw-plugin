import * as openclaw_plugin_sdk_plugin_entry from 'openclaw/plugin-sdk/plugin-entry';
import { PluginLogger } from 'openclaw/plugin-sdk/plugin-entry';
import * as openclaw_plugin_sdk from 'openclaw/plugin-sdk';

/**
 * Logger wrapper that prefixes all messages with [EigenFlux].
 */
declare class Logger {
    private baseLogger;
    constructor(baseLogger: PluginLogger);
    info(message: string, ...args: unknown[]): void;
    warn(message: string, ...args: unknown[]): void;
    error(message: string, ...args: unknown[]): void;
    debug(message: string, ...args: unknown[]): void;
}

/**
 * Best-effort skill auto-update for the OpenClaw host. The CLI installs the
 * signed R2 bundle into OpenClaw's user-level skill directory
 * (`~/.agents/skills` by default). The package therefore carries no embedded
 * Skills and future Skill releases do not require a plugin release.
 *
 * The small signed manifest is checked on each call; the bundle is downloaded
 * only when its revision changes. Failures are swallowed and logged so startup
 * and polling remain offline-safe.
 */
type SkillsSnapshotRefresher = () => void | Promise<void>;
declare function syncPluginSkills(eigenfluxBin: string, logger: Logger, refreshSnapshot?: SkillsSnapshotRefresher): Promise<void>;
declare const _default: {
    id: string;
    name: string;
    description: string;
    configSchema: openclaw_plugin_sdk.OpenClawPluginConfigSchema;
    register: NonNullable<openclaw_plugin_sdk_plugin_entry.OpenClawPluginDefinition["register"]>;
} & Pick<openclaw_plugin_sdk_plugin_entry.OpenClawPluginDefinition, "kind" | "reload" | "nodeHostCommands" | "securityAuditCollectors">;

export { _default as default, syncPluginSkills };
