import type { PropertySearchResult, PropertyStatus } from '../types/property';

export type ListingStatusFilter = 'all' | 'active' | 'hidden' | 'closed';

export interface ListingStatusCounts {
  active: number;
  hidden: number;
  closed: number;
}

export function getListingStatusCounts(
  properties: PropertySearchResult[],
): ListingStatusCounts {
  return properties.reduce<ListingStatusCounts>(
    (counts, property) => {
      if (property.status === 'active') counts.active += 1;
      else if (property.status === 'hidden') counts.hidden += 1;
      else counts.closed += 1;
      return counts;
    },
    { active: 0, hidden: 0, closed: 0 },
  );
}

export function filterMyListings(
  properties: PropertySearchResult[],
  statusFilter: ListingStatusFilter,
  searchQuery: string,
): PropertySearchResult[] {
  const query = searchQuery.trim().toLowerCase();

  return properties.filter((property) => {
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'active' && property.status === 'active') ||
      (statusFilter === 'hidden' && property.status === 'hidden') ||
      (statusFilter === 'closed' &&
        (property.status === 'sold' || property.status === 'rented'));

    if (!matchesStatus) return false;
    if (!query) return true;

    return [property.title, property.city, property.address]
      .filter(Boolean)
      .some((value) => value?.toLowerCase().includes(query));
  });
}

export function getListingStatusLabel(status: PropertyStatus): string {
  switch (status) {
    case 'active':
      return 'Live';
    case 'hidden':
      return 'Hidden';
    case 'sold':
      return 'Sold';
    case 'rented':
      return 'Rented';
  }
}
