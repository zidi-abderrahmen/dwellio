// Regression coverage for the public profile projection.
import { describe, expect, it } from 'vitest';

import { toOwnerProfile, toOwnerProfileMap } from './publicProfile';

describe('toOwnerProfile', () => {
  it('keeps only the public fields and never phone, bio, or email', () => {
    const profile = toOwnerProfile({
      id: 'owner-1',
      full_name: 'Owner Name',
      avatar_url: 'https://example.test/avatar.png',
      phone: '+21600000000',
      bio: 'private bio',
      email: 'owner@example.test',
    });

    expect(profile).toEqual({
      id: 'owner-1',
      full_name: 'Owner Name',
      avatar_url: 'https://example.test/avatar.png',
    });
    expect(profile).not.toHaveProperty('phone');
    expect(profile).not.toHaveProperty('bio');
    expect(profile).not.toHaveProperty('email');
  });

  it('rejects rows without a usable id', () => {
    expect(toOwnerProfile(null)).toBeNull();
    expect(toOwnerProfile('owner-1')).toBeNull();
    expect(toOwnerProfile({ full_name: 'No id' })).toBeNull();
    expect(toOwnerProfile({ id: '' })).toBeNull();
    expect(toOwnerProfile({ id: 42 })).toBeNull();
  });

  it('normalises missing or non-string display fields to null', () => {
    expect(toOwnerProfile({ id: 'owner-1' })).toEqual({
      id: 'owner-1',
      full_name: null,
      avatar_url: null,
    });
    expect(
      toOwnerProfile({ id: 'owner-1', full_name: 42, avatar_url: {} }),
    ).toEqual({ id: 'owner-1', full_name: null, avatar_url: null });
  });
});

describe('toOwnerProfileMap', () => {
  it('indexes valid rows by id and skips invalid ones', () => {
    const map = toOwnerProfileMap([
      { id: 'owner-1', full_name: 'One', avatar_url: null },
      { id: 'owner-1', full_name: 'Duplicate', avatar_url: null },
      { full_name: 'No id' },
      null,
    ]);

    expect(map.size).toBe(1);
    expect(map.get('owner-1')?.full_name).toBe('Duplicate');
  });
});
