import React, { useCallback, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';

import { theme, spacing, radius, typography } from '../../theme';
import { formatRelativeTime } from '../../lib/formatters';
import type { ChatWithRelations } from '../../types/chat';

const colors = theme.colors;
const EMPTY_PREVIEW = 'No messages yet — start the conversation';

interface Props {
  chat: ChatWithRelations;
  userId: string | null;
  onPress: (chatId: string) => void;
}

export const ConversationRow = React.memo(function ConversationRow({
  chat,
  userId,
  onPress,
}: Props) {
  const isBuyer = userId === chat.buyer_id;
  const participant = isBuyer ? chat.owner : chat.buyer;
  const displayName = participant?.full_name?.trim() || 'Unknown participant';
  const participantRole = isBuyer ? 'Listing owner' : 'Buyer';
  const propertyTitle = chat.properties?.title ?? 'Untitled property';
  const avatarUrl = participant?.avatar_url ?? null;
  const time = formatRelativeTime(chat.last_message_at);

  const lastMessage = chat.last_message;
  const unreadCount = chat.unread_count ?? 0;
  const hasUnread = unreadCount > 0;
  const isOwnLast = !!lastMessage && lastMessage.sender_id === userId;
  const previewFailed = !!lastMessage && lastMessage.status === 'failed';
  const isRead = isOwnLast && lastMessage?.is_read === true;

  const previewText = useMemo(() => {
    const content = lastMessage?.content?.trim();
    return content && content.length > 0 ? content : EMPTY_PREVIEW;
  }, [lastMessage]);

  const previewPrefix = isOwnLast && !previewFailed ? 'You: ' : '';

  const accessibilityLabel = useMemo(() => {
    const unreadBit = hasUnread
      ? `${unreadCount} unread message${unreadCount === 1 ? '' : 's'}. `
      : '';
    const lastBit = lastMessage
      ? `${isOwnLast ? 'You said: ' : 'Last message: '}${previewText}`
      : 'No messages yet.';
    return `Property conversation about ${propertyTitle} with ${displayName}, ${participantRole}. ${unreadBit}${lastBit}`;
  }, [
    displayName,
    hasUnread,
    isOwnLast,
    lastMessage,
    participantRole,
    previewText,
    propertyTitle,
    unreadCount,
  ]);

  const handlePress = useCallback(() => {
    onPress(chat.id);
  }, [onPress, chat.id]);

  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [
        styles.card,
        hasUnread && styles.cardUnread,
        pressed && styles.cardPressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint="Opens this property conversation"
    >
      <View style={styles.propertyHeader}>
        <View style={styles.propertyIcon}>
          <Ionicons name="home-outline" size={20} color={colors.primary} />
        </View>
        <View style={styles.propertyCopy}>
          <Text style={styles.propertyEyebrow}>PROPERTY</Text>
          <Text style={styles.propertyTitle} numberOfLines={1}>
            {propertyTitle}
          </Text>
        </View>
        {hasUnread ? (
          <View style={styles.unreadBadge}>
            <Text style={styles.unreadBadgeText}>
              {unreadCount > 99 ? '99+' : unreadCount}
            </Text>
          </View>
        ) : (
          <Ionicons
            name="chevron-forward"
            size={18}
            color={colors.secondary}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
        )}
      </View>

      <View style={styles.divider} />

      <View style={styles.conversationRow}>
        <View style={styles.avatarContainer}>
          {avatarUrl ? (
            <Image
              source={{ uri: avatarUrl }}
              style={styles.avatar}
              contentFit="cover"
              transition={200}
              alt={`${displayName} avatar`}
            />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Ionicons name="person-outline" size={21} color={colors.secondary} />
            </View>
          )}
        </View>

        <View style={styles.body}>
          <View style={styles.nameAndTime}>
            <Text
              style={[
                styles.participantName,
                hasUnread && styles.participantNameUnread,
              ]}
              numberOfLines={1}
            >
              {displayName}
            </Text>
            {time ? (
              <Text style={[styles.time, hasUnread && styles.timeUnread]}>
                {time}
              </Text>
            ) : null}
          </View>

          <Text style={styles.participantRole} numberOfLines={1}>
            {participantRole}
          </Text>

          <View style={styles.previewRow}>
            <Text
              style={[
                styles.preview,
                hasUnread && styles.previewUnread,
                previewFailed && styles.previewFailed,
                !lastMessage && styles.previewEmpty,
              ]}
              numberOfLines={2}
            >
              {previewFailed
                ? 'Message failed to send'
                : `${previewPrefix}${previewText}`}
            </Text>

            {isOwnLast && !previewFailed ? (
              <Ionicons
                name={isRead ? 'checkmark-done' : 'checkmark'}
                size={15}
                color={isRead ? colors.primary : colors.secondary}
                style={styles.readIcon}
                accessibilityElementsHidden
                importantForAccessibility="no"
              />
            ) : null}
          </View>
        </View>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surface,
  },
  cardUnread: {
    borderColor: colors.outline,
  },
  cardPressed: {
    backgroundColor: colors.surfaceVariant,
  },

  propertyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  propertyIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.surfaceVariant,
  },
  propertyCopy: { flex: 1, gap: 2 },
  propertyEyebrow: {
    ...theme.fonts.labelSmall,
    color: colors.secondary,
    letterSpacing: 1,
  },
  propertyTitle: {
    ...theme.fonts.labelLarge,
    color: colors.onBackground,
  },
  unreadBadge: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  unreadBadgeText: {
    ...typography.caption,
    color: colors.onPrimary,
    fontWeight: '700',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.outlineVariant,
    marginVertical: spacing.md,
  },

  conversationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatarContainer: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.surfaceVariant,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
  },
  avatarPlaceholder: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.surfaceVariant,
  },

  body: { flex: 1, gap: 2 },
  nameAndTime: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  participantName: {
    ...theme.fonts.titleMedium,
    color: colors.onBackground,
    flex: 1,
  },
  participantNameUnread: { fontWeight: '700' },
  time: { ...typography.caption, color: colors.secondary },
  timeUnread: { color: colors.primary, fontWeight: '600' },
  participantRole: {
    ...typography.caption,
    color: colors.secondary,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  preview: {
    ...typography.body,
    color: colors.onSurfaceVariant,
    flex: 1,
  },
  previewUnread: {
    color: colors.onBackground,
    fontWeight: '600',
  },
  previewFailed: {
    color: colors.error,
    fontStyle: 'italic',
  },
  previewEmpty: {
    color: colors.primary,
  },
  readIcon: { marginLeft: 2 },
});
