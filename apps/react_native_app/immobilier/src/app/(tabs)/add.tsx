
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { useAuthSession } from '../../context/AuthContext';
import { theme, spacing, radius, typography } from '../../theme';
import {
  createProperty,
  getMyPropertyById,
  updateProperty,
  uploadPropertyImages,
} from '../../services/propertyService';
import type { Property } from '../../types/property';

import {
  FormSection,
  FormField,
  OptionField,
} from '../../components/form/FormPrimitives';

import { PhotoPicker } from '../../components/form/PhotoPicker';
import { LocationPicker } from '../../components/form/LocationPicker';
import { usePropertyImages } from '../../hooks/usePropertyImages';
import { useLocationPicker } from '../../hooks/useLocationPicker';

import {
  EMPTY_FORM_VALUES,
  MAX_DESCRIPTION_LENGTH,
  MAX_PROPERTY_IMAGES,
  listingTypes,
  propertyTypes,
  toPropertyFormValues,
  validatePropertyForm,
  formatPriceInput,
  type FormErrors,
  type PropertyFormValues,
} from '../../utils/propertyFormValidation';

const colors = theme.colors;
const LOCAL_DRAFT_KEY_PREFIX = '@immobilier/property-listing-draft:v1';

type WizardStepId =
  | 'basics'
  | 'price'
  | 'details'
  | 'location'
  | 'photos'
  | 'review';

type WizardStep = {
  id: WizardStepId;
  title: string;
  subtitle: string;
  fields: (keyof FormErrors)[];
};

type DraftLocation = {
  latitude: number;
  longitude: number;
};

type LocalPropertyDraft = {
  version: 1;
  formValues: PropertyFormValues;
  location: DraftLocation | null;
  stepIndex: number;
};

const CREATE_STEPS: WizardStep[] = [
  {
    id: 'basics',
    title: 'What are you listing?',
    subtitle: 'Start with the property and listing type.',
    fields: ['title', 'propertyType', 'listingType'],
  },
  {
    id: 'price',
    title: 'Set your price',
    subtitle: 'Choose the price people will see on your listing.',
    fields: ['price'],
  },
  {
    id: 'details',
    title: 'Tell us about the property',
    subtitle: 'A few accurate details help people decide if it fits.',
    fields: ['city', 'surface', 'rooms', 'bathrooms'],
  },
  {
    id: 'location',
    title: 'Pin the property location',
    subtitle: 'Place the map pin as accurately as you can.',
    fields: [],
  },
  {
    id: 'photos',
    title: 'Show people around',
    subtitle: 'Clear, well-lit photos help your property stand out.',
    fields: [],
  },
  {
    id: 'review',
    title: 'Review your listing',
    subtitle: 'Check the details before publishing.',
    fields: [],
  },
];

const EDIT_STEPS = CREATE_STEPS.filter((step) => step.id !== 'photos');

export default function AddScreen() {
  const { propertyId: routePropertyId } = useLocalSearchParams<{
    propertyId?: string | string[];
  }>();

  const invalidPropertyId = Array.isArray(routePropertyId);

  const propertyId =
    typeof routePropertyId === 'string'
      ? routePropertyId.trim()
      : undefined;

  return (
    <PropertyFormScreen
      key={invalidPropertyId ? 'invalid' : propertyId || 'new'}
      propertyId={propertyId}
      invalidPropertyId={invalidPropertyId}
    />
  );
}

function PropertyFormScreen({
  propertyId,
  invalidPropertyId,
}: {
  propertyId: string | undefined;
  invalidPropertyId: boolean;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { session } = useAuthSession();
  const userId = session?.user?.id ?? null;

  const isEditing = propertyId !== undefined || invalidPropertyId;
  const steps = isEditing ? EDIT_STEPS : CREATE_STEPS;
  const draftKey = `${LOCAL_DRAFT_KEY_PREFIX}:${userId ?? 'anonymous'}`;

  const initialLoadError =
    invalidPropertyId || (isEditing && !propertyId)
      ? 'The property ID is invalid.'
      : null;

  const [formValues, setFormValues] =
    useState<PropertyFormValues>(EMPTY_FORM_VALUES);

  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [isDirty, setIsDirty] = useState(false);
  const [restoringDraft, setRestoringDraft] = useState(!isEditing);
  const [draftNotice, setDraftNotice] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);

  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(
    initialLoadError,
  );

  const [loading, setLoading] = useState(
    propertyId !== undefined && !initialLoadError,
  );

  const [submitting, setSubmitting] = useState(false);

  const [progress, setProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);

  const [savedProperty, setSavedProperty] = useState<Property | null>(null);

  const submissionInProgress = useRef(false);
  const savedPropertyRef = useRef<Property | null>(null);

  const {
    images,
    picking,
    message: photoMessage,
    pick: pickPhotos,
    remove: removePhoto,
    move: movePhoto,
    reset: resetPhotos,
    markUploaded,
    setMessage: setPhotoMessage,
    pickerInProgress,
  } = usePropertyImages({ maxImages: MAX_PROPERTY_IMAGES });

  const {
    location,
    error: locationError,
    locating,
    focusToken,
    set: setLocation,
    detect: detectLocation,
    setError: setLocationError,
  } = useLocationPicker();

  useEffect(() => {
    if (isEditing || !userId) {
      setRestoringDraft(false);
      return;
    }

    let cancelled = false;

    const restoreDraft = async () => {
      try {
        const rawDraft = await AsyncStorage.getItem(draftKey);
        if (!rawDraft || cancelled) return;

        let parsedDraft: unknown;
        try {
          parsedDraft = JSON.parse(rawDraft);
        } catch (error) {
          console.error('Unable to parse the saved property draft:', error);
          setDraftNotice('A saved draft could not be opened.');
          return;
        }

        if (!isLocalPropertyDraft(parsedDraft)) {
          console.error('The saved property draft has an invalid shape.');
          setDraftNotice('A saved draft could not be opened.');
          return;
        }

        setFormValues(parsedDraft.formValues);
        setActiveStepIndex(
          Math.min(parsedDraft.stepIndex, CREATE_STEPS.length - 1),
        );
        if (parsedDraft.location) {
          setLocation(parsedDraft.location);
        }
        setDraftNotice(
          'Draft restored. Photos are not stored with local drafts; add them again before publishing.',
        );
      } catch (error) {
        if (!cancelled) {
          console.error('Unable to restore the saved property draft:', error);
          setDraftNotice('Your saved draft could not be loaded. Try again later.');
        }
      } finally {
        if (!cancelled) setRestoringDraft(false);
      }
    };

    void restoreDraft();

    return () => {
      cancelled = true;
    };
  }, [draftKey, isEditing, setLocation, userId]);

  // -----------------------------------------------
  // Load existing property
  // -----------------------------------------------

  useEffect(() => {
    if (!propertyId || invalidPropertyId || initialLoadError) return;

    let cancelled = false;

    getMyPropertyById(propertyId)
      .then((property) => {
        if (cancelled) return;

        setFormValues(toPropertyFormValues(property));
        setIsDirty(false);

        if (
          property.latitude != null &&
          property.longitude != null
        ) {
          setLocation(
            {
              latitude: property.latitude,
              longitude: property.longitude,
            },
            { animate: true },
          );
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Unable to load this property for editing.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    propertyId,
    invalidPropertyId,
    initialLoadError,
    setLocation,
  ]);

  // -----------------------------------------------
  // Update form values
  // -----------------------------------------------

  const updateValue = useCallback(
    <K extends keyof PropertyFormValues>(
      key: K,
      value: PropertyFormValues[K],
    ) => {
      setFormValues((prev) => ({
        ...prev,
        [key]: value,
      }));

      setErrors((prev) => ({
        ...prev,
        [key]: undefined,
      }));

      setIsDirty(true);
      setSubmitError(null);
    },
    [],
  );

  const leaveScreen = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [router]);

  const handleSaveDraft = useCallback(async () => {
    if (!userId) {
      Alert.alert(
        'Sign in to save a draft',
        'Sign in to keep this listing draft on your device.',
      );
      return;
    }

    const hasContent =
      Object.values(formValues).some((value) =>
        typeof value === 'string' ? value.trim().length > 0 : value !== null,
      ) || location !== null;

    if (!hasContent) {
      Alert.alert(
        'Nothing to save yet',
        'Add a few property details before saving a draft.',
      );
      return;
    }

    setSavingDraft(true);
    try {
      const draft: LocalPropertyDraft = {
        version: 1,
        formValues,
        location: location
          ? {
              latitude: location.latitude,
              longitude: location.longitude,
            }
          : null,
        stepIndex: activeStepIndex,
      };
      await AsyncStorage.setItem(draftKey, JSON.stringify(draft));
      setIsDirty(false);
      Alert.alert(
        'Draft saved on this device',
        images.length > 0
          ? 'Your property details and location are saved. Selected photos are not stored in local drafts and will need to be added again.'
          : 'Your property details and location are saved. Continue from this step when you return.',
        [{ text: 'Continue later', onPress: leaveScreen }],
      );
    } catch (error) {
      console.error('Unable to save the property draft:', error);
      Alert.alert(
        'Draft not saved',
        error instanceof Error
          ? error.message
          : 'Unable to save your draft on this device. Please try again.',
      );
    } finally {
      setSavingDraft(false);
    }
  }, [
    activeStepIndex,
    draftKey,
    formValues,
    images.length,
    leaveScreen,
    location,
    userId,
  ]);

  const handleClose = useCallback(() => {
    if (!isDirty) {
      leaveScreen();
      return;
    }

    if (isEditing) {
      Alert.alert(
        'Discard your changes?',
        'Your edits have not been saved.',
        [
          { text: 'Keep editing', style: 'cancel' },
          {
            text: 'Discard',
            style: 'destructive',
            onPress: leaveScreen,
          },
        ],
      );
      return;
    }

    Alert.alert(
      'Leave this listing?',
      'Save a draft to continue later, or discard the details you entered.',
      [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Save draft', onPress: () => void handleSaveDraft() },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: leaveScreen,
        },
      ],
    );
  }, [handleSaveDraft, isDirty, isEditing, leaveScreen]);

  const handleContinue = useCallback(() => {
    const step = steps[activeStepIndex];
    if (!step) return;

    if (step.fields.length > 0) {
      const validation = validatePropertyForm(formValues);
      setErrors(validation.errors);
      if (step.fields.some((field) => validation.errors[field])) return;
    }

    if (step.id === 'location' && !location) {
      setLocationError('Please tap the map to select a location.');
      return;
    }

    Keyboard.dismiss();
    setSubmitError(null);
    setActiveStepIndex((current) => Math.min(current + 1, steps.length - 1));
  }, [activeStepIndex, formValues, location, setLocationError, steps]);

  const handlePrevious = useCallback(() => {
    Keyboard.dismiss();
    if (activeStepIndex === 0) {
      handleClose();
      return;
    }
    setActiveStepIndex((current) => Math.max(current - 1, 0));
  }, [activeStepIndex, handleClose]);

  const handleLocationSelect = useCallback(
    (nextLocation: { latitude: number; longitude: number }) => {
      setLocation(nextLocation);
      setIsDirty(true);
      setSubmitError(null);
    },
    [setLocation],
  );

  const handleDetectLocation = useCallback(() => {
    setIsDirty(true);
    detectLocation();
  }, [detectLocation]);

  const handlePickPhotos = useCallback(() => {
    setIsDirty(true);
    void pickPhotos();
  }, [pickPhotos]);

  const handleRemovePhoto = useCallback(
    (key: string) => {
      removePhoto(key);
      setIsDirty(true);
    },
    [removePhoto],
  );

  const handleMovePhoto = useCallback(
    (key: string, direction: -1 | 1) => {
      movePhoto(key, direction);
      setIsDirty(true);
    },
    [movePhoto],
  );

  // -----------------------------------------------
  // Submit form
  // -----------------------------------------------

  const handleSubmit = async () => {
    if (
      submissionInProgress.current ||
      pickerInProgress.current
    ) {
      return;
    }

    const validation = validatePropertyForm(formValues);

    setErrors(validation.errors);
    setSubmitError(null);

    if (!validation.payload) {
      const firstInvalidStep = steps.findIndex((step) =>
        step.fields.some((field) => validation.errors[field]),
      );
      if (firstInvalidStep >= 0) setActiveStepIndex(firstInvalidStep);
      return;
    }

    if (!location) {
      setLocationError('Please tap the map to select a location.');
      const locationStep = steps.findIndex((step) => step.id === 'location');
      if (locationStep >= 0) setActiveStepIndex(locationStep);
      return;
    }

    Keyboard.dismiss();

    submissionInProgress.current = true;
    setSubmitting(true);
    setProgress(null);
    setPhotoMessage(null);

    try {
      const propertyInput = {
        title: validation.payload.title,
        description: validation.payload.description,
        listing_type: validation.payload.listingType,
        property_type: validation.payload.propertyType,
        price: validation.payload.price,
        surface_m2: validation.payload.surface,
        rooms: validation.payload.rooms,
        bathrooms: validation.payload.bathrooms,
        city: validation.payload.city,
        address: validation.payload.address,
        latitude: location.latitude,
        longitude: location.longitude,
      };

      // -------------------------------------------
      // Edit existing property
      // -------------------------------------------

      if (propertyId) {
        await updateProperty(propertyId, propertyInput);

        Alert.alert(
          'Property updated',
          'Your listing has been updated successfully.',
          [
            {
              text: 'View property',
              onPress: () =>
                router.replace({
                  pathname: '/property/[id]',
                  params: { id: propertyId },
                }),
            },
            {
              text: 'My Listings',
              onPress: () => router.replace('/my-listings'),
            },
          ],
          { cancelable: false },
        );

        return;
      }

      // -------------------------------------------
      // Create property
      // -------------------------------------------

      let property = savedPropertyRef.current;

      if (!property) {
        property = await createProperty(propertyInput);

        savedPropertyRef.current = property;
        setSavedProperty(property);
      }

      // -------------------------------------------
      // Upload photos
      // -------------------------------------------

      const positioned = images.map((img, i) => ({
        ...img,
        position: img.position ?? i,
      }));

      const pending = positioned.filter(
        (img) => img.uploaded !== true,
      );

      if (pending.length > 0) {
        const results = await uploadPropertyImages(
          property.id,
          pending.map((img) => ({
            base64: img.base64,
            fileName: img.key,
            position: img.position,
            storagePath: img.storagePath,
            imageUrl: img.imageUrl,
          })),
          {
            totalPhotos: positioned.length,
            onProgress: (current, total) => {
              setProgress({ current, total });
            },
          },
        );

        markUploaded(results);
        setProgress(null);

        const failed = results.filter((r) => !r.uploaded);

        if (failed.length > 0) {
          const uploaded = results.filter(
            (r) => r.uploaded,
          ).length;

          setSubmitError(
            `Your property is saved. ${uploaded} of ${positioned.length} photos uploaded. Retry to try again.`,
          );

          return;
        }
      }

      // -------------------------------------------
      // Success
      // -------------------------------------------

      if (!isEditing) {
        try {
          await AsyncStorage.removeItem(draftKey);
        } catch (error) {
          console.error('Unable to clear the published local draft:', error);
        }
      }

      Alert.alert(
        'Property published',
        images.length > 0
          ? 'Your property and photos are now live.'
          : 'Your property is now live.',
        [
          {
            text: 'View property',
            onPress: () => {
              setFormValues(EMPTY_FORM_VALUES);
              setErrors({});
              resetPhotos();
              setSavedProperty(null);
              savedPropertyRef.current = null;

              router.push({
                pathname: '/property/[id]',
                params: { id: property!.id },
              });
            },
          },
        ],
        { cancelable: false },
      );
    } catch (err) {
      console.error('Failed to publish property:', err);

      const message =
        err instanceof Error
          ? err.message
          : 'Unable to publish the property. Please try again.';

      setProgress(null);

      setSubmitError(
        savedPropertyRef.current
          ? `Your property is saved. Retry uploading its photos. ${message}`
          : message,
      );
    } finally {
      submissionInProgress.current = false;
      setSubmitting(false);
    }
  };

  // -----------------------------------------------
  // Derived UI state
  // -----------------------------------------------

  const formDisabled =
    loading ||
    restoringDraft ||
    submitting ||
    savingDraft ||
    picking ||
    savedProperty !== null;

  const busy = submitting || picking || savingDraft;
  const currentStep = steps[activeStepIndex] ?? steps[0];

  // -----------------------------------------------
  // Header
  // -----------------------------------------------

  const header = (
    <View style={styles.header}>
      <View style={styles.headerMain}>
        <Pressable
          accessibilityLabel={
            activeStepIndex > 0 ? 'Previous step' : 'Close listing form'
          }
          accessibilityRole="button"
          onPress={handlePrevious}
          style={styles.backButton}
          hitSlop={6}
        >
          <Ionicons
            name={activeStepIndex > 0 ? 'arrow-back' : 'close'}
            size={22}
            color={colors.onBackground}
          />
        </Pressable>

        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>
            {isEditing ? 'Edit listing' : 'List a property'}
          </Text>
          <Text style={styles.headerSubtitle}>
            {savingDraft
              ? 'Saving draft on this device…'
              : `${activeStepIndex + 1} of ${steps.length} steps`}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isEditing ? 'Close editor' : 'Save draft and exit'}
          accessibilityState={{
            disabled: savingDraft || savedProperty !== null,
          }}
          disabled={savingDraft || savedProperty !== null}
          onPress={
            isEditing ? handleClose : () => void handleSaveDraft()
          }
          style={styles.headerAction}
        >
          <Text style={styles.headerActionText}>
            {isEditing ? 'Close' : 'Save draft'}
          </Text>
        </Pressable>
      </View>

      <View
        style={styles.stepProgress}
        accessibilityLabel={`Step ${activeStepIndex + 1} of ${steps.length}: ${currentStep.title}`}
      >
        {steps.map((step, index) => (
          <View
            key={step.id}
            style={[
              styles.stepProgressSegment,
              index <= activeStepIndex && styles.stepProgressSegmentActive,
            ]}
          />
        ))}
      </View>
    </View>
  );

  // -----------------------------------------------
  // Load error
  // -----------------------------------------------

  if (loadError) {
    return (
      <SafeAreaView
        style={styles.container}
        edges={['top']}
      >
        <StatusBar style="dark" />

        {header}

        <View style={styles.loadState}>
          <View style={styles.stateIcon}>
            <Ionicons
              name="alert-circle-outline"
              size={34}
              color={colors.error}
            />
          </View>

          <Text style={styles.stateTitle}>
            Unable to open property
          </Text>

          <Text style={styles.loadStateText}>
            {loadError}
          </Text>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace('/my-listings')}
            style={styles.primaryButton}
          >
            <Text style={styles.primaryButtonText}>
              Back to My Listings
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // -----------------------------------------------
  // Main screen
  // -----------------------------------------------

  return (
    <SafeAreaView
      style={styles.container}
      edges={['top']}
    >
      <StatusBar style="dark" />

      {header}

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.kav}
        keyboardVerticalOffset={0}
      >
        {loading || restoringDraft ? (
          <View style={styles.loadState}>
            <ActivityIndicator
              size="large"
              color={colors.primary}
            />

            <Text style={styles.loadStateText}>
              {loading ? 'Loading property…' : 'Restoring your draft…'}
            </Text>
          </View>
        ) : (
          <ScrollView
            key={activeStepIndex}
            contentContainerStyle={[
              styles.scrollContent,
              {
                paddingBottom: spacing.xxl + 100 + insets.bottom,
              },
            ]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.stepIntro}>
              <Text style={styles.stepEyebrow}>
                STEP {activeStepIndex + 1} OF {steps.length}
              </Text>
              <Text style={styles.stepTitle}>{currentStep.title}</Text>
              <Text style={styles.stepSubtitle}>{currentStep.subtitle}</Text>
            </View>

            {draftNotice ? (
              <View style={styles.draftNotice}>
                <Ionicons
                  name="information-circle-outline"
                  size={19}
                  color={colors.primary}
                />
                <Text style={styles.draftNoticeText}>{draftNotice}</Text>
              </View>
            ) : null}

            {currentStep.id === 'basics' ? (
              <FormSection
                icon="home-outline"
                title="Listing essentials"
                subtitle="Help people understand what you’re offering."
              >
                <FormField label="Listing title" error={errors.title}>
                  <TextInput
                    accessibilityLabel="Property listing title"
                    autoCapitalize="sentences"
                    editable={!formDisabled}
                    maxLength={120}
                    onChangeText={(value) => updateValue('title', value)}
                    placeholder="A bright apartment near the city centre"
                    placeholderTextColor={colors.secondary}
                    returnKeyType="next"
                    style={styles.input}
                    value={formValues.title}
                  />
                </FormField>

                <OptionField
                  label="Property type"
                  error={errors.propertyType}
                  options={propertyTypes}
                  selected={formValues.propertyType}
                  disabled={formDisabled}
                  onSelect={(value) => updateValue('propertyType', value)}
                />

                <OptionField
                  label="I want to"
                  error={errors.listingType}
                  options={listingTypes}
                  selected={formValues.listingType}
                  disabled={formDisabled}
                  onSelect={(value) => updateValue('listingType', value)}
                />
              </FormSection>
            ) : null}

            {currentStep.id === 'price' ? (
              <FormSection
                icon="pricetag-outline"
                title="Your asking price"
                subtitle="Enter a clear price in Tunisian dinars."
              >
                <FormField
                  label="Price"
                  error={errors.price}
                  hint="Amount in TND"
                >
                  <View style={styles.inputWithPrefix}>
                    <Text style={styles.inputPrefix}>TND</Text>
                    <TextInput
                      accessibilityLabel="Price in Tunisian dinars"
                      editable={!formDisabled}
                      keyboardType="decimal-pad"
                      onChangeText={(value) =>
                        updateValue('price', formatPriceInput(value))
                      }
                      placeholder="0"
                      placeholderTextColor={colors.secondary}
                      style={styles.inputInner}
                      value={formValues.price}
                    />
                  </View>
                </FormField>
                <Text style={styles.fieldGuidance}>
                  You can update your price later from your listings.
                </Text>
              </FormSection>
            ) : null}

            {currentStep.id === 'details' ? (
              <>
                <FormSection
                  icon="home-outline"
                  title="Property details"
                  subtitle="Accurate facts help people compare homes."
                >
                  <FormField label="City" error={errors.city}>
                    <TextInput
                      accessibilityLabel="Property city"
                      autoCapitalize="words"
                      editable={!formDisabled}
                      onChangeText={(value) => updateValue('city', value)}
                      placeholder="City"
                      placeholderTextColor={colors.secondary}
                      returnKeyType="next"
                      style={styles.input}
                      value={formValues.city}
                    />
                  </FormField>

                  <FormField label="Street or neighborhood" hint="Optional">
                    <TextInput
                      accessibilityLabel="Property address"
                      autoCapitalize="words"
                      editable={!formDisabled}
                      onChangeText={(value) => updateValue('address', value)}
                      placeholder="Add a nearby street or area"
                      placeholderTextColor={colors.secondary}
                      returnKeyType="next"
                      style={styles.input}
                      value={formValues.address}
                    />
                  </FormField>

                  <View style={styles.row}>
                    <View style={styles.flex1}>
                      <FormField label="Area (m²)" error={errors.surface}>
                        <TextInput
                          accessibilityLabel="Property area in square metres"
                          editable={!formDisabled}
                          keyboardType="number-pad"
                          onChangeText={(value) =>
                            updateValue('surface', value)
                          }
                          placeholder="95"
                          placeholderTextColor={colors.secondary}
                          style={styles.input}
                          value={formValues.surface}
                        />
                      </FormField>
                    </View>
                    <View style={styles.flex1}>
                      <FormField label="Rooms" error={errors.rooms}>
                        <TextInput
                          accessibilityLabel="Number of rooms"
                          editable={!formDisabled}
                          keyboardType="number-pad"
                          onChangeText={(value) =>
                            updateValue('rooms', value)
                          }
                          placeholder="3"
                          placeholderTextColor={colors.secondary}
                          style={styles.input}
                          value={formValues.rooms}
                        />
                      </FormField>
                    </View>
                  </View>

                  <FormField label="Bathrooms" error={errors.bathrooms}>
                    <TextInput
                      accessibilityLabel="Number of bathrooms"
                      editable={!formDisabled}
                      keyboardType="number-pad"
                      onChangeText={(value) =>
                        updateValue('bathrooms', value)
                      }
                      placeholder="1"
                      placeholderTextColor={colors.secondary}
                      style={styles.input}
                      value={formValues.bathrooms}
                    />
                  </FormField>
                </FormSection>

                <FormSection
                  icon="create-outline"
                  title="Description"
                  subtitle="Call out what makes this property appealing."
                >
                  <FormField
                    label="About this property"
                    hint="Optional"
                    accessory={
                      <Text style={styles.charCount}>
                        {formValues.description.length} /{' '}
                        {MAX_DESCRIPTION_LENGTH}
                      </Text>
                    }
                  >
                    <TextInput
                      accessibilityLabel="Property description"
                      editable={!formDisabled}
                      maxLength={MAX_DESCRIPTION_LENGTH}
                      multiline
                      onChangeText={(value) =>
                        updateValue('description', value)
                      }
                      placeholder="Describe the home, its best features, and nearby amenities."
                      placeholderTextColor={colors.secondary}
                      style={[styles.input, styles.descriptionInput]}
                      textAlignVertical="top"
                      value={formValues.description}
                    />
                  </FormField>
                </FormSection>
              </>
            ) : null}

            {currentStep.id === 'location' ? (
              <FormSection
                icon="location-outline"
                title="Confirm the location"
                subtitle="Tap the map to place a pin on the property."
              >
                <LocationPicker
                  location={location}
                  error={locationError}
                  locating={locating}
                  focusToken={focusToken}
                  disabled={formDisabled}
                  onSelect={handleLocationSelect}
                  onDetect={handleDetectLocation}
                />
                <Text style={styles.fieldGuidance}>
                  The selected pin is used to place your listing on the map.
                </Text>
              </FormSection>
            ) : null}

            {currentStep.id === 'photos' ? (
              <FormSection
                icon="images-outline"
                title="Add property photos"
                subtitle={`Choose up to ${MAX_PROPERTY_IMAGES}. Your first photo is the cover.`}
              >
                <Text style={styles.fieldGuidance}>
                  Use bright, clear photos that show the rooms and layout. Photos
                  are optional, but help people understand the home.
                </Text>
                <PhotoPicker
                  images={images}
                  maxImages={MAX_PROPERTY_IMAGES}
                  picking={picking}
                  message={photoMessage}
                  disabled={formDisabled}
                  progress={progress}
                  onPick={handlePickPhotos}
                  onRemove={handleRemovePhoto}
                  onMove={handleMovePhoto}
                />
                <Text style={styles.localPhotoNotice}>
                  Photos are not stored with local drafts. Add them again if you
                  leave and resume later.
                </Text>
              </FormSection>
            ) : null}

            {currentStep.id === 'review' ? (
              <>
                <View style={styles.reviewCard}>
                  <View style={styles.reviewCardHeader}>
                    <View style={styles.reviewIcon}>
                      <Ionicons
                        name="home-outline"
                        size={20}
                        color={colors.primary}
                      />
                    </View>
                    <View style={styles.reviewTitleWrap}>
                      <Text style={styles.reviewEyebrow}>
                        LISTING PREVIEW
                      </Text>
                      <Text style={styles.reviewTitle} numberOfLines={2}>
                        {formValues.title || 'Your property title'}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.reviewType}>
                    {propertyTypes.find(
                      (option) => option.value === formValues.propertyType,
                    )?.label ?? 'Property type'}{' '}
                    ·{' '}
                    {listingTypes.find(
                      (option) => option.value === formValues.listingType,
                    )?.label ?? 'Sale or rent'}
                  </Text>
                  <Text style={styles.reviewPrice}>
                    {formValues.price ? `${formValues.price} TND` : 'Add a price'}
                  </Text>
                </View>

                <FormSection
                  icon="checkmark-circle-outline"
                  title="Check your details"
                  subtitle="Go back to any step if something needs changing."
                >
                  <ReviewSummaryItem
                    label="Location"
                    value={[
                      formValues.address.trim(),
                      formValues.city.trim(),
                    ]
                      .filter(Boolean)
                      .join(', ') || 'Add a city'}
                  />
                  <ReviewSummaryItem
                    label="Property size"
                    value={[
                      formValues.surface ? `${formValues.surface} m²` : null,
                      formValues.rooms
                        ? `${formValues.rooms} rooms`
                        : null,
                      formValues.bathrooms
                        ? `${formValues.bathrooms} bathrooms`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Add property details'}
                  />
                  <ReviewSummaryItem
                    label="Map pin"
                    value={location ? 'Location selected' : 'Select a location'}
                  />
                  {!isEditing ? (
                    <ReviewSummaryItem
                      label="Photos"
                      value={`${images.length} of ${MAX_PROPERTY_IMAGES} added`}
                    />
                  ) : null}
                </FormSection>

                <View style={styles.publishNote}>
                  <Ionicons
                    name="information-circle-outline"
                    size={20}
                    color={colors.primary}
                  />
                  <Text style={styles.publishNoteText}>
                    Publishing makes this listing active. You can edit it later
                    from My Listings.
                  </Text>
                </View>
              </>
            ) : null}
          </ScrollView>
        )}

        {/* Fixed bottom action */}
        {!loading && !restoringDraft ? (
          <View
            style={[
              styles.footer,
              {
                paddingBottom: Math.max(
                  insets.bottom,
                  spacing.md,
                ),
              },
            ]}
          >
            {submitError ? (
              <View style={styles.errorBanner}>
                <Ionicons
                  name="alert-circle"
                  size={19}
                  color={colors.error}
                />

                <Text style={styles.errorBannerText}>
                  {submitError}
                </Text>
              </View>
            ) : null}

            {progress ? (
              <View style={styles.progressContainer}>
                <View style={styles.progressHeader}>
                  <Text style={styles.progressLabel}>
                    Uploading photos
                  </Text>

                  <Text style={styles.progressValue}>
                    {progress.current} / {progress.total}
                  </Text>
                </View>

                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${
                          progress.total > 0
                            ? (progress.current / progress.total) * 100
                            : 0
                        }%`,
                      },
                    ]}
                  />
                </View>
              </View>
            ) : null}

            <View style={styles.footerActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  activeStepIndex > 0 ? 'Go to previous step' : 'Close listing form'
                }
                accessibilityState={{
                  disabled: busy || savedProperty !== null,
                }}
                disabled={busy || savedProperty !== null}
                onPress={handlePrevious}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>
                  {activeStepIndex > 0 ? 'Back' : 'Exit'}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={() =>
                  currentStep.id === 'review'
                    ? void handleSubmit()
                    : handleContinue()
                }
                style={[
                  styles.primaryButton,
                  busy && styles.disabledButton,
                ]}
              >
                {submitting ? (
                  <ActivityIndicator color={colors.onPrimary} />
                ) : (
                  <>
                    <Text style={styles.primaryButtonText}>
                      {currentStep.id === 'review'
                        ? savedProperty
                          ? 'Retry photo upload'
                          : isEditing
                            ? 'Save changes'
                            : 'Publish listing'
                        : 'Continue'}
                    </Text>
                    <Ionicons
                      name={
                        currentStep.id === 'review'
                          ? isEditing
                            ? 'save-outline'
                            : 'cloud-upload-outline'
                          : 'arrow-forward'
                      }
                      size={18}
                      color={colors.onPrimary}
                    />
                  </>
                )}
              </Pressable>
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isLocalPropertyDraft(value: unknown): value is LocalPropertyDraft {
  if (!isRecord(value) || !isRecord(value.formValues)) return false;

  const formValues = value.formValues;
  const strings = [
    formValues.title,
    formValues.price,
    formValues.city,
    formValues.address,
    formValues.description,
    formValues.surface,
    formValues.rooms,
    formValues.bathrooms,
  ];
  const formValuesAreValid = strings.every(
    (field) => typeof field === 'string',
  );
  const propertyTypeIsValid =
    formValues.propertyType === null ||
    propertyTypes.some((option) => option.value === formValues.propertyType);
  const listingTypeIsValid =
    formValues.listingType === null ||
    listingTypes.some((option) => option.value === formValues.listingType);
  const locationIsValid =
    value.location === null ||
    (isRecord(value.location) &&
      typeof value.location.latitude === 'number' &&
      Number.isFinite(value.location.latitude) &&
      typeof value.location.longitude === 'number' &&
      Number.isFinite(value.location.longitude));

  return (
    value.version === 1 &&
    typeof value.stepIndex === 'number' &&
    Number.isInteger(value.stepIndex) &&
    value.stepIndex >= 0 &&
    formValuesAreValid &&
    propertyTypeIsValid &&
    listingTypeIsValid &&
    locationIsValid
  );
}

function ReviewSummaryItem({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <View style={styles.reviewSummaryRow}>
      <Text style={styles.reviewSummaryLabel}>{label}</Text>
      <Text style={styles.reviewSummaryValue}>{value}</Text>
    </View>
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
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.outlineVariant,
    backgroundColor: colors.background,
    gap: spacing.md,
  },
  headerMain: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  backButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.surfaceVariant,
  },
  headerText: { flex: 1 },
  headerTitle: {
    ...theme.fonts.titleLarge,
    color: colors.onBackground,
  },
  headerSubtitle: {
    ...typography.caption,
    color: colors.secondary,
    marginTop: 2,
  },
  headerAction: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  headerActionText: {
    ...theme.fonts.labelMedium,
    color: colors.primary,
  },
  stepProgress: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  stepProgressSegment: {
    flex: 1,
    height: 4,
    borderRadius: radius.full,
    backgroundColor: colors.outlineVariant,
  },
  stepProgressSegmentActive: {
    backgroundColor: colors.primary,
  },
  kav: { flex: 1 },
  scrollContent: {
    gap: spacing.lg,
    padding: spacing.lg,
  },

  stepIntro: { gap: spacing.xs },
  stepEyebrow: {
    ...theme.fonts.labelSmall,
    color: colors.primary,
    letterSpacing: 1.2,
  },
  stepTitle: {
    ...theme.fonts.headlineMedium,
    color: colors.onBackground,
  },
  stepSubtitle: {
    ...typography.body,
    color: colors.secondary,
    lineHeight: 22,
  },
  draftNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceVariant,
  },
  draftNoticeText: {
    ...typography.caption,
    color: colors.onSurfaceVariant,
    flex: 1,
    lineHeight: 20,
  },

  input: {
    minHeight: 52,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.outline,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    ...typography.body,
    color: colors.onBackground,
  },
  descriptionInput: {
    minHeight: 140,
    paddingTop: spacing.md,
    lineHeight: 22,
  },
  inputWithPrefix: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.outline,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingLeft: spacing.md,
  },
  inputPrefix: {
    ...theme.fonts.titleSmall,
    color: colors.primary,
    marginRight: spacing.sm,
  },
  inputInner: {
    flex: 1,
    minHeight: 52,
    paddingRight: spacing.md,
    ...typography.body,
    color: colors.onBackground,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  flex1: { flex: 1 },
  charCount: {
    ...typography.caption,
    color: colors.secondary,
  },
  fieldGuidance: {
    ...typography.caption,
    color: colors.secondary,
    lineHeight: 20,
  },
  localPhotoNotice: {
    ...typography.caption,
    color: colors.secondary,
    lineHeight: 19,
  },

  reviewCard: {
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    gap: spacing.sm,
  },
  reviewCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  reviewIcon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.surfaceVariant,
  },
  reviewTitleWrap: { flex: 1, gap: 2 },
  reviewEyebrow: {
    ...theme.fonts.labelSmall,
    color: colors.secondary,
    letterSpacing: 1,
  },
  reviewTitle: {
    ...theme.fonts.titleMedium,
    color: colors.onBackground,
  },
  reviewType: {
    ...typography.caption,
    color: colors.secondary,
  },
  reviewPrice: {
    ...theme.fonts.titleLarge,
    color: colors.primary,
  },
  reviewSummaryRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  reviewSummaryLabel: {
    ...typography.caption,
    color: colors.secondary,
    flex: 1,
  },
  reviewSummaryValue: {
    ...theme.fonts.labelMedium,
    color: colors.onBackground,
    flex: 2,
    textAlign: 'right',
  },
  publishNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceVariant,
  },
  publishNoteText: {
    ...typography.caption,
    color: colors.onSurfaceVariant,
    flex: 1,
    lineHeight: 20,
  },

  loadState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  stateIcon: {
    width: 76,
    height: 76,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceVariant,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  stateTitle: {
    ...theme.fonts.titleLarge,
    color: colors.onBackground,
    textAlign: 'center',
  },
  loadStateText: {
    ...typography.body,
    color: colors.secondary,
    textAlign: 'center',
    lineHeight: 22,
  },

  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.outlineVariant,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.background,
    gap: spacing.sm,
  },
  footerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  secondaryButton: {
    minWidth: 86,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outline,
    backgroundColor: colors.surface,
  },
  secondaryButtonText: {
    ...theme.fonts.labelLarge,
    color: colors.onBackground,
  },
  primaryButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 54,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
  },
  primaryButtonText: {
    ...theme.fonts.labelLarge,
    color: colors.onPrimary,
  },
  disabledButton: { opacity: 0.6 },

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceVariant,
    borderWidth: 1,
    borderColor: colors.error,
  },
  errorBannerText: {
    ...typography.caption,
    color: colors.error,
    flex: 1,
    lineHeight: 19,
  },
  progressContainer: {
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressLabel: {
    ...theme.fonts.labelMedium,
    color: colors.onBackground,
  },
  progressValue: {
    ...theme.fonts.labelMedium,
    color: colors.primary,
  },
  progressTrack: {
    height: 6,
    borderRadius: radius.full,
    overflow: 'hidden',
    backgroundColor: colors.surfaceVariant,
  },
  progressFill: {
    height: '100%',
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
});