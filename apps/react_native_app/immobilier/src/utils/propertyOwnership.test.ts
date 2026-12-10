// Regression coverage for Contact Owner / own-listing resolution.
import { describe, expect, it } from 'vitest';

import {
  isOwnPropertyListing,
  resolveContactOwner,
} from './propertyOwnership';

describe('resolveContactOwner', () => {
  it('allows contacting the owner when the property belongs to someone else', () => {
    expect(resolveContactOwner('owner-1', 'buyer-1')).toEqual({
      status: 'ready',
      ownerId: 'owner-1',
      isOwnListing: false,
    });
  });

  it('blocks contacting the owner when the current user owns the property', () => {
    expect(resolveContactOwner('owner-1', 'owner-1')).toEqual({
      status: 'own-listing',
      ownerId: 'owner-1',
      isOwnListing: true,
    });
  });

  it('reports a missing owner when owner_id is null, undefined, or blank', () => {
    expect(resolveContactOwner(null, 'buyer-1').status).toBe('missing-owner');
    expect(resolveContactOwner(undefined, 'buyer-1').status).toBe('missing-owner');
    expect(resolveContactOwner('   ', 'buyer-1').status).toBe('missing-owner');
  });

  it('reports signed-out when there is no current user', () => {
    expect(resolveContactOwner('owner-1', null).status).toBe('signed-out');
    expect(resolveContactOwner('owner-1', undefined).status).toBe('signed-out');
  });

  it('uses the trimmed owner_id for chat creation', () => {
    expect(resolveContactOwner(' owner-1 ', 'buyer-1')).toEqual({
      status: 'ready',
      ownerId: 'owner-1',
      isOwnListing: false,
    });
  });
});

describe('isOwnPropertyListing', () => {
  it('is true only when owner_id matches the current user', () => {
    expect(isOwnPropertyListing('owner-1', 'owner-1')).toBe(true);
    expect(isOwnPropertyListing('owner-1', 'buyer-1')).toBe(false);
    expect(isOwnPropertyListing(null, 'buyer-1')).toBe(false);
    expect(isOwnPropertyListing('owner-1', null)).toBe(false);
  });
});
