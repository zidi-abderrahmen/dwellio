import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';

import { theme, spacing, radius, typography } from '../../theme';

const colors = theme.colors;

interface Props {
  displayName: string;
  counterpartRole: string;
  propertyTitle: string;
  avatarUrl: string | null;
  onBack: () => void;
  onPressProperty: () => void;
}

export function ChatHeader({
  displayName,
  counterpartRole,
  propertyTitle,
  avatarUrl,
  onBack,
  onPressProperty,
}: Props) {
  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <Pressable
          onPress={onBack}
          style={styles.iconButton}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={22} color={colors.onSurface} />
        </Pressable>

        <View style={styles.center}>
          {avatarUrl ? (
            <Image
              source={{ uri: avatarUrl }}
              style={styles.avatar}
              contentFit="cover"
              transition={150}
              alt={`${displayName} profile photo`}
            />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Ionicons name="person-outline" size={18} color={colors.secondary} />
            </View>
          )}

          <View style={styles.textBlock}>
            <Text style={styles.name} numberOfLines={1}>
              {displayName}
            </Text>
            <Text style={styles.role} numberOfLines={1}>
              {counterpartRole}
            </Text>
          </View>
        </View>

        <View style={styles.headerSpacer} />
      </View>

      <Pressable
        onPress={onPressProperty}
        accessibilityRole="button"
        accessibilityLabel={`Open listing: ${propertyTitle}`}
        style={({ pressed }) => [
          styles.propertyCard,
          pressed && styles.propertyCardPressed,
        ]}
      >
        <View style={styles.propertyIcon}>
          <Ionicons name="home-outline" size={19} color={colors.primary} />
        </View>
        <View style={styles.propertyText}>
          <Text style={styles.propertyEyebrow}>PROPERTY CONVERSATION</Text>
          <Text style={styles.property} numberOfLines={1}>
            {propertyTitle}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.secondary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.md,
    gap: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.outlineVariant,
    backgroundColor: colors.surface,
  },
  topRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.sm,
  },
  avatar: { width: 40, height: 40, borderRadius: radius.full },
  avatarPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceVariant,
  },
  textBlock: { flex: 1 },
  name: {
    ...theme.fonts.titleMedium,
    color: colors.onBackground,
    fontWeight: '700',
  },
  role: {
    ...typography.caption,
    color: colors.secondary,
    marginTop: 1,
  },
  headerSpacer: {
    width: 44,
    height: 44,
  },
  propertyCard: {
    minHeight: 58,
    paddingHorizontal: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceVariant,
  },
  propertyCardPressed: {
    opacity: 0.78,
  },
  propertyIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
  },
  propertyText: {
    flex: 1,
    gap: 2,
  },
  propertyEyebrow: {
    ...typography.caption,
    color: colors.secondary,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  property: {
    ...theme.fonts.bodyMedium,
    color: colors.onSurface,
    fontWeight: '600',
  },
});