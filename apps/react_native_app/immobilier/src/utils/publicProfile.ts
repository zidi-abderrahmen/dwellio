import type { OwnerProfile } from '../types/property';

/**
 * Narrows one `public_profiles` row to the fields the app is allowed to see.
 * Rows missing an id are ignored so a malformed response cannot create an
 * owner record that cannot be linked to a property or chat participant.
 */
export function toOwnerProfile(row: unknown): OwnerProfile | null {
  if (typeof row !== 'object' || row === null) return null;

  const record = row as Record<string, unknown>;
  if (typeof record.id !== 'string' || record.id.length === 0) return null;

  return {
    id: record.id,
    full_name: typeof record.full_name === 'string' ? record.full_name : null,
    avatar_url: typeof record.avatar_url === 'string' ? record.avatar_url : null,
  };
}

export function toOwnerProfileMap(rows: readonly unknown[]): Map<string, OwnerProfile> {
  const profiles = new Map<string, OwnerProfile>();

  for (const row of rows) {
    const profile = toOwnerProfile(row);
    if (profile) profiles.set(profile.id, profile);
  }

  return profiles;
}
