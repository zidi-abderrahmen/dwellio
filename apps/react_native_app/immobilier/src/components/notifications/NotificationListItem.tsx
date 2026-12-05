import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import type { Notification } from '../../types/notification';
import {
  formatRelativeTime,
  getNotificationRoute,
  iconForType,
} from '../../utils/notifications';
import { theme, spacing, radius, typography } from '../../theme';

const colors = theme.colors;

interface NotificationListItemProps {
  notification: Notification;
  onPress: (notification: Notification) => void;
}

function NotificationListItemBase({
  notification,
  onPress,
}: NotificationListItemProps) {
  const isUnread = !notification.is_read;
  const iconName = iconForType(notification.type);
  const time = formatRelativeTime(notification.created_at);
  const navigable = getNotificationRoute(notification) !== null;
  const category =
    notification.type === 'new_message'
      ? 'MESSAGE'
      : notification.type === 'favorite_added'
        ? 'PROPERTY'
        : 'UPDATE';
  const iconColor =
    notification.type === 'favorite_added'
      ? colors.success
      : notification.type === 'new_message'
        ? colors.primary
        : colors.secondary;
  const propertyTitle = notification.data.property_title?.trim();
  const disabled = !navigable && notification.is_read;

  return (
    <Pressable
      onPress={() => onPress(notification)}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      accessibilityLabel={[
        isUnread ? 'Unread' : 'Read',
        category.toLowerCase(),
        notification.title,
        propertyTitle,
        notification.body,
        time,
      ]
        .filter(Boolean)
        .join('. ')}
      accessibilityHint={
        navigable
          ? 'Opens the related conversation or property'
          : isUnread
            ? 'Marks this notification as read'
            : undefined
      }
      style={({ pressed }) => [
        styles.card,
        isUnread && styles.cardUnread,
        pressed && styles.cardPressed,
      ]}
    >
      <View style={styles.leading}>
        <View
          style={[
            styles.iconWrap,
            notification.type === 'favorite_added' && styles.propertyIconWrap,
          ]}
        >
          <Ionicons name={iconName} size={21} color={iconColor} />
        </View>
      </View>

      <View style={styles.content}>
        <View style={styles.metaRow}>
          <Text style={[styles.category, isUnread && styles.categoryUnread]}>
            {category}
          </Text>
          {time ? <Text style={styles.time}>{time}</Text> : null}
        </View>

        <Text
          style={[styles.title, isUnread && styles.titleUnread]}
          numberOfLines={2}
        >
          {notification.title}
        </Text>

        {propertyTitle ? (
          <View style={styles.propertyContext}>
            <Ionicons
              name="home-outline"
              size={13}
              color={colors.secondary}
              accessible={false}
            />
            <Text style={styles.propertyTitle} numberOfLines={1}>
              {propertyTitle}
            </Text>
          </View>
        ) : null}

        {notification.body ? (
          <Text style={styles.message} numberOfLines={2}>
            {notification.body}
          </Text>
        ) : null}
      </View>

      <View style={styles.trailing}>
        {isUnread ? (
          <View style={styles.unreadDot} accessible={false} />
        ) : navigable ? (
          <Ionicons
            name="chevron-forward"
            size={18}
            color={colors.secondary}
            accessible={false}
          />
        ) : null}
      </View>
    </Pressable>
  );
}

export const NotificationListItem = memo(NotificationListItemBase);

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    minHeight: 92,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outlineVariant,
  },
  cardUnread: {
    backgroundColor: colors.surfaceVariant,
    borderColor: colors.outline,
  },
  cardPressed: {
    opacity: 0.78,
  },
  leading: { paddingTop: 2 },
  iconWrap: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  propertyIconWrap: {
    backgroundColor: '#E8F2ED',
  },
  content: {
    flex: 1,
    gap: spacing.xs,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  title: {
    ...typography.body,
    color: colors.onBackground,
    fontSize: 15,
    lineHeight: 21,
  },
  titleUnread: {
    fontWeight: '700',
  },
  category: {
    ...typography.caption,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: colors.secondary,
  },
  categoryUnread: {
    color: colors.primary,
  },
  time: {
    ...typography.caption,
    color: colors.secondary,
    fontSize: 11,
  },
  propertyContext: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  propertyTitle: {
    ...typography.caption,
    flex: 1,
    color: colors.secondary,
  },
  message: {
    ...typography.body,
    fontSize: 13,
    color: colors.secondary,
    lineHeight: 18,
  },
  trailing: {
    minWidth: 18,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 2,
  },
  unreadDot: {
    width: 9,
    height: 9,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
});