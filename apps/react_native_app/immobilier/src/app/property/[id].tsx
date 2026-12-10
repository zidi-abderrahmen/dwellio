import React, { useCallback, useEffect, useState } from 'react';
import {
 Alert,
 ActivityIndicator,
 Dimensions,
 Modal,
 Pressable,
 ScrollView,
 Share,
 StyleSheet,
 Text,
 View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ExpoLinking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { getPropertyById } from '../../services/propertyService';
import { chatService } from '../../services/chatService';
import { useFavorite } from '../../context/FavoriteContext';
import { useAuthSession } from '../../context/AuthContext';
import type { PropertyWithRelations } from '../../types/property';
import { theme, spacing, radius, typography } from '../../theme';
import {
  isOwnPropertyListing,
  resolveContactOwner,
} from '../../utils/propertyOwnership';
import MapView from 'react-native-maps';

const colors = theme.colors;
const screenWidth = Dimensions.get('window').width;

function formatPrice(price: number): string {
 const formattedPrice = new Intl.NumberFormat('fr-TN', {
 minimumFractionDigits: 0,
 maximumFractionDigits: 2,
 useGrouping: true,
 })
 .format(price)
 .replace(/[\u00A0\u202F]/g, ' ');

 return `${formattedPrice} TND`;
}

function formatNullable(value: number | null, suffix = ''): string {
 return value === null ? '—' : `${value}${suffix}`;
}

function getPropertyTypeLabel(type: PropertyWithRelations['property_type']): string {
 const labels: Record<PropertyWithRelations['property_type'], string> = {
 apartment: 'Apartment',
 house: 'House',
 villa: 'Villa',
 land: 'Land',
 office: 'Office',
 shop: 'Shop',
 };

 return labels[type];
}

export default function PropertyDetailsScreen() {
 const { id } = useLocalSearchParams<{ id: string }>();
 const router = useRouter();
 const handleGoBack = useCallback(() => {
 if (router.canGoBack()) {
 router.back();
 return;
 }

 router.replace('/');
 }, [router]);

 const [property, setProperty] = useState<PropertyWithRelations | null>(null);
 const [loading, setLoading] = useState(true);
 const [loadError, setLoadError] = useState<string | null>(null);
 const [activeImageIndex, setActiveImageIndex] = useState(0);
 const [photoViewerVisible, setPhotoViewerVisible] = useState(false);
 const [viewerImageIndex, setViewerImageIndex] = useState(0);
 const [descriptionExpanded, setDescriptionExpanded] = useState(false);
const { favoriteIds, add: addFavorite, remove: removeFavorite } =
  useFavorite();
const { session } = useAuthSession();
const userId = session?.user?.id ?? null;

const [contacting, setContacting] = useState(false);
const [contactError, setContactError] = useState<string | null>(null);

 const handleToggleFavorite = useCallback(async () => {
 if (!id || Array.isArray(id)) return;

 try {
 if (favoriteIds.has(id)) {
 await removeFavorite(id);
 } else {
 await addFavorite(id);
 }
 } catch (error) {
 console.error('Unable to toggle favorite:', error);
 }
   }, [addFavorite, favoriteIds, id, removeFavorite]);

 const handleShareProperty = useCallback(async () => {
   if (!id || Array.isArray(id) || !property) return;

   try {
     const propertyUrl = ExpoLinking.createURL(`property/${id}`);
     await Share.share({
       title: property.title,
       message: `${property.title}\n${property.city}\n${formatPrice(property.price)}\n${propertyUrl}`,
     });
   } catch (error) {
     console.error('Unable to share the property:', error);
     Alert.alert(
       'Unable to share this home',
       'Please try again in a moment.',
     );
   }
 }, [id, property]);

  const handleContactOwner = useCallback(async () => {
    if (!id || Array.isArray(id)) return;

    const resolution = resolveContactOwner(property?.owner_id, userId);

    if (resolution.status === 'signed-out') return;

    if (resolution.status === 'missing-owner') {
      setContactError('This property has no owner information.');
      return;
    }

    if (resolution.status === 'own-listing') {
      setContactError('You cannot contact the owner of your own listing.');
      return;
    }

    setContactError(null);
    setContacting(true);

    try {
      const chatId = await chatService.getOrCreateChat(id, resolution.ownerId);

      router.push({
        pathname: '/chat/[id]' as never,
        params: { id: chatId },
      });
    } catch (error) {
      console.error('Unable to contact the owner:', error);
      setContactError(
        error instanceof Error
          ? error.message
          : 'Unable to contact the owner. Please try again.',
      );
    } finally {
      setContacting(false);
    }
  }, [id, userId, property, router]);

  const loadProperty = useCallback(async () => {
 if (!id || Array.isArray(id)) {
 setLoadError('The property ID is invalid.');
 setLoading(false);
 return;
 }

 setLoading(true);
 setLoadError(null);

 try {
 const result = await getPropertyById(id);
 setProperty(result);
 setActiveImageIndex(0);
 } catch (error) {
 console.error('Failed to load property details:', error);
 setLoadError(
 error instanceof Error && error.message === 'Property not found.'
 ? 'This property could not be found.'
 : 'Unable to load this property. Please check your connection and try again.',
 );
 } finally {
 setLoading(false);
 }
 }, [id]);

 useEffect(() => {
 void loadProperty();
 }, [loadProperty]);

 if (loading) {
   return (
     <SafeAreaView style={styles.stateScreen}>
       <StatusBar style="dark" />
       <View style={styles.loadingGallery} />
       <View style={styles.loadingLineWide} />
       <View style={styles.loadingLineNarrow} />
       <View style={styles.loadingFacts}>
         <View style={styles.loadingFact} />
         <View style={styles.loadingFact} />
         <View style={styles.loadingFact} />
       </View>
       <ActivityIndicator size="small" color={colors.primary} />
       <Text style={styles.stateText}>Loading property details…</Text>
     </SafeAreaView>
   );
 }

 if (loadError || !property) {
   return (
     <SafeAreaView style={styles.stateScreen}>
       <StatusBar style="dark" />
       <View style={styles.errorIcon}>
         <Ionicons name="home-outline" size={30} color={colors.error} />
       </View>
       <Text style={styles.errorTitle}>This home isn’t available right now</Text>
       <Text style={styles.errorText}>
         {loadError ?? 'This property could not be found.'}
       </Text>
       <Pressable
         accessibilityRole="button"
         style={styles.primaryButton}
         onPress={() => void loadProperty()}
       >
         <Ionicons name="refresh-outline" size={18} color={colors.onPrimary} />
         <Text style={styles.primaryButtonText}>Try again</Text>
       </Pressable>
       <Pressable
         accessibilityRole="button"
         style={styles.backTextButton}
         onPress={handleGoBack}
       >
         <Text style={styles.backText}>Go back</Text>
       </Pressable>
     </SafeAreaView>
   );
 }

 const owner = property.profiles;
 const images = [...property.property_images].sort(
   (first, second) => first.position - second.position,
 );
 const isFavorite = Boolean(id && !Array.isArray(id) && favoriteIds.has(id));
 const isOwnListing = isOwnPropertyListing(property.owner_id, userId);
 const statusLabel =
   property.status === 'active'
     ? 'Active listing'
     : property.status === 'sold'
       ? 'Sold'
       : property.status === 'rented'
         ? 'Rented'
         : 'Unavailable';

 return (
   <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
     <StatusBar style="dark" />

     <View style={styles.topBar}>
       <Pressable
         onPress={handleGoBack}
         style={styles.headerButton}
         accessibilityRole="button"
         accessibilityLabel="Go back"
       >
         <Ionicons name="arrow-back" size={22} color={colors.onBackground} />
       </Pressable>
       <Text style={styles.topBarTitle}>Home details</Text>
       <View style={styles.headerActions}>
         <Pressable
           onPress={() => void handleShareProperty()}
           style={styles.headerButton}
           accessibilityRole="button"
           accessibilityLabel="Share property"
         >
           <Ionicons
             name="share-social-outline"
             size={21}
             color={colors.onBackground}
           />
         </Pressable>
         <Pressable
           onPress={handleToggleFavorite}
           style={styles.headerButton}
           accessibilityRole="button"
           accessibilityLabel={isFavorite ? 'Remove from saved homes' : 'Save home'}
           accessibilityState={{ selected: isFavorite }}
         >
           <Ionicons
             name={isFavorite ? 'heart' : 'heart-outline'}
             size={22}
             color={isFavorite ? colors.favorite : colors.onBackground}
           />
         </Pressable>
       </View>
     </View>

     <ScrollView
       style={styles.pageScroll}
       showsVerticalScrollIndicator={false}
       contentContainerStyle={styles.scrollContent}
     >
       {images.length > 0 ? (
         <View style={styles.imageGalleryContainer}>
           <ScrollView
             horizontal
             pagingEnabled
             showsHorizontalScrollIndicator={false}
             style={styles.imageGallery}
             onMomentumScrollEnd={(event) => {
               const nextIndex = Math.round(
                 event.nativeEvent.contentOffset.x / screenWidth,
               );
               setActiveImageIndex(
                 Math.max(0, Math.min(nextIndex, images.length - 1)),
               );
             }}
           >
             {images.map((image, index) => (
               <Pressable
                 key={image.id}
                 accessibilityRole="button"
                 accessibilityLabel={`Open photo ${index + 1} of ${images.length}`}
                 onPress={() => {
                   setViewerImageIndex(index);
                   setPhotoViewerVisible(true);
                 }}
               >
                 <Image
                   source={{ uri: image.image_url }}
                   style={styles.propertyImage}
                   contentFit="cover"
                   alt={`${property.title}, photo ${index + 1}`}
                 />
               </Pressable>
             ))}
           </ScrollView>

           <View style={styles.galleryControls}>
             <View style={styles.galleryCount}>
               <Ionicons name="images-outline" size={14} color="#FFFFFF" />
               <Text style={styles.galleryCountText}>
                 {activeImageIndex + 1} / {images.length}
               </Text>
             </View>
             <View style={styles.galleryDots} accessibilityLabel="Photo position">
               {images.map((image, index) => (
                 <View
                   key={image.id}
                   style={[
                     styles.paginationDot,
                     index === activeImageIndex && styles.paginationDotActive,
                   ]}
                 />
               ))}
             </View>
           </View>
         </View>
       ) : (
         <View style={styles.imagePlaceholder}>
           <Ionicons name="home-outline" size={48} color={colors.onSurfaceVariant} />
           <Text style={styles.placeholderText}>Photos haven’t been added yet</Text>
         </View>
       )}

       <View style={styles.detailsContent}>
         <View style={styles.listingMeta}>
           <Text style={styles.listingType}>
             {property.listing_type === 'sale' ? 'FOR SALE' : 'FOR RENT'}
           </Text>
           <View
             style={[
               styles.statusBadge,
               property.status !== 'active' && styles.statusBadgeInactive,
             ]}
           >
             <View
               style={[
                 styles.statusDot,
                 property.status !== 'active' && styles.statusDotInactive,
               ]}
             />
             <Text style={styles.statusBadgeText}>{statusLabel}</Text>
           </View>
         </View>

         <View style={styles.priceRow}>
           <Text style={styles.price}>{formatPrice(property.price)}</Text>
           {property.listing_type === 'rent' ? (
             <Text style={styles.period}>/ month</Text>
           ) : null}
         </View>

         <Text style={styles.title}>{property.title}</Text>

         <View style={styles.locationRow}>
           <Ionicons name="location-outline" size={18} color={colors.secondary} />
           <Text style={styles.location}>
             {property.city}
           </Text>
         </View>

         <View style={styles.specifications}>
           <Specification
             icon="bed-outline"
             label="Rooms"
             value={formatNullable(property.rooms)}
           />
           <Specification
             icon="water-outline"
             label="Bathrooms"
             value={formatNullable(property.bathrooms)}
           />
           <Specification
             icon="resize-outline"
             label="Area"
             value={formatNullable(property.surface_m2, ' m²')}
           />
         </View>

         <View style={styles.trustNote}>
           <View style={styles.trustIcon}>
             <Ionicons
               name="information-circle-outline"
               size={20}
               color={colors.primary}
             />
           </View>
           <View style={styles.trustCopy}>
             <Text style={styles.trustTitle}>Check current details with the owner</Text>
             <Text style={styles.trustDescription}>
               Ask about availability and property information directly in chat.
             </Text>
           </View>
         </View>

         <View style={styles.section}>
           <Text style={styles.sectionTitle}>About this home</Text>
           <Text
             numberOfLines={descriptionExpanded ? undefined : 5}
             style={styles.description}
           >
             {property.description?.trim() ||
               'The owner hasn’t added a description yet. Message them to ask for more details.'}
           </Text>
           {property.description && property.description.trim().length > 180 ? (
             <Pressable
               accessibilityRole="button"
               accessibilityLabel={
                 descriptionExpanded ? 'Show less description' : 'Read full description'
               }
               onPress={() => setDescriptionExpanded((current) => !current)}
               style={styles.readMoreButton}
             >
               <Text style={styles.readMoreText}>
                 {descriptionExpanded ? 'Show less' : 'Read more'}
               </Text>
               <Ionicons
                 name={descriptionExpanded ? 'chevron-up' : 'chevron-down'}
                 size={16}
                 color={colors.primary}
               />
             </Pressable>
           ) : null}
         </View>

         <View style={styles.section}>
           <Text style={styles.sectionTitle}>Location</Text>
           {property.latitude != null && property.longitude != null ? (
             <View style={styles.mapContainer}>
               <MapView
                 accessibilityLabel={`Map showing the area around ${property.city}`}
                 style={styles.map}
                 initialRegion={{
                   latitude: property.latitude,
                   longitude: property.longitude,
                   latitudeDelta: 0.035,
                   longitudeDelta: 0.035,
                 }}
                 showsUserLocation={false}
                 showsCompass={false}
                 scrollEnabled={false}
                 zoomEnabled={false}
               />
               <View style={styles.mapCaption}>
                 <Ionicons
                   name="location-outline"
                   size={17}
                   color={colors.primary}
                 />
                 <Text numberOfLines={2} style={styles.mapCaptionText}>
                   {property.city}
                 </Text>
               </View>
             </View>
           ) : (
             <View style={styles.mapPlaceholderContainer}>
               <Ionicons
                 name="map-outline"
                 size={28}
                 color={colors.onSurfaceVariant}
               />
               <Text style={styles.mapPlaceholderText}>
                 Location details aren’t available for this home.
               </Text>
             </View>
           )}
         </View>

         <View style={styles.ownerSection}>
           <Text style={styles.sectionTitle}>Contact the owner</Text>
           <View style={styles.ownerCard}>
             {owner?.avatar_url ? (
               <Image
                 source={{ uri: owner.avatar_url }}
                 style={styles.ownerAvatar}
                 contentFit="cover"
                 alt="Property owner profile photo"
               />
             ) : (
               <View style={styles.ownerAvatarPlaceholder}>
                 <Ionicons name="person-outline" size={21} color={colors.secondary} />
               </View>
             )}
             <View style={styles.ownerInfo}>
               <Text style={styles.ownerName}>
                 {owner?.full_name || 'Property owner'}
               </Text>
               <Text style={styles.ownerSubtitle}>
                 Ask a question or discuss a viewing
               </Text>
             </View>
             <Ionicons
               name="chatbubble-ellipses-outline"
               size={20}
               color={colors.primary}
             />
           </View>
         </View>
       </View>
     </ScrollView>

     <View style={styles.contactBar}>
       {contactError ? (
         <View accessibilityRole="alert" style={styles.contactErrorBanner}>
           <Ionicons name="alert-circle-outline" size={17} color={colors.error} />
           <Text style={styles.contactErrorText}>{contactError}</Text>
         </View>
       ) : null}
       <View style={styles.contactBarRow}>
         <View style={styles.contactPrice}>
           <Text style={styles.contactPriceLabel}>
             {property.listing_type === 'rent' ? 'Monthly rent' : 'Asking price'}
           </Text>
           <Text numberOfLines={1} style={styles.contactPriceValue}>
             {formatPrice(property.price)}
           </Text>
         </View>
         {isOwnListing ? (
           <View style={styles.ownListingBadge}>
             <Text style={styles.ownListingText}>Your listing</Text>
           </View>
         ) : session ? (
           <Pressable
             style={({ pressed }) => [
               styles.contactButton,
               pressed && !contacting && styles.contactButtonPressed,
             ]}
             onPress={handleContactOwner}
             disabled={contacting}
             accessibilityRole="button"
             accessibilityLabel="Message the property owner"
           >
             {contacting ? (
               <ActivityIndicator size="small" color={colors.onPrimary} />
             ) : (
               <>
                 <Ionicons
                   name="chatbubble-ellipses-outline"
                   size={18}
                   color={colors.onPrimary}
                 />
                 <Text style={styles.contactButtonText}>Message owner</Text>
               </>
             )}
           </Pressable>
         ) : (
           <Pressable
             style={styles.contactButton}
             onPress={() => router.push('/login' as never)}
             accessibilityRole="button"
             accessibilityLabel="Sign in to message the property owner"
           >
             <Text style={styles.contactButtonText}>Sign in to message</Text>
           </Pressable>
         )}
       </View>
     </View>

     <Modal
       animationType="fade"
       visible={photoViewerVisible}
       onRequestClose={() => setPhotoViewerVisible(false)}
       transparent={false}
       statusBarTranslucent
     >
       <SafeAreaView style={styles.photoViewer}>
         <View style={styles.photoViewerHeader}>
           <Pressable
             accessibilityRole="button"
             accessibilityLabel="Close photo viewer"
             onPress={() => setPhotoViewerVisible(false)}
             style={styles.viewerButton}
           >
             <Ionicons name="close" size={24} color="#FFFFFF" />
           </Pressable>
           <Text style={styles.photoViewerCount}>
             {viewerImageIndex + 1} / {images.length}
           </Text>
           <View style={styles.viewerButtonSpacer} />
         </View>
         <View style={styles.photoViewerImageFrame}>
           {images[viewerImageIndex] ? (
             <Image
               source={{ uri: images[viewerImageIndex].image_url }}
               style={styles.photoViewerImage}
               contentFit="contain"
               alt={`${property.title}, photo ${viewerImageIndex + 1} of ${images.length}`}
             />
           ) : null}
         </View>
         {images.length > 1 ? (
           <View style={styles.photoViewerControls}>
             <Pressable
               accessibilityRole="button"
               accessibilityLabel="Previous photo"
               disabled={viewerImageIndex === 0}
               onPress={() =>
                 setViewerImageIndex((current) => Math.max(0, current - 1))
               }
               style={styles.viewerButton}
             >
               <Ionicons
                 name="chevron-back"
                 size={24}
                 color={viewerImageIndex === 0 ? '#758078' : '#FFFFFF'}
               />
             </Pressable>
             <Pressable
               accessibilityRole="button"
               accessibilityLabel="Next photo"
               disabled={viewerImageIndex === images.length - 1}
               onPress={() =>
                 setViewerImageIndex((current) =>
                   Math.min(images.length - 1, current + 1),
                 )
               }
               style={styles.viewerButton}
             >
               <Ionicons
                 name="chevron-forward"
                 size={24}
                 color={viewerImageIndex === images.length - 1 ? '#758078' : '#FFFFFF'}
               />
             </Pressable>
           </View>
         ) : null}
       </SafeAreaView>
     </Modal>
   </SafeAreaView>
 );
}

function Specification({
 icon,
 label,
 value,
}: {
 icon: keyof typeof Ionicons.glyphMap;
 label: string;
 value: string;
}) {
 return (
 <View style={styles.specification}>
 <Ionicons name={icon} size={22} color={colors.primary} />
 <Text style={styles.specificationValue}>{value}</Text>
 <Text style={styles.specificationLabel}>{label}</Text>
 </View>
 );
}

const styles = StyleSheet.create({
 container: {
   flex: 1,
   backgroundColor: colors.background,
 },
 stateScreen: {
   flex: 1,
   alignItems: 'center',
   justifyContent: 'center',
   padding: spacing.xl,
   gap: spacing.md,
   backgroundColor: colors.background,
 },
 loadingGallery: {
   width: '100%',
   height: 210,
   borderRadius: radius.lg,
   backgroundColor: colors.surfaceVariant,
 },
 loadingLineWide: {
   width: '78%',
   height: 21,
   marginTop: spacing.md,
   borderRadius: radius.full,
   backgroundColor: colors.surfaceVariant,
 },
 loadingLineNarrow: {
   width: '48%',
   height: 14,
   marginBottom: spacing.sm,
   borderRadius: radius.full,
   backgroundColor: colors.surfaceVariant,
 },
 loadingFacts: {
   width: '100%',
   flexDirection: 'row',
   gap: spacing.sm,
   marginBottom: spacing.md,
 },
 loadingFact: {
   flex: 1,
   height: 82,
   borderRadius: radius.md,
   backgroundColor: colors.surfaceVariant,
 },
 stateText: {
   ...typography.body,
   color: colors.secondary,
 },
 errorIcon: {
   width: 64,
   height: 64,
   alignItems: 'center',
   justifyContent: 'center',
   borderRadius: radius.full,
   backgroundColor: '#FCEAE8',
 },
 errorTitle: {
   ...theme.fonts.titleLarge,
   color: colors.onBackground,
   textAlign: 'center',
 },
 errorText: {
   ...typography.body,
   color: colors.secondary,
   textAlign: 'center',
   lineHeight: 22,
 },
 primaryButton: {
   minHeight: 48,
   marginTop: spacing.sm,
   paddingHorizontal: spacing.xl,
   flexDirection: 'row',
   alignItems: 'center',
   justifyContent: 'center',
   gap: spacing.sm,
   backgroundColor: colors.primary,
   borderRadius: radius.full,
 },
 primaryButtonText: {
   ...theme.fonts.labelLarge,
   color: colors.onPrimary,
 },
 backTextButton: {
   minHeight: 44,
   justifyContent: 'center',
   paddingHorizontal: spacing.md,
 },
 backText: {
   ...theme.fonts.labelLarge,
   color: colors.primary,
 },
 topBar: {
   minHeight: 58,
   paddingHorizontal: spacing.lg,
   flexDirection: 'row',
   alignItems: 'center',
   justifyContent: 'space-between',
   backgroundColor: colors.surface,
 },
   headerActions: {
   flexDirection: 'row',
   alignItems: 'center',
   gap: spacing.xs,
   },
 headerButton: {
   width: 44,
   height: 44,
   alignItems: 'center',
   justifyContent: 'center',
   borderRadius: radius.full,
 },
 topBarTitle: {
   ...theme.fonts.titleMedium,
   color: colors.onBackground,
   fontWeight: '700',
 },
   pageScroll: {
   flex: 1,
   },
 scrollContent: {
   paddingBottom: spacing.md,
 },
 imageGalleryContainer: {
   position: 'relative',
   width: '100%',
   backgroundColor: colors.surfaceVariant,
 },
 imageGallery: {
   width: '100%',
   height: 330,
 },
 propertyImage: {
   width: screenWidth,
   height: 330,
 },
 galleryControls: {
   position: 'absolute',
   left: spacing.lg,
   right: spacing.lg,
   bottom: spacing.md,
   flexDirection: 'row',
   alignItems: 'center',
   justifyContent: 'space-between',
 },
 galleryCount: {
   minHeight: 30,
   paddingHorizontal: spacing.sm,
   flexDirection: 'row',
   alignItems: 'center',
   gap: spacing.xs,
   borderRadius: radius.full,
   backgroundColor: 'rgba(23, 33, 31, 0.78)',
 },
 galleryCountText: {
   color: '#FFFFFF',
   fontSize: 12,
   fontWeight: '600',
 },
 galleryDots: {
   maxWidth: '65%',
   flexDirection: 'row',
   alignItems: 'center',
   gap: 5,
 },
 paginationDot: {
   width: 6,
   height: 6,
   borderRadius: radius.full,
   backgroundColor: 'rgba(255, 255, 255, 0.65)',
 },
 paginationDotActive: {
   width: 17,
   backgroundColor: '#FFFFFF',
 },
 imagePlaceholder: {
   height: 280,
   alignItems: 'center',
   justifyContent: 'center',
   gap: spacing.sm,
   backgroundColor: colors.surfaceVariant,
 },
 placeholderText: {
   ...typography.body,
   color: colors.secondary,
 },
 detailsContent: {
   paddingHorizontal: spacing.lg,
   paddingTop: spacing.xl,
   paddingBottom: spacing.xl,
   gap: spacing.xl,
 },
 listingMeta: {
   flexDirection: 'row',
   alignItems: 'center',
   justifyContent: 'space-between',
   gap: spacing.sm,
 },
 listingType: {
   color: colors.primary,
   fontSize: 11,
   fontWeight: '700',
   letterSpacing: 1,
 },
 statusBadge: {
   minHeight: 28,
   paddingHorizontal: spacing.sm,
   flexDirection: 'row',
   alignItems: 'center',
   gap: 6,
   borderRadius: radius.full,
   backgroundColor: '#E8F2ED',
 },
 statusBadgeInactive: {
   backgroundColor: colors.surfaceVariant,
 },
 statusDot: {
   width: 7,
   height: 7,
   borderRadius: radius.full,
   backgroundColor: colors.success,
 },
 statusDotInactive: {
   backgroundColor: colors.secondary,
 },
 statusBadgeText: {
   color: colors.onSurface,
   fontSize: 11,
   fontWeight: '600',
   textTransform: 'capitalize',
 },
 priceRow: {
   flexDirection: 'row',
   alignItems: 'baseline',
   gap: spacing.xs,
 },
 price: {
   color: colors.primary,
   fontSize: 27,
   lineHeight: 34,
   fontWeight: '700',
   letterSpacing: -0.5,
 },
 period: {
   ...typography.body,
   color: colors.secondary,
 },
 title: {
   marginTop: -spacing.md,
   ...theme.fonts.headlineSmall,
   color: colors.onBackground,
   fontWeight: '700',
   lineHeight: 31,
 },
 locationRow: {
   flexDirection: 'row',
   alignItems: 'flex-start',
   gap: spacing.xs,
 },
 location: {
   ...typography.body,
   flex: 1,
   color: colors.secondary,
   lineHeight: 21,
 },
 specifications: {
   flexDirection: 'row',
   gap: spacing.sm,
 },
 specification: {
   flex: 1,
   minHeight: 94,
   paddingHorizontal: spacing.xs,
   paddingVertical: spacing.md,
   alignItems: 'center',
   justifyContent: 'center',
   gap: spacing.xs,
   borderWidth: 1,
   borderColor: colors.outlineVariant,
   borderRadius: radius.md,
   backgroundColor: colors.surface,
 },
 specificationValue: {
   ...theme.fonts.titleMedium,
   color: colors.onSurface,
   fontWeight: '700',
 },
 specificationLabel: {
   ...typography.caption,
   color: colors.secondary,
 },
 trustNote: {
   padding: spacing.md,
   flexDirection: 'row',
   alignItems: 'flex-start',
   gap: spacing.sm,
   borderRadius: radius.md,
   backgroundColor: colors.surfaceVariant,
 },
 trustIcon: {
   paddingTop: 1,
 },
 trustCopy: {
   flex: 1,
   gap: spacing.xs,
 },
 trustTitle: {
   ...theme.fonts.labelLarge,
   color: colors.onSurface,
 },
 trustDescription: {
   ...typography.caption,
   color: colors.secondary,
   lineHeight: 18,
 },
 section: {
   gap: spacing.md,
 },
 sectionTitle: {
   ...theme.fonts.titleLarge,
   color: colors.onBackground,
 },
 description: {
   ...typography.body,
   color: colors.onBackground,
   lineHeight: 24,
 },
 readMoreButton: {
   minHeight: 40,
   alignSelf: 'flex-start',
   flexDirection: 'row',
   alignItems: 'center',
   gap: spacing.xs,
 },
 readMoreText: {
   ...theme.fonts.labelLarge,
   color: colors.primary,
 },
 mapContainer: {
   width: '100%',
   height: 210,
   overflow: 'hidden',
   borderRadius: radius.lg,
   backgroundColor: colors.surfaceVariant,
 },
 map: {
   width: '100%',
   height: '100%',
 },
 mapCaption: {
   position: 'absolute',
   left: spacing.sm,
   right: spacing.sm,
   bottom: spacing.sm,
   minHeight: 46,
   paddingHorizontal: spacing.md,
   flexDirection: 'row',
   alignItems: 'center',
   gap: spacing.sm,
   borderRadius: radius.md,
   backgroundColor: 'rgba(255, 255, 255, 0.96)',
 },
 mapCaptionText: {
   ...typography.body,
   flex: 1,
   color: colors.onSurface,
 },
 mapPlaceholderContainer: {
   minHeight: 120,
   padding: spacing.lg,
   flexDirection: 'row',
   alignItems: 'center',
   justifyContent: 'center',
   gap: spacing.md,
   borderRadius: radius.lg,
   backgroundColor: colors.surfaceVariant,
 },
 mapPlaceholderText: {
   ...typography.body,
   flex: 1,
   color: colors.secondary,
   textAlign: 'left',
 },
 ownerSection: {
   gap: spacing.md,
 },
 ownerCard: {
   minHeight: 78,
   padding: spacing.md,
   flexDirection: 'row',
   alignItems: 'center',
   gap: spacing.md,
   borderWidth: 1,
   borderColor: colors.outlineVariant,
   borderRadius: radius.lg,
   backgroundColor: colors.surface,
 },
 ownerAvatar: {
   width: 48,
   height: 48,
   borderRadius: radius.full,
 },
 ownerAvatarPlaceholder: {
   width: 48,
   height: 48,
   borderRadius: radius.full,
   alignItems: 'center',
   justifyContent: 'center',
   backgroundColor: colors.surfaceVariant,
 },
 ownerInfo: {
   flex: 1,
   gap: 4,
 },
 ownerName: {
   ...theme.fonts.titleMedium,
   color: colors.onSurface,
 },
 ownerSubtitle: {
   ...typography.caption,
   color: colors.secondary,
 },
 contactBar: {
   paddingHorizontal: spacing.lg,
   paddingTop: spacing.md,
   paddingBottom: spacing.sm,
   borderTopWidth: StyleSheet.hairlineWidth,
   borderTopColor: colors.outlineVariant,
   backgroundColor: colors.surface,
 },
 contactErrorBanner: {
   marginBottom: spacing.sm,
   padding: spacing.sm,
   flexDirection: 'row',
   alignItems: 'center',
   gap: spacing.xs,
   borderRadius: radius.sm,
   backgroundColor: '#FCEAE8',
 },
 contactErrorText: {
   ...typography.caption,
   flex: 1,
   color: colors.error,
 },
 contactBarRow: {
   minHeight: 54,
   flexDirection: 'row',
   alignItems: 'center',
   gap: spacing.md,
 },
 contactPrice: {
   flex: 1,
   minWidth: 0,
   gap: 3,
 },
 contactPriceLabel: {
   ...typography.caption,
   color: colors.secondary,
 },
 contactPriceValue: {
   color: colors.onBackground,
   fontSize: 15,
   lineHeight: 20,
   fontWeight: '700',
 },
 contactButton: {
   minHeight: 50,
   flex: 1.2,
   paddingHorizontal: spacing.md,
   flexDirection: 'row',
   alignItems: 'center',
   justifyContent: 'center',
   gap: spacing.sm,
   backgroundColor: colors.primary,
   borderRadius: radius.md,
 },
 contactButtonPressed: {
   opacity: 0.82,
 },
 contactButtonText: {
   ...theme.fonts.labelLarge,
   color: colors.onPrimary,
   textAlign: 'center',
 },
 ownListingBadge: {
   minHeight: 46,
   flex: 1.2,
   alignItems: 'center',
   justifyContent: 'center',
   borderRadius: radius.md,
   backgroundColor: colors.surfaceVariant,
 },
 ownListingText: {
   ...theme.fonts.labelLarge,
   color: colors.onSurface,
 },
 photoViewer: {
   flex: 1,
   backgroundColor: '#101312',
 },
 photoViewerHeader: {
   minHeight: 56,
   paddingHorizontal: spacing.md,
   flexDirection: 'row',
   alignItems: 'center',
   justifyContent: 'space-between',
 },
 viewerButton: {
   width: 44,
   height: 44,
   alignItems: 'center',
   justifyContent: 'center',
   borderRadius: radius.full,
 },
 photoViewerCount: {
   color: '#FFFFFF',
   fontSize: 13,
   fontWeight: '600',
 },
 viewerButtonSpacer: {
   width: 44,
   height: 44,
 },
 photoViewerImageFrame: {
   flex: 1,
   alignItems: 'center',
   justifyContent: 'center',
 },
 photoViewerImage: {
   width: '100%',
   height: '100%',
 },
 photoViewerControls: {
   minHeight: 64,
   paddingHorizontal: spacing.xl,
   paddingBottom: spacing.md,
   flexDirection: 'row',
   alignItems: 'center',
   justifyContent: 'space-between',
 },
});