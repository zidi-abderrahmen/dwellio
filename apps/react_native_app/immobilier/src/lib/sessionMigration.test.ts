// Regression coverage for the Supabase session storage-key migration.
import { describe, expect, it } from 'vitest';

import {
  getDefaultSessionStorageKey,
  migrateLegacySession,
  parseUsableSession,
  REGRESSED_SECURE_STORE_KEY,
  SESSION_MIGRATION_MARKER_KEY,
  type SessionMigrationStorage,
} from './sessionMigration';

const SUPABASE_URL = 'https://abcdefghijklmnop.supabase.co';
const DESTINATION_KEY = 'sb-abcdefghijklmnop-auth-token';

function sessionJson(
  accessToken = 'access-token',
  refreshToken = 'refresh-token',
  expiresAt = Math.floor(Date.now() / 1000) + 3600,
): string {
  return JSON.stringify({
    access_token: accessToken,
    refresh_token: refreshToken,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: expiresAt,
    user: { id: 'user-1' },
  });
}

class FakeStorage implements SessionMigrationStorage {
  readonly values = new Map<string, string>();
  readonly failingGet = new Set<string>();
  readonly failingSet = new Set<string>();
  readonly failingRemove = new Set<string>();

  /** Rewrites values on write to simulate a corrupting backend. */
  corruptWrites = false;

  async getItem(key: string): Promise<string | null> {
    if (this.failingGet.has(key)) throw new Error(`getItem failed: ${key}`);
    return this.values.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    if (this.failingSet.has(key)) throw new Error(`setItem failed: ${key}`);
    this.values.set(key, this.corruptWrites ? `${value}-corrupted` : value);
  }

  async removeItem(key: string): Promise<void> {
    if (this.failingRemove.has(key)) throw new Error(`removeItem failed: ${key}`);
    this.values.delete(key);
  }
}

function setup() {
  const secureStorage = new FakeStorage();
  const asyncStorage = new FakeStorage();

  return { secureStorage, asyncStorage };
}

function migrate(
  secureStorage: FakeStorage,
  asyncStorage: FakeStorage,
  destinationKey = DESTINATION_KEY,
) {
  return migrateLegacySession({ secureStorage, asyncStorage, destinationKey });
}

describe('getDefaultSessionStorageKey', () => {
  it('matches the supabase-js default key for hosted projects', () => {
    expect(getDefaultSessionStorageKey(SUPABASE_URL)).toBe(DESTINATION_KEY);
  });

  it('falls back to the first hostname label for local URLs', () => {
    expect(getDefaultSessionStorageKey('http://127.0.0.1:54321')).toBe(
      'sb-127-auth-token',
    );
    expect(getDefaultSessionStorageKey('http://localhost:54321')).toBe(
      'sb-localhost-auth-token',
    );
  });
});

describe('parseUsableSession', () => {
  it('rejects missing, malformed, and incomplete payloads', () => {
    expect(parseUsableSession(null)).toBeNull();
    expect(parseUsableSession('')).toBeNull();
    expect(parseUsableSession('not json')).toBeNull();
    expect(parseUsableSession('null')).toBeNull();
    expect(parseUsableSession(JSON.stringify({ access_token: 'a' }))).toBeNull();
    expect(
      parseUsableSession(JSON.stringify({ access_token: 'a', refresh_token: '' })),
    ).toBeNull();
  });

  it('accepts an expired session that still has a refresh token', () => {
    const expired = sessionJson('a', 'r', Math.floor(Date.now() / 1000) - 60);
    expect(parseUsableSession(expired)).not.toBeNull();
  });
});

describe('migrateLegacySession', () => {
  it('migrates a valid pre-remediation AsyncStorage session', async () => {
    const { secureStorage, asyncStorage } = setup();
    const legacy = sessionJson();
    asyncStorage.values.set(DESTINATION_KEY, legacy);

    await expect(migrate(secureStorage, asyncStorage)).resolves.toBe('migrated');

    expect(secureStorage.values.get(DESTINATION_KEY)).toBe(legacy);
    expect(asyncStorage.values.has(DESTINATION_KEY)).toBe(false);
    expect(secureStorage.values.get(SESSION_MIGRATION_MARKER_KEY)).toBe('1');
  });

  it('migrates a session left under the regressed SecureStore key', async () => {
    const { secureStorage, asyncStorage } = setup();
    const legacy = sessionJson('broken-build-access', 'broken-build-refresh');
    secureStorage.values.set(REGRESSED_SECURE_STORE_KEY, legacy);

    await expect(migrate(secureStorage, asyncStorage)).resolves.toBe('migrated');

    expect(secureStorage.values.get(DESTINATION_KEY)).toBe(legacy);
    expect(secureStorage.values.has(REGRESSED_SECURE_STORE_KEY)).toBe(false);
  });

  it('does nothing when no legacy session exists, and records the marker', async () => {
    const { secureStorage, asyncStorage } = setup();

    await expect(migrate(secureStorage, asyncStorage)).resolves.toBe(
      'nothing-to-migrate',
    );

    expect(secureStorage.values.has(DESTINATION_KEY)).toBe(false);
    expect(secureStorage.values.get(SESSION_MIGRATION_MARKER_KEY)).toBe('1');
  });

  it('ignores malformed legacy data instead of promoting it', async () => {
    const { secureStorage, asyncStorage } = setup();
    asyncStorage.values.set(DESTINATION_KEY, '{"access_token":');

    await expect(migrate(secureStorage, asyncStorage)).resolves.toBe(
      'nothing-to-migrate',
    );

    expect(secureStorage.values.has(DESTINATION_KEY)).toBe(false);
    expect(asyncStorage.values.get(DESTINATION_KEY)).toBe('{"access_token":');
    expect(secureStorage.values.get(SESSION_MIGRATION_MARKER_KEY)).toBe('1');
  });

  it('never overwrites a valid destination session', async () => {
    const { secureStorage, asyncStorage } = setup();
    const current = sessionJson('current-access', 'current-refresh');
    const legacy = sessionJson('legacy-access', 'legacy-refresh');
    secureStorage.values.set(DESTINATION_KEY, current);
    asyncStorage.values.set(DESTINATION_KEY, legacy);

    await expect(migrate(secureStorage, asyncStorage)).resolves.toBe(
      'kept-existing',
    );

    expect(secureStorage.values.get(DESTINATION_KEY)).toBe(current);
    expect(asyncStorage.values.get(DESTINATION_KEY)).toBe(legacy);
    expect(secureStorage.values.get(SESSION_MIGRATION_MARKER_KEY)).toBe('1');
  });

  it('replaces a malformed destination with a usable legacy session', async () => {
    const { secureStorage, asyncStorage } = setup();
    const legacy = sessionJson();
    secureStorage.values.set(DESTINATION_KEY, '{not-json');
    asyncStorage.values.set(DESTINATION_KEY, legacy);

    await expect(migrate(secureStorage, asyncStorage)).resolves.toBe('migrated');
    expect(secureStorage.values.get(DESTINATION_KEY)).toBe(legacy);
  });

  it('is a no-op once the marker exists', async () => {
    const { secureStorage, asyncStorage } = setup();
    secureStorage.values.set(SESSION_MIGRATION_MARKER_KEY, '1');
    asyncStorage.values.set(DESTINATION_KEY, sessionJson());

    await expect(migrate(secureStorage, asyncStorage)).resolves.toBe(
      'already-migrated',
    );

    expect(secureStorage.values.has(DESTINATION_KEY)).toBe(false);
    expect(asyncStorage.values.has(DESTINATION_KEY)).toBe(true);
  });

  it('preserves the legacy session when the destination write fails', async () => {
    const { secureStorage, asyncStorage } = setup();
    const legacy = sessionJson();
    asyncStorage.values.set(DESTINATION_KEY, legacy);
    secureStorage.failingSet.add(DESTINATION_KEY);

    await expect(migrate(secureStorage, asyncStorage)).resolves.toBe('failed');

    expect(asyncStorage.values.get(DESTINATION_KEY)).toBe(legacy);
    expect(secureStorage.values.has(DESTINATION_KEY)).toBe(false);
    expect(secureStorage.values.has(SESSION_MIGRATION_MARKER_KEY)).toBe(false);
  });

  it('preserves the legacy session when the destination cannot be read back', async () => {
    const { secureStorage, asyncStorage } = setup();
    const legacy = sessionJson();
    asyncStorage.values.set(DESTINATION_KEY, legacy);
    secureStorage.corruptWrites = true;

    await expect(migrate(secureStorage, asyncStorage)).resolves.toBe('failed');

    expect(asyncStorage.values.get(DESTINATION_KEY)).toBe(legacy);
    expect(secureStorage.values.has(SESSION_MIGRATION_MARKER_KEY)).toBe(false);
  });

  it('keeps working when legacy cleanup fails', async () => {
    const { secureStorage, asyncStorage } = setup();
    const legacy = sessionJson();
    asyncStorage.values.set(DESTINATION_KEY, legacy);
    asyncStorage.failingRemove.add(DESTINATION_KEY);

    await expect(migrate(secureStorage, asyncStorage)).resolves.toBe('migrated');

    expect(secureStorage.values.get(DESTINATION_KEY)).toBe(legacy);
    expect(asyncStorage.values.get(DESTINATION_KEY)).toBe(legacy);
  });
});
