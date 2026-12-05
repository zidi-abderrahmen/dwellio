
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Pressable,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ListRenderItemInfo,
} from 'react-native';
import { Image } from 'expo-image';

import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect, usePathname, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import MapView, { Marker, type Region } from 'react-native-maps';

import PropertyFilterSheet from '../../components/property/PropertyFilterSheet';
import { AppLogo } from '../../components/AppLogo';
import { theme, spacing, radius, typography } from '../../theme';
import { getCurrentUser } from '../../services/authService';
import { getFilteredProperties } from '../../services/propertyService';
import { useFavorite } from '../../context/FavoriteContext';
import { useNotifications } from '../../context/NotificationContext';
import type {
  ListingType,
  PropertySearchResult,
  PropertyType,
} from '../../types/property';
import type { PropertyFilters } from '../../types/propertyFilters';

const colors = {
  ...theme.colors,
  primary: '#145C50',
  background: '#F7F6F2',
  surfaceVariant: '#F0F1EC',
  onBackground: '#182320',
  secondary: '#68736F',
  outline: '#E2E7E3',
  outlineVariant: '#E9ECE9',
};

type MappableProperty = PropertySearchResult & {
  latitude: number;
  longitude: number;
};

const propertyTypeLabels: Record<PropertyType, string> = {
  apartment: 'Apartment',
  house: 'House',
  villa: 'Villa',
  land: 'Land',
  office: 'Office',
  shop: 'Shop',
};

const defaultMapRegion: Region = {
  latitude: 36.8065,
  longitude: 10.1815,
  latitudeDelta: 0.18,
  longitudeDelta: 0.18,
};

function formatPrice(price: number): string {
  return `${price.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} DT`;
}

export default function HomeScreen() {
  const [properties, setProperties] = useState<PropertySearchResult[]>([]);
  const {
    favoriteIds,
    add: addFavorite,
    remove: removeFavorite,
    load: loadFavorites,
  } = useFavorite();

  const [searchText, setSearchText] = useState('');
  const [filters, setFilters] = useState<PropertyFilters>({});
  const [filterSheetVisible, setFilterSheetVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mapVisible, setMapVisible] = useState(false);
  const [selectedMapProperty, setSelectedMapProperty] =
    useState<PropertySearchResult | null>(null);

  const isMounted = useRef(false);
  const requestId = useRef(0);
  const mapRef = useRef<MapView>(null);
  const searchTextRef = useRef('');
  const filtersRef = useRef<PropertyFilters>({});
  filtersRef.current = filters;

  const skipNextSearchDebounce = useRef(false);
  const skipInitialSearchDebounce = useRef(true);
  const skipInitialFilterLoad = useRef(true);

  const router = useRouter();
  const pathname = usePathname();
  const { unreadCount } = useNotifications();

  const mapProperties = useMemo(
    () =>
      properties.filter(
        (property): property is MappableProperty =>
            property.latitude !== null &&
            property.longitude !== null &&
            Number.isFinite(property.latitude) &&
            Number.isFinite(property.longitude),
      ),
    [properties],
  );

  const mapInitialRegion = useMemo<Region>(() => {
    const firstProperty = mapProperties[0];
    if (!firstProperty) return defaultMapRegion;

    return {
      latitude: firstProperty.latitude,
      longitude: firstProperty.longitude,
      latitudeDelta: 0.08,
      longitudeDelta: 0.08,
    };
  }, [mapProperties]);

  useEffect(() => {
    if (!mapVisible || mapProperties.length < 2) return;

    const timeoutId = setTimeout(() => {
      mapRef.current?.fitToCoordinates(
        mapProperties.map(({ latitude, longitude }) => ({
          latitude,
          longitude,
        })),
        {
          edgePadding: { top: 56, right: 40, bottom: 176, left: 40 },
          animated: true,
        },
      );
    }, 100);

    return () => clearTimeout(timeoutId);
  }, [mapProperties, mapVisible]);

  // -----------------------------------------------
  // Load properties
  // -----------------------------------------------

  const loadProperties = useCallback(
    async (activeFilters: PropertyFilters = {}, isRefresh = false) => {
      const currentRequestId = ++requestId.current;

      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setLoadError(null);

      try {
        const result = await getFilteredProperties(activeFilters);

        if (isMounted.current && requestId.current === currentRequestId) {
          setProperties(result);
        }
      } catch (error) {
        if (requestId.current === currentRequestId) {
          console.error('Failed to load properties:', error);

          if (isMounted.current) {
            setLoadError('Unable to load properties. Please try again.');
          }
        }
      } finally {
        if (isMounted.current && requestId.current === currentRequestId) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [],
  );

  useFocusEffect(
    useCallback(() => {
      isMounted.current = true;

      void loadProperties({
        ...filtersRef.current,
        city: searchTextRef.current.trim() || undefined,
      });

      void loadFavorites();

      return () => {
        isMounted.current = false;
        requestId.current += 1;
      };
    }, [loadProperties, loadFavorites]),
  );

  // -----------------------------------------------
  // Search debounce
  // -----------------------------------------------

  useEffect(() => {
    if (skipNextSearchDebounce.current) {
      skipNextSearchDebounce.current = false;
      return;
    }

    if (skipInitialSearchDebounce.current) {
      skipInitialSearchDebounce.current = false;
      return;
    }

    const timeoutId = setTimeout(() => {
      const city = searchText.trim() || undefined;
      setFilters((currentFilters) => ({ ...currentFilters, city }));
    }, 400);

    return () => clearTimeout(timeoutId);
  }, [searchText]);

  useEffect(() => {
    if (skipInitialFilterLoad.current) {
      skipInitialFilterLoad.current = false;
      return;
    }

    if (filters.city !== (searchTextRef.current.trim() || undefined)) {
      return;
    }

    void loadProperties(filters);
  }, [filters, loadProperties]);

  const handleSearchChange = useCallback((text: string) => {
    searchTextRef.current = text;
    setSearchText(text);
    requestId.current += 1;
  }, []);

  // -----------------------------------------------
  // Filters
  // -----------------------------------------------

  const handleApplyFilters = useCallback(
    (selectedFilters: PropertyFilters) => {
      const city = selectedFilters.city?.trim() || undefined;
      const nextSearchText = city ?? '';

      if (searchTextRef.current !== nextSearchText) {
        skipNextSearchDebounce.current = true;
        searchTextRef.current = nextSearchText;
        setSearchText(nextSearchText);
      }

      requestId.current += 1;
      setFilters({ ...selectedFilters, city });
      setFilterSheetVisible(false);
    },
    [],
  );

  const handleResetFilters = useCallback(() => {
    if (searchTextRef.current !== '') {
      skipNextSearchDebounce.current = true;
      searchTextRef.current = '';
      setSearchText('');
    }

    requestId.current += 1;
    setFilters({});
  }, []);

  const handleListingTypePress = useCallback(
    (listingType: ListingType) => {
      requestId.current += 1;
      setFilters((currentFilters) => ({
        ...currentFilters,
        city: searchTextRef.current.trim() || undefined,
        listingType:
          currentFilters.listingType === listingType
            ? undefined
            : listingType,
      }));
    },
    [],
  );

  const activeFilterCount = [
    filters.city,
    filters.minPrice,
    filters.maxPrice,
    filters.propertyType,
    filters.listingType,
  ].filter((value) => value !== undefined && value !== '').length;
  const advancedFilterCount = [
    filters.minPrice,
    filters.maxPrice,
    filters.propertyType,
  ].filter((value) => value !== undefined).length;

  // -----------------------------------------------
  // Favorites
  // -----------------------------------------------

  const handleFavoritePress = useCallback(
    async (propertyId: string) => {
      try {
        const user = await getCurrentUser();

        if (!user) {
          router.push({
            pathname: '/login',
            params: { from: pathname },
          });
          return;
        }

        if (favoriteIds.has(propertyId)) {
          await removeFavorite(propertyId);
        } else {
          await addFavorite(propertyId);
        }
      } catch (error) {
        console.error('Unable to toggle favorite:', error);
      }
    },
    [addFavorite, favoriteIds, pathname, removeFavorite, router],
  );

  // -----------------------------------------------
  // Property card
  // -----------------------------------------------

  const openProperty = useCallback(
    (propertyId: string) => {
      router.push({
        pathname: '/property/[id]' as never,
        params: { id: propertyId },
      });
    },
    [router],
  );

  const renderDiscoveryCard = useCallback(
    (property: PropertySearchResult, horizontal = false) => (
      <DiscoveryPropertyCard
        key={property.id}
        property={property}
        favorite={favoriteIds.has(property.id)}
        horizontal={horizontal}
        onFavoritePress={() => {
          void handleFavoritePress(property.id);
        }}
        onPress={() => openProperty(property.id)}
      />
    ),
    [favoriteIds, handleFavoritePress, openProperty],
  );

  const renderProperty = useCallback(
    ({ item }: ListRenderItemInfo<PropertySearchResult>) =>
      renderDiscoveryCard(item),
    [renderDiscoveryCard],
  );

  const savedReferenceProperty = useMemo(
    () => properties.find((property) => favoriteIds.has(property.id)) ?? null,
    [favoriteIds, properties],
  );
  const recommendedProperties = useMemo(
    () =>
      savedReferenceProperty
        ? properties
            .filter(
              (property) =>
                property.id !== savedReferenceProperty.id &&
                !favoriteIds.has(property.id) &&
                (property.city === savedReferenceProperty.city ||
                  property.property_type ===
                    savedReferenceProperty.property_type),
            )
            .slice(0, 4)
        : [],
    [favoriteIds, properties, savedReferenceProperty],
  );
  const recommendedPropertyIds = useMemo(
    () => new Set(recommendedProperties.map((property) => property.id)),
    [recommendedProperties],
  );
  const feedProperties = useMemo(
    () => properties.filter((property) => !recommendedPropertyIds.has(property.id)),
    [properties, recommendedPropertyIds],
  );

  // -----------------------------------------------
  // Empty / loading / error states
  // -----------------------------------------------

  const listEmptyContent = loading ? (
    <View style={styles.listStateContainer}>
      <View style={styles.skeletonCard}>
        <View style={styles.skeletonImage} />
        <View style={styles.skeletonContent}>
          <View style={[styles.skeletonLine, styles.skeletonPrice]} />
          <View style={[styles.skeletonLine, styles.skeletonTitle]} />
          <View style={[styles.skeletonLine, styles.skeletonFacts]} />
          <View style={[styles.skeletonLine, styles.skeletonLocation]} />
        </View>
      </View>
      <View style={styles.skeletonCard}>
        <View style={styles.skeletonImage} />
        <View style={styles.skeletonContent}>
          <View style={[styles.skeletonLine, styles.skeletonPrice]} />
          <View style={[styles.skeletonLine, styles.skeletonTitle]} />
          <View style={[styles.skeletonLine, styles.skeletonFacts]} />
          <View style={[styles.skeletonLine, styles.skeletonLocation]} />
        </View>
      </View>
      <Text style={styles.listStateTitle}>Finding homes for you</Text>
      <Text style={styles.listStateText}>
        Your search results are on their way.
      </Text>
    </View>
  ) : loadError ? (
    <View style={styles.listStateContainer}>
      <View style={styles.stateIcon}>
        <Ionicons name="cloud-offline-outline" size={30} color={colors.error} />
      </View>
      <Text style={styles.listStateTitle}>We couldn’t load these homes</Text>
      <Text style={styles.listStateText}>
        {loadError} Your search is still here, so you can retry without starting
        over.
      </Text>

      <Pressable
        accessibilityRole="button"
        onPress={() => {
          void loadProperties({
            ...filters,
            city: searchText.trim() || undefined,
          });
        }}
        style={styles.retryButton}
      >
        <Ionicons name="refresh-outline" size={18} color={colors.onPrimary} />
        <Text style={styles.retryButtonText}>Try again</Text>
      </Pressable>
    </View>
  ) : (
    <View style={styles.listStateContainer}>
      <View style={styles.stateIcon}>
        <Ionicons
          name="home-outline"
          size={30}
          color={colors.secondary}
        />
      </View>
      <Text style={styles.listStateTitle}>
        {activeFilterCount > 0 || searchText.trim()
          ? 'No homes match this search'
          : 'No homes available just yet'}
      </Text>
      <Text style={styles.listStateText}>
        {activeFilterCount > 0 || searchText.trim()
          ? 'Try another city, widen your price range, or clear a filter.'
          : 'Pull down to refresh and check for new listings.'}
      </Text>

      {activeFilterCount > 0 || searchText.trim() ? (
        <Pressable
          accessibilityRole="button"
          onPress={handleResetFilters}
          style={styles.retryButton}
        >
          <Text style={styles.retryButtonText}>Clear search</Text>
        </Pressable>
      ) : null}
    </View>
  );

  const listHeaderContent = (
    <View>
      {properties.length > 0 && (loading || loadError) ? (
        <View style={styles.listFeedback}>
          {loadError && properties.length > 0 ? (
            <View style={styles.listErrorBanner} accessibilityRole="alert">
              <Text style={styles.mapNoticeText}>
                Showing the latest results. Refresh failed.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void loadProperties({
                    ...filters,
                    city: searchText.trim() || undefined,
                  });
                }}
              >
                <Text style={styles.mapNoticeAction}>Retry</Text>
              </Pressable>
            </View>
          ) : loading ? (
            <>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.listStateText}>Updating homes...</Text>
            </>
          ) : (
            <>
              <Text style={styles.errorText}>{loadError}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void loadProperties({
                    ...filters,
                    city: searchText.trim() || undefined,
                  });
                }}
                style={styles.smallRetryButton}
              >
                <Text style={styles.smallRetryText}>Retry</Text>
              </Pressable>
            </>
          )}
        </View>
      ) : null}
      {savedReferenceProperty && recommendedProperties.length > 0 ? (
        <View style={styles.recommendationSection}>
          <Text style={styles.recommendationEyebrow}>BASED ON YOUR SAVES</Text>
          <Text style={styles.recommendationTitle}>
            Similar to your saved {propertyTypeLabels[savedReferenceProperty.property_type].toLowerCase()}
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.recommendationRail}
          >
            {recommendedProperties.map((property) =>
              renderDiscoveryCard(property, true),
            )}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );

  // -----------------------------------------------
  // Screen
  // -----------------------------------------------

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />

      <View style={styles.discoveryHeader}>
        <View style={styles.brandRow}>
          <AppLogo size={34} />
          <Text style={styles.brandName}>DWELLIO</Text>
        </View>
        <Pressable
          onPress={() => router.push('/notifications' as never)}
          style={styles.bellButton}
          accessibilityRole="button"
          accessibilityLabel={
            unreadCount > 0
              ? `Notifications, ${unreadCount} unread`
              : 'Notifications'
          }
        >
          <Ionicons
            name="notifications-outline"
            size={23}
            color={colors.onBackground}
          />

          {unreadCount > 0 && (
            <View style={styles.bellBadge}>
              <Text style={styles.bellBadgeText}>
                {unreadCount > 9 ? '9+' : unreadCount}
              </Text>
            </View>
          )}
        </Pressable>
      </View>

      <Text style={styles.headerTitle}>Find your next move</Text>
      <Text style={styles.headerSubtitle}>
        Find a home to buy or rent, at your pace.
      </Text>

      <View
        style={styles.intentSelector}
        accessibilityRole="radiogroup"
        accessibilityLabel="Listing intent"
      >
        <IntentOption
          label="All"
          selected={!filters.listingType}
          onPress={() => {
            if (filters.listingType) {
              requestId.current += 1;
              setFilters((current) => ({
                ...current,
                city: searchTextRef.current.trim() || undefined,
                listingType: undefined,
              }));
            }
          }}
        />
        <IntentOption
          label="Buy"
          selected={filters.listingType === 'sale'}
          onPress={() => handleListingTypePress('sale')}
        />
        <IntentOption
          label="Rent"
          selected={filters.listingType === 'rent'}
          onPress={() => handleListingTypePress('rent')}
        />
      </View>

      <View style={styles.searchContainer}>
        <Ionicons name="search-outline" size={21} color={colors.secondary} />
        <TextInput
          accessibilityLabel="Search properties by city"
          accessibilityHint="Search available properties by city"
          placeholder="Enter a city"
          placeholderTextColor={colors.secondary}
          returnKeyType="search"
          underlineColorAndroid="transparent"
          value={searchText}
          onChangeText={handleSearchChange}
          onSubmitEditing={Keyboard.dismiss}
          style={styles.searchInput}
        />

        {searchText.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            onPress={() => handleSearchChange('')}
            hitSlop={8}
          >
            <Ionicons
              name="close-circle"
              size={19}
              color={colors.secondary}
            />
          </Pressable>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            advancedFilterCount > 0
              ? `Open filters, ${advancedFilterCount} active`
              : 'Open property filters'
          }
          onPress={() => setFilterSheetVisible(true)}
          style={[
            styles.filterButton,
            advancedFilterCount > 0 && styles.activeFilterButton,
          ]}
        >
          <Ionicons
            name="options-outline"
            size={21}
            color={advancedFilterCount > 0 ? colors.onPrimary : colors.primary}
          />
          {advancedFilterCount > 0 ? (
            <View style={styles.filterCountBadge}>
              <Text style={styles.filterCountText}>{advancedFilterCount}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.quickFiltersScroll}
        contentContainerStyle={styles.quickFilters}
        accessibilityLabel="Quick property filters"
      >
        <QuickFilterChip
          icon="cash-outline"
          label={
            filters.minPrice !== undefined || filters.maxPrice !== undefined
              ? `${filters.minPrice !== undefined ? formatPrice(filters.minPrice) : 'Any'} – ${filters.maxPrice !== undefined ? formatPrice(filters.maxPrice) : 'Any'}`
              : 'Price'
          }
          selected={
            filters.minPrice !== undefined || filters.maxPrice !== undefined
          }
          onPress={() => setFilterSheetVisible(true)}
        />
        <QuickFilterChip
          icon="home-outline"
          label={
            filters.propertyType
              ? propertyTypeLabels[filters.propertyType]
              : 'Property type'
          }
          selected={Boolean(filters.propertyType)}
          onPress={() => setFilterSheetVisible(true)}
        />
        <QuickFilterChip
          icon="options-outline"
          label="More filters"
          selected={advancedFilterCount > 0}
          onPress={() => setFilterSheetVisible(true)}
        />
      </ScrollView>

      <View style={styles.resultsHeader}>
        <View style={styles.resultsTitleContainer}>
          <Text style={styles.sectionEyebrow}>
              {activeFilterCount > 0 ? 'YOUR SEARCH' : 'EXPLORE'}
          </Text>
          <Text style={styles.sectionTitle}>
            {searchText
              ? `Homes in ${searchText.trim()}`
              : filters.listingType === 'sale'
                ? 'Homes to buy'
                : filters.listingType === 'rent'
                  ? 'Homes to rent'
                  : 'Latest listings'}
          </Text>
          <Text style={styles.sectionSubtitle}>
            {loading
              ? 'Finding available homes...'
              : `${properties.length} ${properties.length === 1 ? 'home' : 'homes'} to explore`}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={mapVisible ? 'Switch to list view' : 'Show map'}
          accessibilityState={{ selected: mapVisible }}
          onPress={() => {
            setSelectedMapProperty(null);
            setMapVisible((visible) => !visible);
          }}
          style={styles.mapToggle}
        >
          <Ionicons
            name={mapVisible ? 'list-outline' : 'map-outline'}
            size={18}
            color={colors.primary}
          />
          <Text style={styles.mapToggleText}>
            {mapVisible ? 'List' : 'Map'}
          </Text>
        </Pressable>
      </View>

      {mapVisible ? (
        <View style={styles.mapArea}>
          {Platform.OS === 'web' ? (
            <View style={styles.mapUnavailable}>
              <Ionicons name="map-outline" size={36} color={colors.primary} />
              <Text style={styles.listStateTitle}>Map view is available in the app</Text>
              <Text style={styles.listStateText}>
                Switch to the list to keep exploring these properties.
              </Text>
            </View>
          ) : (
            <>
              <MapView
                ref={mapRef}
                style={StyleSheet.absoluteFill}
                initialRegion={mapInitialRegion}
                toolbarEnabled={false}
                showsCompass={false}
              >
                {mapProperties.map((property) => (
                  <Marker
                    key={property.id}
                    coordinate={{
                      latitude: property.latitude,
                      longitude: property.longitude,
                    }}
                    title={property.title}
                    description={`${formatPrice(property.price)} · ${property.city}`}
                    onPress={() => setSelectedMapProperty(property)}
                  >
                    <View
                      style={[
                        styles.priceMarker,
                        selectedMapProperty?.id === property.id &&
                          styles.priceMarkerSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.priceMarkerText,
                          selectedMapProperty?.id === property.id &&
                            styles.priceMarkerTextSelected,
                        ]}
                      >
                        {formatPrice(property.price)}
                      </Text>
                    </View>
                  </Marker>
                ))}
              </MapView>

              {loading ? (
                <View style={styles.mapNotice}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={styles.mapNoticeText}>Updating homes…</Text>
                </View>
              ) : mapProperties.length === 0 ? (
                <View style={styles.mapNotice}>
                  <Text style={styles.mapNoticeText}>
                    No location pins for these homes yet.
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setMapVisible(false)}
                  >
                    <Text style={styles.mapNoticeAction}>View list</Text>
                  </Pressable>
                </View>
              ) : null}

              {selectedMapProperty ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`View ${selectedMapProperty.title}, ${formatPrice(selectedMapProperty.price)}`}
                  onPress={() =>
                    router.push({
                      pathname: '/property/[id]' as never,
                      params: { id: selectedMapProperty.id },
                    })
                  }
                  style={styles.mapPreview}
                >
                  {selectedMapProperty.property_images[0]?.image_url ? (
                    <Image
                      source={{
                        uri: selectedMapProperty.property_images[0].image_url,
                      }}
                      contentFit="cover"
                      style={styles.mapPreviewImage}
                    />
                  ) : (
                    <View style={styles.mapPreviewPlaceholder}>
                      <Ionicons
                        name="home-outline"
                        size={24}
                        color={colors.secondary}
                      />
                    </View>
                  )}
                  <View style={styles.mapPreviewDetails}>
                    <Text style={styles.mapPreviewPrice}>
                      {formatPrice(selectedMapProperty.price)}
                      {selectedMapProperty.listing_type === 'rent'
                        ? ' / month'
                        : ''}
                    </Text>
                    <Text numberOfLines={1} style={styles.mapPreviewTitle}>
                      {selectedMapProperty.title}
                    </Text>
                    <Text numberOfLines={1} style={styles.mapPreviewCity}>
                      {selectedMapProperty.city}
                    </Text>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={20}
                    color={colors.secondary}
                  />
                </Pressable>
              ) : null}
            </>
          )}
        </View>
      ) : (
        <FlatList
          data={properties}
          keyExtractor={(item) => item.id}
          renderItem={renderProperty}
          extraData={favoriteIds}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.listContent,
            properties.length === 0 && styles.emptyListContent,
          ]}
          ListHeaderComponent={listHeaderContent}
          ListEmptyComponent={
            properties.length === 0 ? listEmptyContent : undefined
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                void loadProperties(
                  { ...filters, city: searchText.trim() || undefined },
                  true,
                );
              }}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          initialNumToRender={4}
          windowSize={5}
        />
      )}

      <PropertyFilterSheet
        visible={filterSheetVisible}
        filters={{
          ...filters,
          city: searchText.trim() || undefined,
        }}
        onClose={() => setFilterSheetVisible(false)}
        onApply={handleApplyFilters}
        onReset={handleResetFilters}
      />
    </SafeAreaView>
  );
}

// -----------------------------------------------
// Styles
// -----------------------------------------------

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  discoveryHeader: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },

  brandName: {
    ...theme.fonts.labelLarge,
    color: colors.primary,
    letterSpacing: 1.5,
  },

  headerTitle: {
    ...theme.fonts.titleLarge,
    color: colors.onBackground,
    fontSize: 25,
    lineHeight: 31,
    paddingHorizontal: spacing.lg,
  },

  headerSubtitle: {
    ...typography.body,
    color: colors.secondary,
    paddingHorizontal: spacing.lg,
    marginTop: 2,
    marginBottom: spacing.xs,
  },

  bellButton: {
    position: 'relative',
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.outline,
    marginLeft: spacing.md,
  },

  bellBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.error,
    borderRadius: radius.full,
    borderWidth: 2,
    borderColor: colors.surface,
  },

  bellBadgeText: {
    ...theme.fonts.labelSmall,
    color: colors.onPrimary,
    fontSize: 9,
    lineHeight: 12,
  },

  // Search
  searchContainer: {
    minHeight: 54,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.outline,
    borderRadius: radius.md,
    shadowColor: '#182320',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },

  searchInput: {
    flex: 1,
    minHeight: 50,
    ...typography.body,
    fontSize: 16,
    color: colors.onBackground,
  },

  filterButton: {
    position: 'relative',
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },

  activeFilterButton: {
    backgroundColor: colors.primary,
  },

  filterCountBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.error,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: colors.surface,
  },

  filterCountText: {
    ...theme.fonts.labelSmall,
    color: colors.onPrimary,
    fontSize: 9,
    lineHeight: 12,
  },

  sectionEyebrow: {
    ...theme.fonts.labelSmall,
    color: colors.primary,
    letterSpacing: 1.1,
    marginBottom: spacing.xs,
  },

  sectionTitle: {
    ...theme.fonts.titleMedium,
    color: colors.onBackground,
    marginBottom: 2,
  },

  sectionSubtitle: {
    ...typography.body,
    color: colors.secondary,
  },

  recommendationSection: {
    marginBottom: spacing.lg,
    paddingTop: spacing.xs,
  },

  recommendationEyebrow: {
    ...theme.fonts.labelSmall,
    color: colors.primary,
    letterSpacing: 1.1,
  },

  recommendationTitle: {
    ...theme.fonts.titleMedium,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
    color: colors.onBackground,
  },

  recommendationRail: {
    paddingRight: spacing.lg,
  },

  intentSelector: {
    minHeight: 44,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.xs,
    backgroundColor: colors.surfaceVariant,
    borderRadius: radius.md,
  },

  intentOption: {
    flex: 1,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
  },

  intentOptionSelected: {
    backgroundColor: colors.surface,
    shadowColor: '#17211F',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },

  intentOptionText: {
    ...theme.fonts.labelLarge,
    color: colors.secondary,
  },

  intentOptionTextSelected: {
    color: colors.primary,
  },

  quickFiltersScroll: {
    height: 44,
    flexGrow: 0,
    flexShrink: 0,
    marginBottom: spacing.xs,
  },

  quickFilters: {
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm,
  },

  quickFilterChip: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.outline,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },

  quickFilterChipSelected: {
    borderColor: colors.primary,
    backgroundColor: '#E8F3F0',
  },

  quickFilterText: {
    ...theme.fonts.labelMedium,
    color: colors.onBackground,
  },

  quickFilterTextSelected: {
    color: colors.primary,
  },

  resultsHeader: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xs,
  },

  resultsTitleContainer: {
    flex: 1,
  },

  mapToggle: {
    minWidth: 76,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.outline,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },

  mapToggleText: {
    ...theme.fonts.labelMedium,
    color: colors.primary,
  },

  mapArea: {
    flex: 1,
    minHeight: 240,
    overflow: 'hidden',
    backgroundColor: colors.surfaceVariant,
  },

  mapUnavailable: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },

  mapNotice: {
    position: 'absolute',
    top: spacing.md,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },

  mapNoticeText: {
    ...typography.body,
    color: colors.onBackground,
  },

  mapNoticeAction: {
    ...theme.fonts.labelLarge,
    color: colors.primary,
  },

  priceMarker: {
    minHeight: 34,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.outline,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },

  priceMarkerSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },

  priceMarkerText: {
    ...theme.fonts.labelMedium,
    color: colors.onBackground,
  },

  priceMarkerTextSelected: {
    color: colors.onPrimary,
  },

  mapPreview: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.md,
    minHeight: 96,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 4,
  },

  mapPreviewImage: {
    width: 76,
    height: 76,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceVariant,
  },

  mapPreviewPlaceholder: {
    width: 76,
    height: 76,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.surfaceVariant,
  },

  mapPreviewDetails: {
    flex: 1,
    gap: spacing.xs,
  },

  mapPreviewPrice: {
    ...theme.fonts.titleMedium,
    color: colors.primary,
  },

  mapPreviewTitle: {
    ...theme.fonts.bodyMedium,
    color: colors.onBackground,
  },

  mapPreviewCity: {
    ...typography.caption,
    color: colors.secondary,
  },

  // Properties
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
  },

  emptyListContent: {
    flexGrow: 1,
  },

  // Loading / error / empty states
  listStateContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
    gap: spacing.md,
  },

  skeletonCard: {
    width: '100%',
    minHeight: 148,
    padding: spacing.sm,
    flexDirection: 'row',
    gap: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surface,
  },

  skeletonImage: {
    width: 112,
    height: 132,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceVariant,
  },

  skeletonContent: {
    flex: 1,
    justifyContent: 'center',
    gap: spacing.sm,
  },

  skeletonLine: {
    height: 10,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceVariant,
  },

  skeletonPrice: {
    width: '60%',
    height: 18,
  },

  skeletonTitle: {
    width: '92%',
  },

  skeletonFacts: {
    width: '76%',
  },

  skeletonLocation: {
    width: '50%',
  },

  stateIcon: {
    width: 68,
    height: 68,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceVariant,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },

  listStateTitle: {
    ...theme.fonts.titleMedium,
    color: colors.onBackground,
    textAlign: 'center',
  },

  listStateText: {
    ...typography.body,
    color: colors.secondary,
    textAlign: 'center',
    lineHeight: 22,
  },

  listFeedback: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },

  listErrorBanner: {
    minHeight: 44,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: '#FFF3EF',
  },

  errorText: {
    ...typography.body,
    color: colors.error,
    textAlign: 'center',
    flex: 1,
  },

  retryButton: {
    minHeight: 46,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    marginTop: spacing.sm,
  },

  retryButtonText: {
    ...theme.fonts.labelLarge,
    color: colors.onPrimary,
  },

  smallRetryButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
  },

  smallRetryText: {
    ...theme.fonts.labelMedium,
    color: colors.onPrimary,
  },
});

type IntentOptionProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
};

function IntentOption({ label, selected, onPress }: IntentOptionProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[
        styles.intentOption,
        selected && styles.intentOptionSelected,
      ]}
    >
      <Text
        style={[
          styles.intentOptionText,
          selected && styles.intentOptionTextSelected,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

type QuickFilterChipProps = {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  selected: boolean;
  onPress: () => void;
};

function QuickFilterChip({
  icon,
  label,
  selected,
  onPress,
}: QuickFilterChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${label} filter`}
      onPress={onPress}
      style={[
        styles.quickFilterChip,
        selected && styles.quickFilterChipSelected,
      ]}
    >
      <Ionicons
        name={icon}
        size={16}
        color={selected ? colors.primary : colors.secondary}
      />
      <Text
        numberOfLines={1}
        style={[
          styles.quickFilterText,
          selected && styles.quickFilterTextSelected,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

type DiscoveryPropertyCardProps = {
  property: PropertySearchResult;
  favorite: boolean;
  horizontal?: boolean;
  onFavoritePress: () => void;
  onPress: () => void;
};

function DiscoveryPropertyCard({
  property,
  favorite,
  horizontal = false,
  onFavoritePress,
  onPress,
}: DiscoveryPropertyCardProps) {
  const imageUrl = property.property_images[0]?.image_url;
  const [imageFailed, setImageFailed] = useState(false);
  const details = [
    property.rooms !== null ? `${property.rooms} rooms` : null,
    property.bathrooms !== null ? `${property.bathrooms} baths` : null,
    property.surface_m2 !== null ? `${property.surface_m2} m²` : null,
  ].filter((detail): detail is string => detail !== null);

  useEffect(() => {
    setImageFailed(false);
  }, [imageUrl]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`View ${property.title}, ${formatPrice(property.price)}, ${property.listing_type === 'sale' ? 'for sale' : 'for rent'}, ${property.city}`}
      onPress={onPress}
      style={[
        discoveryCardStyles.card,
        horizontal && discoveryCardStyles.horizontalCard,
      ]}
    >
      <View style={discoveryCardStyles.imageContainer}>
        {imageUrl && !imageFailed ? (
          <Image
            source={{ uri: imageUrl }}
            style={discoveryCardStyles.image}
            contentFit="cover"
            transition={180}
            onError={() => setImageFailed(true)}
            accessible={false}
          />
        ) : (
          <View style={discoveryCardStyles.imagePlaceholder}>
            <Ionicons
              name="home-outline"
              size={42}
              color={colors.placeholder}
            />
            <Text style={discoveryCardStyles.placeholderText}>
              Photo unavailable
            </Text>
          </View>
        )}

        <View style={discoveryCardStyles.listingTypeBadge}>
          <Text style={discoveryCardStyles.listingTypeBadgeText}>
            {property.listing_type === 'sale' ? 'FOR SALE' : 'FOR RENT'}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            favorite ? 'Remove from saved homes' : 'Save this home'
          }
          accessibilityState={{ selected: favorite }}
          onPress={(event) => {
            event.stopPropagation();
            onFavoritePress();
          }}
          hitSlop={4}
          style={discoveryCardStyles.favoriteButton}
        >
          <Ionicons
            name={favorite ? 'heart' : 'heart-outline'}
            size={22}
            color={favorite ? colors.favorite : colors.onBackground}
          />
        </Pressable>
      </View>

      <View style={discoveryCardStyles.content}>
        <View style={discoveryCardStyles.priceRow}>
          <Text numberOfLines={1} style={discoveryCardStyles.price}>
            {formatPrice(property.price)}
          </Text>
          {property.listing_type === 'rent' ? (
            <Text style={discoveryCardStyles.period}>/ month</Text>
          ) : null}
        </View>

        <Text numberOfLines={2} style={discoveryCardStyles.title}>
          {property.title}
        </Text>

        <View style={discoveryCardStyles.locationRow}>
          <Ionicons
            name="location-outline"
            size={16}
            color={colors.secondary}
          />
          <Text numberOfLines={1} style={discoveryCardStyles.location}>
            {property.city}
          </Text>
        </View>

        <View style={discoveryCardStyles.detailsRow}>
          {details.map((detail, index) => (
            <Text key={`${property.id}-${detail}`} style={discoveryCardStyles.detail}>
              {index > 0 ? ' · ' : ''}
              {detail}
            </Text>
          ))}
          <Text style={discoveryCardStyles.propertyType}>
            {propertyTypeLabels[property.property_type]}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const discoveryCardStyles = StyleSheet.create({
  card: {
    width: '100%',
    minHeight: 148,
    marginBottom: spacing.md,
    padding: spacing.sm,
    flexDirection: 'row',
    gap: spacing.md,
    overflow: 'hidden',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surface,
  },
  horizontalCard: {
    width: 294,
    marginBottom: 0,
  },
  imageContainer: {
    width: 112,
    height: 132,
    flexShrink: 0,
    position: 'relative',
    overflow: 'hidden',
    borderRadius: radius.md,
    backgroundColor: colors.surfaceVariant,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  imagePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceVariant,
  },
  placeholderText: {
    ...typography.caption,
    color: colors.secondary,
  },
  listingTypeBadge: {
    position: 'absolute',
    left: spacing.xs,
    bottom: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  listingTypeBadgeText: {
    ...theme.fonts.labelSmall,
    color: colors.primary,
    letterSpacing: 0.4,
  },
  favoriteButton: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  content: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
    gap: spacing.xs,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
  },
  price: {
    ...theme.fonts.titleMedium,
    color: colors.primary,
    fontSize: 18,
    lineHeight: 24,
  },
  period: {
    ...typography.caption,
    color: colors.secondary,
  },
  title: {
    ...theme.fonts.titleMedium,
    color: colors.onBackground,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  location: {
    ...typography.body,
    flex: 1,
    color: colors.secondary,
  },
  detailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  detail: {
    ...typography.caption,
    color: colors.secondary,
  },
  propertyType: {
    ...theme.fonts.labelSmall,
    color: colors.primary,
    marginLeft: 'auto',
  },
});