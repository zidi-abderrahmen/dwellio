import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

import { useFavorite } from '../../context/FavoriteContext';
import { formatPrice, propertyTypeLabel } from '../../lib/formatters';
import { theme, spacing, radius } from '../../theme';
import type {
  ListingType,
  PropertyStatus,
  PropertyWithRelations,
} from '../../types/property';

const colors = theme.colors;
const MAX_COMPARE_PROPERTIES = 3;

type ListingFilter = 'all' | ListingType;
type PropertySort = 'saved' | 'price-low' | 'price-high' | 'newest';

const listingFilters: { value: ListingFilter; label: string }[] = [
  { value: 'all', label: 'All homes' },
  { value: 'sale', label: 'For sale' },
  { value: 'rent', label: 'For rent' },
];

const sortOptions: { value: PropertySort; label: string }[] = [
  { value: 'saved', label: 'Recently saved' },
  { value: 'price-low', label: 'Price: low to high' },
  { value: 'price-high', label: 'Price: high to low' },
  { value: 'newest', label: 'Newest listings' },
];

function availabilityLabel(status: PropertyStatus): string | null {
  if (status === 'sold') return 'Sold';
  if (status === 'rented') return 'Rented';
  if (status === 'hidden') return 'Unavailable';
  return null;
}

function propertyImage(property: PropertyWithRelations): string | null {
  const firstImage = [...(property.property_images ?? [])].sort(
    (first, second) => first.position - second.position,
  )[0];
  return firstImage?.image_url ?? null;
}

function SavedPropertyCard({
  property,
  compareMode,
  selected,
  onOpen,
  onRemove,
  onToggleCompare,
}: {
  property: PropertyWithRelations;
  compareMode: boolean;
  selected: boolean;
  onOpen: () => void;
  onRemove: () => void;
  onToggleCompare: () => void;
}) {
  const image = propertyImage(property);
  const unavailableLabel = availabilityLabel(property.status);
  const listingLabel = property.listing_type === 'rent' ? 'For rent' : 'For sale';

  return (
    <View style={styles.propertyCard}>
      <View style={styles.propertyImageFrame}>
        <Pressable
          accessibilityLabel={`View ${property.title}`}
          accessibilityRole="button"
          onPress={onOpen}
          style={StyleSheet.absoluteFill}
        >
          {image ? (
            <Image
              accessibilityLabel={`${propertyTypeLabel(property.property_type)} in ${property.city}`}
              contentFit="cover"
              source={{ uri: image }}
              style={styles.propertyImage}
              transition={180}
            />
          ) : (
            <View style={styles.imagePlaceholder}>
              <Ionicons
                color={colors.onSurfaceVariant}
                name="image-outline"
                size={32}
              />
              <Text style={styles.imagePlaceholderText}>No photo available</Text>
            </View>
          )}
        </Pressable>

        <View style={styles.imageBadges}>
          <View style={styles.listingBadge}>
            <Text style={styles.listingBadgeText}>{listingLabel}</Text>
          </View>
          {unavailableLabel ? (
            <View style={styles.statusBadge}>
              <Text style={styles.statusBadgeText}>{unavailableLabel}</Text>
            </View>
          ) : null}
        </View>

        {compareMode ? (
          <Pressable
            accessibilityLabel={
              selected
                ? `Remove ${property.title} from comparison`
                : `Add ${property.title} to comparison`
            }
            accessibilityRole="checkbox"
            accessibilityState={{ checked: selected }}
            onPress={onToggleCompare}
            style={[styles.compareCheck, selected && styles.compareCheckSelected]}
          >
            <Ionicons
              color={selected ? colors.onPrimary : colors.onBackground}
              name={selected ? 'checkmark' : 'add'}
              size={19}
            />
          </Pressable>
        ) : null}

        <Pressable
          accessibilityLabel={`Remove ${property.title} from saved homes`}
          accessibilityRole="button"
          onPress={onRemove}
          style={styles.favoriteButton}
        >
          <Ionicons color={colors.favorite} name="heart" size={20} />
        </Pressable>
      </View>

      <Pressable
        accessibilityLabel={`View details for ${property.title}`}
        accessibilityRole="button"
        onPress={onOpen}
        style={styles.propertyDetails}
      >
        <View style={styles.propertyHeading}>
          <View style={styles.propertyTitleGroup}>
            <Text style={styles.propertyType}>
              {propertyTypeLabel(property.property_type)}
            </Text>
            <Text numberOfLines={1} style={styles.propertyTitle}>
              {property.title}
            </Text>
          </View>
          <Ionicons
            color={colors.onSurfaceVariant}
            name="chevron-forward"
            size={18}
          />
        </View>

        <Text numberOfLines={1} style={styles.propertyLocation}>
          <Ionicons color={colors.onSurfaceVariant} name="location-outline" size={14} />{' '}
          {property.city}
          {property.address ? ` · ${property.address}` : ''}
        </Text>

        <View style={styles.propertyBottomRow}>
          <Text style={styles.propertyPrice}>
            {formatPrice(property.price)}
            {property.listing_type === 'rent' ? (
              <Text style={styles.pricePeriod}> / month</Text>
            ) : null}
          </Text>
          <View style={styles.propertyFacts}>
            {property.rooms !== null ? (
              <Fact icon="bed-outline" value={`${property.rooms}`} />
            ) : null}
            {property.bathrooms !== null ? (
              <Fact icon="water-outline" value={`${property.bathrooms}`} />
            ) : null}
            {property.surface_m2 !== null ? (
              <Fact icon="resize-outline" value={`${property.surface_m2} m²`} />
            ) : null}
          </View>
        </View>
      </Pressable>
    </View>
  );
}

function Fact({
  icon,
  value,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  value: string;
}) {
  return (
    <View style={styles.fact}>
      <Ionicons color={colors.onSurfaceVariant} name={icon} size={15} />
      <Text style={styles.factText}>{value}</Text>
    </View>
  );
}

function FilterChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.filterChip, selected && styles.filterChipSelected]}
    >
      <Text style={[styles.filterChipText, selected && styles.filterChipTextSelected]}>
        {label}
      </Text>
    </Pressable>
  );
}

function SavedHomesEmpty({
  filtered,
  onClearFilters,
  onExplore,
}: {
  filtered: boolean;
  onClearFilters: () => void;
  onExplore: () => void;
}) {
  return (
    <View style={styles.emptyState}>
      <View style={styles.emptyIcon}>
        <Ionicons
          color={colors.primary}
          name={filtered ? 'search-outline' : 'heart-outline'}
          size={30}
        />
      </View>
      <Text style={styles.emptyTitle}>
        {filtered ? 'No matching homes' : 'Your shortlist starts here'}
      </Text>
      <Text style={styles.emptyMessage}>
        {filtered
          ? 'Try another search or change your filters to see more saved homes.'
          : 'Save homes you love while browsing, then compare your favourites here.'}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={filtered ? onClearFilters : onExplore}
        style={styles.primaryButton}
      >
        <Text style={styles.primaryButtonText}>
          {filtered ? 'Clear search and filters' : 'Explore homes'}
        </Text>
        {!filtered ? (
          <Ionicons color={colors.onPrimary} name="arrow-forward" size={17} />
        ) : null}
      </Pressable>
    </View>
  );
}

function LoadingState() {
  return (
    <View style={styles.loadingState}>
      <ActivityIndicator color={colors.primary} size="large" />
      <Text style={styles.loadingText}>Loading your saved homes…</Text>
    </View>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={styles.errorState}>
      <View style={styles.emptyIcon}>
        <Ionicons color={colors.error} name="cloud-offline-outline" size={30} />
      </View>
      <Text style={styles.emptyTitle}>Saved homes couldn’t load</Text>
      <Text style={styles.emptyMessage}>
        Check your connection and try again. Your saved homes haven’t been changed.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={onRetry}
        style={styles.primaryButton}
      >
        <Ionicons color={colors.onPrimary} name="refresh-outline" size={17} />
        <Text style={styles.primaryButtonText}>Try again</Text>
      </Pressable>
    </View>
  );
}

function CompareSelectionBar({
  count,
  onClear,
  onCompare,
}: {
  count: number;
  onClear: () => void;
  onCompare: () => void;
}) {
  const canCompare = count >= 2;

  return (
    <View style={styles.compareBar}>
      <View style={styles.compareBarCopy}>
        <Text style={styles.compareBarTitle}>
          {canCompare ? `${count} homes selected` : 'Choose at least 2 homes'}
        </Text>
        <Text style={styles.compareBarSubtitle}>
          Compare up to {MAX_COMPARE_PROPERTIES} side by side
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !canCompare }}
        disabled={!canCompare}
        onPress={onCompare}
        style={[styles.compareBarButton, !canCompare && styles.buttonDisabled]}
      >
        <Text style={styles.compareBarButtonText}>Compare</Text>
      </Pressable>
      <Pressable
        accessibilityLabel="Clear selected homes"
        accessibilityRole="button"
        onPress={onClear}
        style={styles.clearCompareButton}
      >
        <Ionicons color={colors.onSurfaceVariant} name="close" size={19} />
      </Pressable>
    </View>
  );
}

function CompareModal({
  properties,
  visible,
  onClose,
}: {
  properties: PropertyWithRelations[];
  visible: boolean;
  onClose: () => void;
}) {
  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      transparent
      visible={visible}
    >
      <View style={styles.modalBackdrop}>
        <SafeAreaView edges={['bottom']} style={styles.compareSheet}>
          <View style={styles.sheetHandle} />
          <View style={styles.compareHeader}>
            <View style={styles.compareHeaderCopy}>
              <Text style={styles.compareTitle}>Compare homes</Text>
              <Text style={styles.compareHint}>Swipe to review each option</Text>
            </View>
            <Pressable
              accessibilityLabel="Close comparison"
              accessibilityRole="button"
              onPress={onClose}
              style={styles.closeButton}
            >
              <Ionicons color={colors.onBackground} name="close" size={21} />
            </Pressable>
          </View>
          <ScrollView
            contentContainerStyle={styles.compareColumns}
            horizontal
            showsHorizontalScrollIndicator={false}
          >
            {properties.map((property) => {
              const image = propertyImage(property);

              return (
                <View key={property.id} style={styles.compareColumn}>
                  {image ? (
                    <Image
                      contentFit="cover"
                      source={{ uri: image }}
                      style={styles.compareImage}
                    />
                  ) : (
                    <View style={[styles.compareImage, styles.compareImagePlaceholder]}>
                      <Ionicons
                        color={colors.onSurfaceVariant}
                        name="image-outline"
                        size={28}
                      />
                    </View>
                  )}
                  <Text style={styles.comparePrice}>
                    {formatPrice(property.price)}
                    {property.listing_type === 'rent' ? ' / month' : ''}
                  </Text>
                  <Text numberOfLines={2} style={styles.comparePropertyTitle}>
                    {property.title}
                  </Text>
                  <Text numberOfLines={1} style={styles.compareLocation}>
                    {property.city}
                  </Text>
                  <CompareFact label="Type" value={propertyTypeLabel(property.property_type)} />
                  <CompareFact
                    label="Bedrooms"
                    value={property.rooms === null ? '—' : `${property.rooms}`}
                  />
                  <CompareFact
                    label="Bathrooms"
                    value={property.bathrooms === null ? '—' : `${property.bathrooms}`}
                  />
                  <CompareFact
                    label="Area"
                    value={
                      property.surface_m2 === null
                        ? '—'
                        : `${property.surface_m2} m²`
                    }
                  />
                  <CompareFact
                    label="Availability"
                    value={availabilityLabel(property.status) ?? 'Available'}
                  />
                </View>
              );
            })}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

function CompareFact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.compareFact}>
      <Text style={styles.compareFactLabel}>{label}</Text>
      <Text numberOfLines={1} style={styles.compareFactValue}>
        {value}
      </Text>
    </View>
  );
}

export default function FavoritesScreen() {
  const router = useRouter();
  const { favoriteIds, remove: removeFavorite, getFavoriteProperties } =
    useFavorite();
  const [properties, setProperties] = useState<PropertyWithRelations[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchText, setSearchText] = useState('');
  const [listingFilter, setListingFilter] = useState<ListingFilter>('all');
  const [sortBy, setSortBy] = useState<PropertySort>('saved');
  const [compareMode, setCompareMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [compareVisible, setCompareVisible] = useState(false);
  const hasLoaded = useRef(false);

  const loadFavorites = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else if (!hasLoaded.current) {
        setLoading(true);
      }

      try {
        const result = await getFavoriteProperties();
        setProperties(result);
        hasLoaded.current = true;
        setError(null);
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Unable to load saved homes.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [getFavoriteProperties],
  );

  useEffect(() => {
    void loadFavorites();
  }, [favoriteIds, loadFavorites]);

  const filteredProperties = useMemo(() => {
    const query = searchText.trim().toLocaleLowerCase();
    const matching = properties.filter((property) => {
      const matchesListing =
        listingFilter === 'all' || property.listing_type === listingFilter;
      const searchableText = [
        property.title,
        property.city,
        property.address ?? '',
        propertyTypeLabel(property.property_type),
      ]
        .join(' ')
        .toLocaleLowerCase();

      return matchesListing && (!query || searchableText.includes(query));
    });

    if (sortBy === 'price-low') {
      return matching.sort((first, second) => first.price - second.price);
    }
    if (sortBy === 'price-high') {
      return matching.sort((first, second) => second.price - first.price);
    }
    if (sortBy === 'newest') {
      return matching.sort(
        (first, second) =>
          new Date(second.created_at).getTime() -
          new Date(first.created_at).getTime(),
      );
    }

    return matching;
  }, [listingFilter, properties, searchText, sortBy]);

  const selectedProperties = useMemo(
    () => properties.filter((property) => selectedIds.includes(property.id)),
    [properties, selectedIds],
  );

  const handleRemove = useCallback(
    async (property: PropertyWithRelations) => {
      const originalIndex = properties.findIndex(
        (item) => item.id === property.id,
      );
      setProperties((current) =>
        current.filter((item) => item.id !== property.id),
      );
      setSelectedIds((current) => current.filter((id) => id !== property.id));

      try {
        await removeFavorite(property.id);
      } catch (removeError) {
        setProperties((current) => {
          if (current.some((item) => item.id === property.id)) return current;
          const restored = [...current];
          restored.splice(
            Math.min(Math.max(originalIndex, 0), restored.length),
            0,
            property,
          );
          return restored;
        });
        setError(
          removeError instanceof Error
            ? removeError.message
            : 'Unable to remove this saved home.',
        );
      }
    },
    [properties, removeFavorite],
  );

  const toggleCompareMode = () => {
    setCompareMode((current) => !current);
    setSelectedIds([]);
  };

  const toggleCompareProperty = (propertyId: string) => {
    setSelectedIds((current) => {
      if (current.includes(propertyId)) {
        return current.filter((id) => id !== propertyId);
      }
      if (current.length >= MAX_COMPARE_PROPERTIES) {
        Alert.alert(
          'Compare up to 3 homes',
          'Remove a selected home before adding another.',
        );
        return current;
      }
      return [...current, propertyId];
    });
  };

  const showSortOptions = () => {
    Alert.alert(
      'Sort saved homes',
      undefined,
      [
        ...sortOptions.map((option) => ({
          text: `${sortBy === option.value ? '✓ ' : ''}${option.label}`,
          onPress: () => setSortBy(option.value),
        })),
        { text: 'Cancel', style: 'cancel' as const },
      ],
    );
  };

  const clearSearchAndFilters = () => {
    setSearchText('');
    setListingFilter('all');
  };

  const renderControls = (
    <View style={styles.controls}>
      {error ? (
        <View accessibilityRole="alert" style={styles.inlineError}>
          <Ionicons color={colors.error} name="alert-circle-outline" size={18} />
          <Text numberOfLines={2} style={styles.inlineErrorText}>
            {error}
          </Text>
          <Pressable
            accessibilityLabel="Dismiss error"
            accessibilityRole="button"
            onPress={() => setError(null)}
            style={styles.dismissError}
          >
            <Ionicons color={colors.error} name="close" size={18} />
          </Pressable>
        </View>
      ) : null}

      <View style={styles.searchBox}>
        <Ionicons color={colors.onSurfaceVariant} name="search-outline" size={20} />
        <TextInput
          accessibilityLabel="Search saved homes"
          onChangeText={setSearchText}
          placeholder="Search by area, address or home"
          placeholderTextColor={colors.onSurfaceVariant}
          returnKeyType="search"
          style={styles.searchInput}
          value={searchText}
        />
        {searchText ? (
          <Pressable
            accessibilityLabel="Clear search"
            accessibilityRole="button"
            onPress={() => setSearchText('')}
            style={styles.clearSearch}
          >
            <Ionicons color={colors.onSurfaceVariant} name="close-circle" size={19} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={styles.filterList}
        horizontal
        showsHorizontalScrollIndicator={false}
      >
        {listingFilters.map((filter) => (
          <FilterChip
            key={filter.value}
            label={filter.label}
            onPress={() => setListingFilter(filter.value)}
            selected={listingFilter === filter.value}
          />
        ))}
      </ScrollView>

      <View style={styles.resultsRow}>
        <Text style={styles.resultsCount}>
          {filteredProperties.length}{' '}
          {filteredProperties.length === 1 ? 'home' : 'homes'}
        </Text>
        <Pressable
          accessibilityLabel={`Sort saved homes. Current sort: ${
            sortOptions.find((option) => option.value === sortBy)?.label
          }`}
          accessibilityRole="button"
          onPress={showSortOptions}
          style={styles.sortButton}
        >
          <Ionicons color={colors.primary} name="swap-vertical-outline" size={17} />
          <Text style={styles.sortButtonText}>
            {sortOptions.find((option) => option.value === sortBy)?.label}
          </Text>
          <Ionicons color={colors.onSurfaceVariant} name="chevron-down" size={15} />
        </Pressable>
      </View>
    </View>
  );

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <StatusBar style="dark" />
      <View style={styles.pageHeader}>
        <View style={styles.headerCopy}>
          <Text style={styles.pageTitle}>Saved homes</Text>
          <Text style={styles.pageSubtitle}>
            Your shortlist, all in one place.
          </Text>
        </View>
        {!loading && properties.length > 1 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: compareMode }}
            onPress={toggleCompareMode}
            style={[styles.headerAction, compareMode && styles.headerActionActive]}
          >
            <Ionicons
              color={compareMode ? colors.onPrimary : colors.primary}
              name="git-compare-outline"
              size={17}
            />
            <Text
              style={[
                styles.headerActionText,
                compareMode && styles.headerActionTextActive,
              ]}
            >
              {compareMode ? 'Cancel' : 'Compare'}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {loading && properties.length === 0 ? (
        <LoadingState />
      ) : properties.length === 0 && error ? (
        <ErrorState onRetry={() => void loadFavorites()} />
      ) : properties.length === 0 ? (
        <SavedHomesEmpty
          filtered={false}
          onClearFilters={clearSearchAndFilters}
          onExplore={() => router.push('/')}
        />
      ) : (
        <FlatList
          contentContainerStyle={[
            styles.listContent,
            compareMode && styles.listContentCompare,
          ]}
          data={filteredProperties}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <SavedHomesEmpty
              filtered
              onClearFilters={clearSearchAndFilters}
              onExplore={() => router.push('/')}
            />
          }
          ListHeaderComponent={renderControls}
          refreshControl={
            <RefreshControl
              colors={[colors.primary]}
              onRefresh={() => void loadFavorites(true)}
              refreshing={refreshing}
              tintColor={colors.primary}
            />
          }
          renderItem={({ item }) => (
            <SavedPropertyCard
              compareMode={compareMode}
              onOpen={() =>
                router.push({
                  pathname: '/property/[id]',
                  params: { id: item.id },
                })
              }
              onRemove={() => void handleRemove(item)}
              onToggleCompare={() => toggleCompareProperty(item.id)}
              property={item}
              selected={selectedIds.includes(item.id)}
            />
          )}
          showsVerticalScrollIndicator={false}
        />
      )}

      {compareMode && properties.length > 0 ? (
        <CompareSelectionBar
          count={selectedIds.length}
          onClear={toggleCompareMode}
          onCompare={() => setCompareVisible(true)}
        />
      ) : null}

      <CompareModal
        onClose={() => setCompareVisible(false)}
        properties={selectedProperties}
        visible={compareVisible}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  pageHeader: {
    minHeight: 86,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerCopy: {
    flex: 1,
  },
  pageTitle: {
    color: colors.onBackground,
    fontSize: 27,
    lineHeight: 33,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  pageSubtitle: {
    marginTop: 2,
    color: colors.onSurfaceVariant,
    fontSize: 14,
    lineHeight: 20,
  },
  headerAction: {
    minHeight: 42,
    paddingHorizontal: 13,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.outline,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  headerActionActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  headerActionText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '600',
  },
  headerActionTextActive: {
    color: colors.onPrimary,
  },
  controls: {
    paddingBottom: spacing.md,
  },
  inlineError: {
    minHeight: 44,
    marginBottom: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: '#FFF1F0',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  inlineErrorText: {
    flex: 1,
    color: colors.error,
    fontSize: 13,
    lineHeight: 18,
  },
  dismissError: {
    padding: spacing.xs,
  },
  searchBox: {
    minHeight: 52,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    minHeight: 48,
    paddingVertical: 0,
    color: colors.onBackground,
    fontSize: 14,
  },
  clearSearch: {
    padding: 4,
  },
  filterList: {
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  filterChip: {
    minHeight: 38,
    paddingHorizontal: 15,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.outline,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterChipText: {
    color: colors.onBackground,
    fontSize: 13,
    fontWeight: '500',
  },
  filterChipTextSelected: {
    color: colors.onPrimary,
  },
  resultsRow: {
    minHeight: 38,
    paddingTop: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  resultsCount: {
    color: colors.onSurfaceVariant,
    fontSize: 13,
    fontWeight: '500',
  },
  sortButton: {
    maxWidth: '75%',
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  sortButtonText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '600',
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
  },
  listContentCompare: {
    paddingBottom: 112,
  },
  propertyCard: {
    marginBottom: spacing.lg,
    overflow: 'hidden',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surface,
  },
  propertyImageFrame: {
    position: 'relative',
    width: '100%',
    aspectRatio: 1.68,
    overflow: 'hidden',
    backgroundColor: colors.surfaceVariant,
  },
  propertyImage: {
    width: '100%',
    height: '100%',
  },
  imagePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  imagePlaceholderText: {
    color: colors.onSurfaceVariant,
    fontSize: 12,
  },
  imageBadges: {
    position: 'absolute',
    left: spacing.md,
    bottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  listingBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  listingBadgeText: {
    color: colors.onBackground,
    fontSize: 11,
    fontWeight: '700',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: 'rgba(23, 33, 31, 0.82)',
  },
  statusBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  favoriteButton: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  compareCheck: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.outline,
    backgroundColor: colors.surface,
  },
  compareCheckSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  propertyDetails: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  propertyHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  propertyTitleGroup: {
    flex: 1,
  },
  propertyType: {
    color: colors.onSurfaceVariant,
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  propertyTitle: {
    marginTop: 2,
    color: colors.onBackground,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '700',
  },
  propertyLocation: {
    marginTop: spacing.xs,
    color: colors.onSurfaceVariant,
    fontSize: 13,
    lineHeight: 19,
  },
  propertyBottomRow: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.outlineVariant,
    gap: spacing.sm,
  },
  propertyPrice: {
    color: colors.primary,
    fontSize: 19,
    lineHeight: 25,
    fontWeight: '700',
  },
  pricePeriod: {
    color: colors.onSurfaceVariant,
    fontSize: 12,
    fontWeight: '400',
  },
  propertyFacts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.md,
  },
  fact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  factText: {
    color: colors.onSurfaceVariant,
    fontSize: 12,
  },
  emptyState: {
    minHeight: 390,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorState: {
    flex: 1,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIcon: {
    width: 66,
    height: 66,
    marginBottom: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: '#E8F2EF',
  },
  emptyTitle: {
    color: colors.onBackground,
    fontSize: 20,
    lineHeight: 27,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyMessage: {
    maxWidth: 320,
    marginTop: spacing.sm,
    color: colors.onSurfaceVariant,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  primaryButton: {
    minHeight: 48,
    marginTop: spacing.lg,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  primaryButtonText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  loadingState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  loadingText: {
    color: colors.onSurfaceVariant,
    fontSize: 14,
  },
  compareBar: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.md,
    minHeight: 76,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    shadowColor: '#17211F',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 5,
  },
  compareBarCopy: {
    flex: 1,
  },
  compareBarTitle: {
    color: colors.onBackground,
    fontSize: 13,
    fontWeight: '700',
  },
  compareBarSubtitle: {
    marginTop: 2,
    color: colors.onSurfaceVariant,
    fontSize: 11,
  },
  compareBarButton: {
    minHeight: 42,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  compareBarButtonText: {
    color: colors.onPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  buttonDisabled: {
    opacity: 0.48,
  },
  clearCompareButton: {
    width: 36,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(14, 23, 21, 0.38)',
  },
  compareSheet: {
    height: '88%',
    paddingTop: spacing.sm,
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    marginBottom: spacing.md,
    alignSelf: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.outline,
  },
  compareHeader: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  compareHeaderCopy: {
    flex: 1,
  },
  compareTitle: {
    color: colors.onBackground,
    fontSize: 21,
    lineHeight: 28,
    fontWeight: '700',
  },
  compareHint: {
    marginTop: 2,
    color: colors.onSurfaceVariant,
    fontSize: 13,
  },
  closeButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  compareColumns: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  compareColumn: {
    width: 228,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surface,
  },
  compareImage: {
    width: '100%',
    height: 130,
    overflow: 'hidden',
    borderRadius: radius.md,
    backgroundColor: colors.surfaceVariant,
  },
  compareImagePlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  comparePrice: {
    marginTop: spacing.md,
    color: colors.primary,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '700',
  },
  comparePropertyTitle: {
    minHeight: 42,
    marginTop: spacing.xs,
    color: colors.onBackground,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },
  compareLocation: {
    marginBottom: spacing.sm,
    color: colors.onSurfaceVariant,
    fontSize: 12,
  },
  compareFact: {
    minHeight: 39,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.outlineVariant,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  compareFactLabel: {
    color: colors.onSurfaceVariant,
    fontSize: 11,
  },
  compareFactValue: {
    flexShrink: 1,
    color: colors.onBackground,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'right',
  },
});
