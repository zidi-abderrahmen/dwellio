/**
 * Resolves what the property-details screen should do with the "Contact the
 * owner" action.
 *
 * Ownership is decided from `properties.owner_id` only. The owner profile is
 * public display data and must never be used as the source of truth for
 * ownership or chat creation.
 */
export type ContactOwnerResolution =
  | { status: 'ready'; ownerId: string; isOwnListing: false }
  | { status: 'own-listing'; ownerId: string; isOwnListing: true }
  | { status: 'missing-owner'; isOwnListing: false }
  | { status: 'signed-out'; isOwnListing: false };

export function resolveContactOwner(
  propertyOwnerId: string | null | undefined,
  currentUserId: string | null | undefined,
): ContactOwnerResolution {
  const ownerId = typeof propertyOwnerId === 'string' ? propertyOwnerId.trim() : '';

  if (!ownerId) {
    return { status: 'missing-owner', isOwnListing: false };
  }

  if (!currentUserId) {
    return { status: 'signed-out', isOwnListing: false };
  }

  if (ownerId === currentUserId) {
    return { status: 'own-listing', ownerId, isOwnListing: true };
  }

  return { status: 'ready', ownerId, isOwnListing: false };
}

export function isOwnPropertyListing(
  propertyOwnerId: string | null | undefined,
  currentUserId: string | null | undefined,
): boolean {
  if (!propertyOwnerId || !currentUserId) return false;
  return propertyOwnerId === currentUserId;
}
