// Runtime validation coverage for listing portfolio filters and summaries.
import { describe, expect, it } from 'vitest';

import type { PropertySearchResult } from '../types/property';
import {
  filterMyListings,
  getListingStatusCounts,
} from './myListings';

function createProperty(
  id: string,
  status: PropertySearchResult['status'],
  title: string,
  city: string,
): PropertySearchResult {
  return {
    id,
    owner_id: 'owner-1',
    title,
    description: null,
    listing_type: 'sale',
    property_type: 'apartment',
    price: 250_000,
    surface_m2: 90,
    rooms: 3,
    bathrooms: 1,
    city,
    address: null,
    latitude: null,
    longitude: null,
    status,
    created_at: '2026-12-05T12:00:00.000Z',
    updated_at: '2026-12-05T12:00:00.000Z',
    property_images: [],
    profiles: null,
  };
}

describe('my listing filters', () => {
  const properties = [
    createProperty('active-1', 'active', 'Garden apartment', 'Tunis'),
    createProperty('hidden-1', 'hidden', 'City studio', 'Sousse'),
    createProperty('sold-1', 'sold', 'Family home', 'Tunis'),
    createProperty('rented-1', 'rented', 'Coastal flat', 'Sfax'),
  ];

  it('counts active, hidden, and closed listings', () => {
    expect(getListingStatusCounts(properties)).toEqual({
      active: 1,
      hidden: 1,
      closed: 2,
    });
  });

  it('filters closed listings and matches text across title and city', () => {
    expect(
      filterMyListings(properties, 'closed', 'tunis').map(({ id }) => id),
    ).toEqual(['sold-1']);
    expect(
      filterMyListings(properties, 'all', 'studio').map(({ id }) => id),
    ).toEqual(['hidden-1']);
  });
});
