import {
  fetchLatestBaileysVersion,
  fetchLatestWaWebVersion,
  type WAVersion,
} from '@whiskeysockets/baileys';
import { logger } from '../services/logger.js';

const LOOKUP_TIMEOUT_MS = 8000;
const CACHE_MS = 6 * 60 * 60 * 1000;

type VersionLookup = () => Promise<{ version: WAVersion; isLatest: boolean }>;

export interface VersionMemory {
  get(): WAVersion | null;
  set(version: WAVersion): void;
}

/**
 * WhatsApp rejects logins from web-client versions it considers outdated
 * (close code 405) and raises the current version every few weeks. The
 * version built into Baileys goes stale, and installed copies of this app do
 * not auto-update, so look up the current version before each connection.
 *
 * Order: a recent lookup, WhatsApp's own site, the Baileys repository, the
 * last version that was looked up successfully, and finally Baileys'
 * built-in default (returned as undefined).
 */
export class WaVersionResolver {
  private cached: { version: WAVersion; at: number } | null = null;

  constructor(
    private readonly memory: VersionMemory,
    private readonly lookups: VersionLookup[] = [
      () => fetchLatestWaWebVersion({ signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS) }),
      () => fetchLatestBaileysVersion(),
    ],
  ) {}

  async resolve(forceRefresh = false): Promise<WAVersion | undefined> {
    if (!forceRefresh && this.cached && Date.now() - this.cached.at < CACHE_MS) {
      return this.cached.version;
    }

    for (const lookup of this.lookups) {
      try {
        const result = await withTimeout(lookup(), LOOKUP_TIMEOUT_MS);
        if (result.isLatest && isValidVersion(result.version)) {
          this.cached = { version: result.version, at: Date.now() };
          this.memory.set(result.version);
          logger.info({ version: result.version.join('.') }, 'using current WhatsApp Web version');
          return result.version;
        }
      } catch (error) {
        logger.debug({ error }, 'WhatsApp version lookup failed');
      }
    }

    const remembered = this.memory.get();
    if (remembered && isValidVersion(remembered)) {
      logger.warn({ version: remembered.join('.') }, 'version lookup failed; using last known WhatsApp Web version');
      return remembered;
    }
    logger.warn('version lookup failed; using the version built into Baileys');
    return undefined;
  }
}

function isValidVersion(value: unknown): value is WAVersion {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((part) => Number.isInteger(part) && part >= 0)
  );
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}
