/**
 * One-time migration of the persisted Supabase session onto the key the
 * installed `@supabase/supabase-js` client actually reads.
 *
 * History:
 * - Before the security remediation the app stored the session through
 *   AsyncStorage using supabase-js' default key
 *   `sb-<project-ref>-auth-token`.
 * - The security remediation moved storage to SecureStore but hard-coded
 *   `supabase.auth.token` as the storage key, so the client no longer found
 *   (and never migrated) the old default-key session.
 *
 * The migration keeps the default key as the destination, copies a usable
 * legacy session there, verifies the copy, and only then removes the legacy
 * entry. A marker prevents it from rescanning on every launch.
 */

export interface SessionMigrationStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** Storage key used by the (broken) SecureStore build. */
export const REGRESSED_SECURE_STORE_KEY = 'supabase.auth.token';

/** Marker written once a migration pass has completed. */
export const SESSION_MIGRATION_MARKER_KEY = 'supabase.auth.migration.v1';

/**
 * Reproduces supabase-js' default storage key so existing sessions keep
 * being found, including sessions written by the pre-remediation app.
 */
export function getDefaultSessionStorageKey(supabaseUrl: string): string {
  return `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;
}

interface UsableSession {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
}

/**
 * Accepts only a structurally valid session payload.
 *
 * A session whose `expires_at` is in the past is still usable when it has a
 * refresh token (the client refreshes it on read), so expiry alone is not a
 * reason to drop it. Payloads without a refresh token are rejected because
 * they cannot be recovered once expired.
 */
export function parseUsableSession(raw: string | null): UsableSession | null {
  if (!raw) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (typeof parsed !== 'object' || parsed === null) return null;

  const record = parsed as Record<string, unknown>;
  const accessToken = record.access_token;
  const refreshToken = record.refresh_token;

  if (typeof accessToken !== 'string' || accessToken.length === 0) return null;
  if (typeof refreshToken !== 'string' || refreshToken.length === 0) return null;

  return {
    access_token: accessToken,
    refresh_token: refreshToken,
    expires_at:
      typeof record.expires_at === 'number' ? record.expires_at : undefined,
  };
}

export type SessionMigrationResult =
  | 'already-migrated'
  | 'kept-existing'
  | 'nothing-to-migrate'
  | 'migrated'
  | 'failed';

interface MigrationOptions {
  secureStorage: SessionMigrationStorage;
  asyncStorage: SessionMigrationStorage;
  destinationKey: string;
}

export async function migrateLegacySession({
  secureStorage,
  asyncStorage,
  destinationKey,
}: MigrationOptions): Promise<SessionMigrationResult> {
  try {
    const marker = await secureStorage.getItem(SESSION_MIGRATION_MARKER_KEY);
    if (marker === '1') return 'already-migrated';

    const destination = await secureStorage.getItem(destinationKey);

    if (destination !== null) {
      if (parseUsableSession(destination)) {
        await markDone(secureStorage);
        return 'kept-existing';
      }

      // A malformed destination would make the auth client fail to restore the
      // session, so it is safe to clear. A usable one is never overwritten.
      try {
        await secureStorage.removeItem(destinationKey);
      } catch {
        return 'failed';
      }
    }

    const candidates: { storage: SessionMigrationStorage; key: string }[] = [
      // Most recent broken build first, then the pre-remediation location.
      { storage: secureStorage, key: REGRESSED_SECURE_STORE_KEY },
      { storage: asyncStorage, key: destinationKey },
      { storage: asyncStorage, key: REGRESSED_SECURE_STORE_KEY },
    ];

    let source: { raw: string; storage: SessionMigrationStorage; key: string } | null =
      null;

    for (const candidate of candidates) {
      let raw: string | null = null;
      try {
        raw = await candidate.storage.getItem(candidate.key);
      } catch {
        continue;
      }

      if (!parseUsableSession(raw)) continue;

      source = { raw: raw as string, ...candidate };
      break;
    }

    if (!source) {
      await markDone(secureStorage);
      return 'nothing-to-migrate';
    }

    try {
      await secureStorage.setItem(destinationKey, source.raw);
      const written = await secureStorage.getItem(destinationKey);

      // Do not delete the legacy copy unless the destination is readable and
      // byte-for-byte identical.
      if (written !== source.raw) return 'failed';
    } catch {
      return 'failed';
    }

    // The session is safely at its destination; cleanup is best-effort so a
    // failure here cannot log the user out.
    try {
      await source.storage.removeItem(source.key);
    } catch {
      // Keep the legacy copy rather than risk data loss.
    }

    try {
      await asyncStorage.removeItem(destinationKey);
    } catch {
      // Best-effort cleanup.
    }

    await markDone(secureStorage);
    return 'migrated';
  } catch {
    return 'failed';
  }
}

async function markDone(storage: SessionMigrationStorage): Promise<void> {
  try {
    await storage.setItem(SESSION_MIGRATION_MARKER_KEY, '1');
  } catch {
    // The marker only avoids repeated work; the migration itself succeeded.
  }
}
