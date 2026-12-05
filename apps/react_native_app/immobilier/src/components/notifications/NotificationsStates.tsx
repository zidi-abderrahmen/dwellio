import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';

import { theme, spacing, radius, typography } from '../../theme';

const colors = theme.colors;

function NotificationsStateHeader({ onBack }: { onBack: () => void }) {
  return (
    <View style={styles.stateHeader}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back to property discovery"
        onPress={onBack}
        style={styles.stateBackButton}
      >
        <Ionicons name="arrow-back" size={22} color={colors.onSurface} />
      </Pressable>
      <Text style={styles.stateHeaderTitle}>Notifications</Text>
    </View>
  );
}

function useSkeletonPulse() {
  const value = useRef(new Animated.Value(0.5)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(value, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [value]);

  return value;
}

export function NotificationsSkeleton({
  onBack,
}: {
  onBack: () => void;
}) {
  const opacity = useSkeletonPulse();

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <StatusBar style="dark" />
      <NotificationsStateHeader onBack={onBack} />
      <View style={styles.skeletonHeader}>
        <Animated.View
          style={[styles.skeletonBlock, { width: 210, height: 14, opacity }]}
        />
        <View style={styles.skeletonFilters}>
          {[68, 72, 82, 70].map((width, index) => (
            <Animated.View
              key={`${width}-${index}`}
              style={[styles.skeletonChip, { width, opacity }]}
            />
          ))}
        </View>
      </View>
      <View style={styles.skeletonList}>
        {[0, 1, 2, 3, 4].map((i) => (
          <View key={i} style={styles.skeletonCard}>
            <Animated.View
              style={[
                styles.skeletonBlock,
                { width: 46, height: 46, borderRadius: radius.md, opacity },
              ]}
            />
            <View style={styles.skeletonText}>
              <Animated.View style={[styles.skeletonBlock, { width: '60%', height: 14, opacity }]} />
              <Animated.View style={[styles.skeletonBlock, { width: '90%', height: 12, opacity }]} />
              <Animated.View style={[styles.skeletonBlock, { width: '30%', height: 10, opacity }]} />
            </View>
          </View>
        ))}
      </View>
    </SafeAreaView>
  );
}

export function NotificationsEmptyState({
  onBack,
  onRefresh,
  refreshing,
}: {
  onBack: () => void;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <StatusBar style="dark" />
      <NotificationsStateHeader onBack={onBack} />
      <ScrollView
        contentContainerStyle={styles.stateContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        <View style={styles.iconHalo}>
          <Ionicons name="home-outline" size={34} color={colors.primary} />
        </View>
        <Text style={styles.stateTitle}>No updates yet</Text>
        <Text style={styles.stateSubtitle}>
          Replies, property activity, and important updates will appear here.
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Refresh notifications"
          onPress={onRefresh}
          style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
        >
          <Ionicons name="refresh-outline" size={16} color={colors.primary} />
          <Text style={styles.secondaryButtonText}>Refresh</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

export function NotificationsErrorState({
  message,
  onBack,
  onRetry,
  retrying,
}: {
  message: string;
  onBack: () => void;
  onRetry: () => void;
  retrying: boolean;
}) {
  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <StatusBar style="dark" />
      <NotificationsStateHeader onBack={onBack} />
      <View style={styles.stateContent}>
        <View style={[styles.iconHalo, styles.iconHaloError]}>
          <Ionicons name="alert-circle-outline" size={36} color={colors.error} />
        </View>
        <Text style={styles.stateTitle}>We couldn't load your updates</Text>
        <Text style={styles.stateSubtitle}>{message}</Text>
        <Pressable
          accessibilityRole="button"
          disabled={retrying}
          onPress={onRetry}
          style={({ pressed }) => [
            styles.primaryButton,
            (pressed || retrying) && styles.pressed,
          ]}
        >
          {retrying ? (
            <ActivityIndicator size="small" color={colors.onPrimary} />
          ) : (
            <Text style={styles.primaryButtonText}>Try again</Text>
          )}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },

  stateContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  stateHeader: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  stateBackButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  stateHeaderTitle: {
    ...theme.fonts.titleLarge,
    color: colors.onBackground,
  },
  iconHalo: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outlineVariant,
    marginBottom: spacing.sm,
  },
  iconHaloError: {
    borderColor: colors.error,
  },
  stateTitle: {
    ...typography.body,
    fontSize: 18,
    fontWeight: '600',
    color: colors.onBackground,
    textAlign: 'center',
  },
  stateSubtitle: {
    ...typography.body,
    fontSize: 14,
    color: colors.secondary,
    textAlign: 'center',
    maxWidth: 320,
  },
  primaryButton: {
    minHeight: 44,
    minWidth: 160,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.md,
  },
  primaryButtonText: {
    ...theme.fonts.labelLarge,
    color: colors.onPrimary,
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outlineVariant,
  },
  secondaryButtonText: {
    ...theme.fonts.labelLarge,
    color: colors.primary,
  },
  pressed: {
    opacity: 0.75,
  },

  skeletonHeader: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.xs,
  },
  skeletonFilters: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  skeletonChip: {
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.outlineVariant,
  },
  skeletonList: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  skeletonCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outlineVariant,
  },
  skeletonText: {
    flex: 1,
    gap: 8,
  },
  skeletonBlock: {
    borderRadius: 4,
    backgroundColor: colors.outlineVariant,
  },
});