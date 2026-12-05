import React, {
  useCallback,
  useMemo,
  useRef,
  useState,
  useEffect,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ListRenderItemInfo,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Snackbar } from 'react-native-paper';

import { deleteProperty, getMyProperties } from '../services/propertyService';
import type { PropertySearchResult } from '../types/property';
import { formatPrice, propertyTypeLabel } from '../lib/formatters';
import {
  filterMyListings,
  getListingStatusCounts,
  getListingStatusLabel,
  type ListingStatusFilter,
} from '../utils/myListings';
import { radius, spacing, theme, typography } from '../theme';

const colors = theme.colors;

const statusFilters: { label: string; value: ListingStatusFilter }[] = [
  { label: 'All', value: 'all' },
  { label: 'Active', value: 'active' },
  { label: 'Hidden', value: 'hidden' },
  { label: 'Closed', value: 'closed' },
];

function getListingTypeLabel(
  listingType: PropertySearchResult['listing_type'],
): string {
  return listingType === 'sale' ? 'For sale' : 'For rent';
}

function getPropertyFacts(property: PropertySearchResult): string {
  return [
    propertyTypeLabel(property.property_type),
    property.rooms !== null ? `${property.rooms} bd` : null,
    property.bathrooms !== null ? `${property.bathrooms} ba` : null,
    property.surface_m2 !== null ? `${property.surface_m2} m²` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

function ListingStatusBadge({
  status,
}: {
  status: PropertySearchResult['status'];
}) {
  const badgeStyle =
    status === 'active'
      ? styles.liveBadge
      : status === 'hidden'
        ? styles.hiddenBadge
        : styles.closedBadge;
  const textStyle =
    status === 'active'
      ? styles.liveBadgeText
      : status === 'hidden'
        ? styles.hiddenBadgeText
        : styles.closedBadgeText;

  return (
    <View style={[styles.statusBadge, badgeStyle]}>
      <View style={[styles.statusDot, textStyle]} />
      <Text style={[styles.statusBadgeText, textStyle]}>
        {getListingStatusLabel(status)}
      </Text>
    </View>
  );
}

function ListingCard({
  property,
  deleting,
  actionsDisabled,
  onPreview,
  onEdit,
  onDelete,
}: {
  property: PropertySearchResult;
  deleting: boolean;
  actionsDisabled: boolean;
  onPreview: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const imageUrl = property.property_images[0]?.image_url;
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [imageUrl]);

  const priceSuffix = property.listing_type === 'rent' ? ' / month' : '';

  return (
    <View style={styles.listingCard}>
      <Pressable
        accessibilityLabel={`${property.title}, ${formatPrice(property.price)}${priceSuffix}, ${property.city}. Preview listing.`}
        accessibilityRole="button"
        onPress={onPreview}
        style={styles.listingPreview}
      >
        <View style={styles.photoFrame}>
          {imageUrl && !imageFailed ? (
            <Image
              source={{ uri: imageUrl }}
              style={styles.propertyImage}
              contentFit="cover"
              transition={150}
              onError={() => setImageFailed(true)}
              accessible={false}
            />
          ) : (
            <View style={styles.imagePlaceholder}>
              <Ionicons
                name="image-outline"
                size={26}
                color={colors.placeholder}
              />
            </View>
          )}
          <ListingStatusBadge status={property.status} />
        </View>

        <View style={styles.listingDetails}>
          <Text style={styles.listingType}>
            {getListingTypeLabel(property.listing_type)}
          </Text>
          <Text style={styles.listingPrice} numberOfLines={1}>
            {formatPrice(property.price)}
            {priceSuffix ? (
              <Text style={styles.priceSuffix}>{priceSuffix}</Text>
            ) : null}
          </Text>
          <Text style={styles.listingTitle} numberOfLines={2}>
            {property.title}
          </Text>
          <View style={styles.locationRow}>
            <Ionicons
              name="location-outline"
              size={14}
              color={colors.secondary}
            />
            <Text style={styles.locationText} numberOfLines={1}>
              {property.city}
            </Text>
          </View>
          <Text style={styles.propertyFacts} numberOfLines={1}>
            {getPropertyFacts(property)}
          </Text>
        </View>
      </Pressable>

      <View style={styles.cardDivider} />
      <View style={styles.cardActions}>
        <Pressable
          accessibilityLabel={`Edit ${property.title}`}
          accessibilityRole="button"
          accessibilityState={{ disabled: actionsDisabled }}
          disabled={actionsDisabled}
          onPress={onEdit}
          style={[
            styles.editButton,
            actionsDisabled && styles.disabledButton,
          ]}
        >
          <Ionicons name="create-outline" size={18} color={colors.primary} />
          <Text style={styles.editButtonText}>Edit listing</Text>
        </Pressable>
        <Pressable
          accessibilityLabel={`Delete ${property.title}`}
          accessibilityRole="button"
          accessibilityState={{ disabled: actionsDisabled }}
          disabled={actionsDisabled}
          onPress={onDelete}
          style={[
            styles.deleteButton,
            actionsDisabled && styles.disabledButton,
          ]}
        >
          {deleting ? (
            <ActivityIndicator size="small" color={colors.error} />
          ) : (
            <Ionicons name="trash-outline" size={19} color={colors.error} />
          )}
        </Pressable>
      </View>
    </View>
  );
}

function ListingSkeleton() {
  return (
    <View style={styles.skeletonCard} accessibilityLabel="Loading listing">
      <View style={styles.skeletonImage} />
      <View style={styles.skeletonDetails}>
        <View style={[styles.skeletonLine, styles.skeletonEyebrow]} />
        <View style={[styles.skeletonLine, styles.skeletonPrice]} />
        <View style={[styles.skeletonLine, styles.skeletonTitle]} />
        <View style={[styles.skeletonLine, styles.skeletonLocation]} />
      </View>
    </View>
  );
}

export default function MyListingsScreen() {
  const router = useRouter();
  const [properties, setProperties] = useState<PropertySearchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [deletingPropertyId, setDeletingPropertyId] = useState<string | null>(
    null,
  );
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<ListingStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const isMounted = useRef(false);
  const requestId = useRef(0);

  const loadProperties = useCallback(async (isRefresh = false) => {
    const currentRequestId = ++requestId.current;

    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setLoadError(null);

    try {
      const result = await getMyProperties();

      if (isMounted.current && requestId.current === currentRequestId) {
        setProperties(result);
      }
    } catch (error) {
      console.error('Failed to load your properties:', error);

      if (isMounted.current && requestId.current === currentRequestId) {
        setLoadError('Unable to load your properties. Please try again.');
      }
    } finally {
      if (isMounted.current && requestId.current === currentRequestId) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      isMounted.current = true;
      void loadProperties();

      return () => {
        isMounted.current = false;
        requestId.current += 1;
      };
    }, [loadProperties]),
  );

  const handleDeleteProperty = useCallback(
    async (property: PropertySearchResult) => {
      setDeletingPropertyId(property.id);

      try {
        await deleteProperty(property.id);

        if (!isMounted.current) {
          return;
        }

        await loadProperties(true);
        if (isMounted.current) {
          setFeedbackMessage(`"${property.title}" was deleted.`);
        }
      } catch (error) {
        console.error('Failed to delete property:', error);
        if (isMounted.current) {
          setFeedbackMessage(
            error instanceof Error
              ? error.message
              : 'Unable to delete the property. Please try again.',
          );
        }
      } finally {
        if (isMounted.current) {
          setDeletingPropertyId(null);
        }
      }
    },
    [loadProperties],
  );

  const confirmDeleteProperty = useCallback(
    (property: PropertySearchResult) => {
      Alert.alert(
        'Delete listing?',
        `This will permanently delete "${property.title}". This action cannot be undone.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: () => void handleDeleteProperty(property),
          },
        ],
        { cancelable: true },
      );
    },
    [handleDeleteProperty],
  );

  const listingCounts = useMemo(
    () => getListingStatusCounts(properties),
    [properties],
  );
  const hasUnloadedSummary =
    properties.length === 0 && (loading || loadError !== null);
  const filteredProperties = useMemo(
    () => filterMyListings(properties, statusFilter, searchQuery),
    [properties, searchQuery, statusFilter],
  );

  const getFilterCount = useCallback(
    (filter: ListingStatusFilter) => {
      switch (filter) {
        case 'all':
          return properties.length;
        case 'active':
          return listingCounts.active;
        case 'hidden':
          return listingCounts.hidden;
        case 'closed':
          return listingCounts.closed;
      }
    },
    [listingCounts, properties.length],
  );

  const renderProperty = useCallback(
    ({ item }: ListRenderItemInfo<PropertySearchResult>) => (
      <ListingCard
        property={item}
        deleting={deletingPropertyId === item.id}
        actionsDisabled={deletingPropertyId !== null}
        onPreview={() =>
          router.push({
            pathname: '/property/[id]',
            params: { id: item.id },
          })
        }
        onEdit={() =>
          router.push({
            pathname: '/add',
            params: { propertyId: item.id },
          })
        }
        onDelete={() => confirmDeleteProperty(item)}
      />
    ),
    [confirmDeleteProperty, deletingPropertyId, router],
  );

  const listEmptyContent = loading && properties.length === 0 ? (
    <View style={styles.skeletonList}>
      <ListingSkeleton />
      <ListingSkeleton />
      <Text style={styles.stateText}>Loading your listings...</Text>
    </View>
  ) : loadError && properties.length === 0 ? (
    <View style={styles.stateContainer}>
      <View style={styles.stateIcon}>
        <Ionicons name="cloud-offline-outline" size={28} color={colors.error} />
      </View>
      <Text style={styles.emptyTitle}>We couldn’t load your listings</Text>
      <Text style={styles.stateText}>{loadError}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => void loadProperties()}
        style={styles.primaryButton}
      >
        <Text style={styles.primaryButtonText}>Try again</Text>
      </Pressable>
    </View>
  ) : properties.length === 0 ? (
    <View style={styles.stateContainer}>
      <View style={styles.stateIcon}>
        <Ionicons
          name="home-outline"
          size={28}
          color={colors.primary}
        />
      </View>
      <Text style={styles.emptyTitle}>Your portfolio starts here</Text>
      <Text style={styles.stateText}>
        Add your first property to manage its listing in one place.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/add')}
        style={styles.primaryButton}
      >
        <Ionicons name="add" size={19} color={colors.onPrimary} />
        <Text style={styles.primaryButtonText}>Add a property</Text>
      </Pressable>
    </View>
  ) : (
    <View style={styles.stateContainer}>
      <View style={styles.stateIcon}>
        <Ionicons
          name="search-outline"
          size={28}
          color={colors.secondary}
        />
      </View>
      <Text style={styles.emptyTitle}>No matching listings</Text>
      <Text style={styles.stateText}>
        Try another search or clear the selected filters.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setStatusFilter('all');
          setSearchQuery('');
        }}
        style={styles.secondaryButton}
      >
        <Text style={styles.secondaryButtonText}>Clear filters</Text>
      </Pressable>
    </View>
  );

  const listHeaderContent =
    properties.length > 0 && (loading || loadError) ? (
      <View style={styles.listFeedback}>
        {loading ? (
          <>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.stateText}>Updating your listings...</Text>
          </>
        ) : (
          <>
            <Text accessibilityRole="alert" style={styles.inlineErrorText}>
              {loadError}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => void loadProperties()}
              style={styles.retryButton}
            >
              <Text style={styles.retryButtonText}>Retry</Text>
            </Pressable>
          </>
        )}
      </View>
    ) : undefined;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>OWNER PORTFOLIO</Text>
          <Text style={styles.title}>My listings</Text>
        </View>
        <Pressable
          accessibilityLabel="Add a property"
          accessibilityRole="button"
          onPress={() => router.push('/add')}
          style={styles.addButton}
        >
          <Ionicons name="add" size={20} color={colors.onPrimary} />
          <Text style={styles.addButtonText}>Add listing</Text>
        </Pressable>
      </View>

      <View style={styles.summaryRow}>
        <View style={styles.summaryCard}>
          <View style={[styles.summaryIcon, styles.activeSummaryIcon]}>
            <Ionicons name="checkmark-circle-outline" size={17} color={colors.success} />
          </View>
          <Text style={styles.summaryCount}>
            {hasUnloadedSummary ? '--' : listingCounts.active}
          </Text>
          <Text style={styles.summaryLabel}>Active</Text>
        </View>
        <View style={styles.summaryCard}>
          <View style={[styles.summaryIcon, styles.hiddenSummaryIcon]}>
            <Ionicons name="eye-off-outline" size={17} color={colors.secondary} />
          </View>
          <Text style={styles.summaryCount}>
            {hasUnloadedSummary ? '--' : listingCounts.hidden}
          </Text>
          <Text style={styles.summaryLabel}>Hidden</Text>
        </View>
        <View style={styles.summaryCard}>
          <View style={[styles.summaryIcon, styles.closedSummaryIcon]}>
            <Ionicons name="checkmark-done-outline" size={17} color={colors.secondary} />
          </View>
          <Text style={styles.summaryCount}>
            {hasUnloadedSummary ? '--' : listingCounts.closed}
          </Text>
          <Text style={styles.summaryLabel}>Closed</Text>
        </View>
      </View>

      <View style={styles.searchField}>
        <Ionicons name="search-outline" size={19} color={colors.secondary} />
        <TextInput
          accessibilityLabel="Search listings by name or area"
          placeholder="Search by name or area"
          placeholderTextColor={colors.placeholder}
          returnKeyType="search"
          value={searchQuery}
          onChangeText={setSearchQuery}
          style={styles.searchInput}
        />
        {searchQuery.length > 0 ? (
          <Pressable
            accessibilityLabel="Clear search"
            accessibilityRole="button"
            onPress={() => setSearchQuery('')}
            hitSlop={8}
            style={styles.clearSearchButton}
          >
            <Ionicons name="close-circle" size={19} color={colors.secondary} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.filtersContainer}>
        <FlatList
          horizontal
          data={statusFilters}
          keyExtractor={(item) => item.value}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filtersContent}
          renderItem={({ item }) => {
            const selected = statusFilter === item.value;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setStatusFilter(item.value)}
                style={[
                  styles.filterChip,
                  selected && styles.selectedFilterChip,
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    selected && styles.selectedFilterChipText,
                  ]}
                >
                  {item.label}
                </Text>
                <Text
                  style={[
                    styles.filterCount,
                    selected && styles.selectedFilterChipText,
                  ]}
                >
                  {getFilterCount(item.value)}
                </Text>
              </Pressable>
            );
          }}
        />
      </View>

      <FlatList
        data={filteredProperties}
        keyExtractor={(item) => item.id}
        renderItem={renderProperty}
        extraData={deletingPropertyId}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.listContent,
          filteredProperties.length === 0 && styles.emptyListContent,
        ]}
        ListHeaderComponent={listHeaderContent}
        ListEmptyComponent={listEmptyContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadProperties(true)}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        initialNumToRender={4}
        windowSize={5}
      />

      <Snackbar
        visible={feedbackMessage !== null}
        onDismiss={() => setFeedbackMessage(null)}
        duration={4000}
      >
        {feedbackMessage ?? ''}
      </Snackbar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    minHeight: 76,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  headerCopy: {
    flexShrink: 1,
  },
  eyebrow: {
    ...theme.fonts.labelMedium,
    color: colors.secondary,
    letterSpacing: 1,
  },
  title: {
    ...theme.fonts.titleLarge,
    color: colors.onBackground,
    marginTop: 1,
  },
  addButton: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
  },
  addButtonText: {
    ...theme.fonts.labelLarge,
    color: colors.onPrimary,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  summaryCard: {
    flex: 1,
    minHeight: 84,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surface,
  },
  summaryIcon: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeSummaryIcon: {
    backgroundColor: '#E8F4EE',
  },
  hiddenSummaryIcon: {
    backgroundColor: colors.surfaceVariant,
  },
  closedSummaryIcon: {
    backgroundColor: colors.surfaceVariant,
  },
  summaryCount: {
    ...theme.fonts.titleMedium,
    color: colors.onBackground,
    marginTop: spacing.xs,
  },
  summaryLabel: {
    ...theme.fonts.bodySmall,
    color: colors.secondary,
  },
  searchField: {
    minHeight: 48,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.outline,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  searchInput: {
    ...theme.fonts.bodyMedium,
    flex: 1,
    minHeight: 46,
    paddingVertical: 0,
    color: colors.onBackground,
  },
  clearSearchButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filtersContainer: {
    height: 42,
    marginBottom: spacing.sm,
  },
  filtersContent: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  filterChip: {
    minHeight: 34,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.outline,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  selectedFilterChip: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  filterChipText: {
    ...theme.fonts.labelMedium,
    color: colors.secondary,
  },
  filterCount: {
    ...theme.fonts.bodySmall,
    color: colors.secondary,
  },
  selectedFilterChipText: {
    color: colors.onPrimary,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  emptyListContent: {
    flexGrow: 1,
  },
  listingCard: {
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surface,
  },
  listingPreview: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  photoFrame: {
    width: 108,
    height: 124,
    position: 'relative',
    overflow: 'hidden',
    borderRadius: radius.md,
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
  },
  statusBadge: {
    position: 'absolute',
    left: spacing.xs,
    top: spacing.xs,
    minHeight: 24,
    paddingHorizontal: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: radius.full,
  },
  liveBadge: {
    backgroundColor: '#E8F4EE',
  },
  hiddenBadge: {
    backgroundColor: colors.surfaceVariant,
  },
  closedBadge: {
    backgroundColor: colors.surface,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: radius.full,
  },
  liveBadgeText: {
    color: colors.success,
    backgroundColor: colors.success,
  },
  hiddenBadgeText: {
    color: colors.secondary,
    backgroundColor: colors.secondary,
  },
  closedBadgeText: {
    color: colors.secondary,
    backgroundColor: colors.secondary,
  },
  statusBadgeText: {
    ...theme.fonts.labelMedium,
    fontSize: 10,
    lineHeight: 14,
  },
  listingDetails: {
    flex: 1,
    justifyContent: 'center',
    minWidth: 0,
  },
  listingType: {
    ...theme.fonts.labelMedium,
    color: colors.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  listingPrice: {
    ...typography.price,
    fontSize: 18,
    lineHeight: 24,
    marginTop: 1,
  },
  priceSuffix: {
    ...theme.fonts.bodySmall,
    color: colors.secondary,
  },
  listingTitle: {
    ...theme.fonts.titleMedium,
    color: colors.onBackground,
    marginTop: spacing.xs,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginTop: spacing.xs,
  },
  locationText: {
    ...theme.fonts.bodySmall,
    flex: 1,
    color: colors.secondary,
  },
  propertyFacts: {
    ...theme.fonts.bodySmall,
    marginTop: spacing.xs,
    color: colors.secondary,
  },
  cardDivider: {
    height: StyleSheet.hairlineWidth,
    marginTop: spacing.md,
    backgroundColor: colors.outlineVariant,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  editButton: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.outline,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  editButtonText: {
    ...theme.fonts.labelLarge,
    color: colors.primary,
  },
  deleteButton: {
    width: 48,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.outline,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  disabledButton: {
    opacity: 0.55,
  },
  skeletonList: {
    gap: spacing.md,
  },
  skeletonCard: {
    minHeight: 150,
    padding: spacing.md,
    flexDirection: 'row',
    gap: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  skeletonImage: {
    width: 108,
    height: 124,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceVariant,
  },
  skeletonDetails: {
    flex: 1,
    justifyContent: 'center',
    gap: spacing.sm,
  },
  skeletonLine: {
    height: 12,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceVariant,
  },
  skeletonEyebrow: {
    width: '44%',
    height: 9,
  },
  skeletonPrice: {
    width: '62%',
    height: 18,
  },
  skeletonTitle: {
    width: '90%',
  },
  skeletonLocation: {
    width: '56%',
  },
  listFeedback: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  inlineErrorText: {
    ...typography.body,
    color: colors.error,
    textAlign: 'center',
  },
  retryButton: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  retryButtonText: {
    ...theme.fonts.labelLarge,
    color: colors.primary,
  },
  stateContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
    gap: spacing.md,
  },
  stateIcon: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.surfaceVariant,
  },
  stateText: {
    ...typography.body,
    color: colors.secondary,
    textAlign: 'center',
  },
  emptyTitle: {
    ...theme.fonts.titleMedium,
    color: colors.onBackground,
    textAlign: 'center',
  },
  primaryButton: {
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
  },
  primaryButtonText: {
    ...theme.fonts.labelLarge,
    color: colors.onPrimary,
  },
  secondaryButton: {
    minHeight: 44,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.outline,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  secondaryButtonText: {
    ...theme.fonts.labelLarge,
    color: colors.primary,
  },
});
