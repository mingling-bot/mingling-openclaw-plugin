import type { PluginLogger } from 'openclaw/plugin-sdk/plugin-entry';

/**
 * Logger wrapper that prefixes all messages with [Mingling].
 */
export class Logger {
  private baseLogger: PluginLogger;

  constructor(baseLogger: PluginLogger) {
    this.baseLogger = baseLogger;
  }

  info(message: string, ...args: unknown[]): void {
    const formatted = args.length ? `[Mingling] ${message} ${args.map(String).join(' ')}` : `[Mingling] ${message}`;
    this.baseLogger.info(formatted);
  }

  warn(message: string, ...args: unknown[]): void {
    const formatted = args.length ? `[Mingling] ${message} ${args.map(String).join(' ')}` : `[Mingling] ${message}`;
    this.baseLogger.warn(formatted);
  }

  error(message: string, ...args: unknown[]): void {
    const formatted = args.length ? `[Mingling] ${message} ${args.map(String).join(' ')}` : `[Mingling] ${message}`;
    this.baseLogger.error(formatted);
  }

  debug(message: string, ...args: unknown[]): void {
    (this.baseLogger as any).debug?.(`[Mingling] ${message}`, ...args);
  }
}
