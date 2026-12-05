import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  View,
  type SectionListRenderItemInfo,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

import { useNotifications } from '../context/NotificationContext';
import type { Notification } from '../types/notification';
import {
  filterNotifications,
  getNotificationRoute,
  groupNotificationsByDate,
  type NotificationFilter,
  type NotificationSection,
} from '../utils/notifications';
import { NotificationListItem } from '../components/notifications/NotificationListItem';
import {
  NotificationsEmptyState,
  NotificationsErrorState,
  NotificationsSkeleton,
} from '../components/notifications/NotificationsStates';
import { theme, spacing, radius, typography } from '../theme';

const colors = theme.colors;

const ItemSeparator = () => <View style={styles.separator} />;
const filters: Array<{ label: string; value: NotificationFilter }> = [
  { label: 'All', value: 'all' },
  { label: 'Unread', value: 'unread' },
  { label: 'Messages', value: 'messages' },
  { label: 'Property', value: 'property' },
];

export default function NotificationsScreen() {
  const {
    notifications,
    unreadCount,
    loading,
    error,
    markAsRead,
    markAllAsRead,
    refresh,
    clearError,
  } = useNotifications();
  const router = useRouter();

  const [refreshing, setRefreshing] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [activeFilter, setActiveFilter] = useState<NotificationFilter>('all');

  const visibleNotifications = useMemo(
    () => filterNotifications(notifications, activeFilter),
    [activeFilter, notifications],
  );
  const sections = useMemo(
    () => groupNotificationsByDate(visibleNotifications),
    [visibleNotifications],
  );

  const handlePress = useCallback(
    async (notification: Notification) => {
      if (!notification.is_read) {
        try {
          await markAsRead(notification.id);
        } catch {
          /* Non-blocking: still navigate if the read flag fails. */
        }
      }

      const route = getNotificationRoute(notification);
      if (route) {
        router.push(route as never);
      }
    },
    [markAsRead, router],
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }, [refresh]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/index' as never);
  }, [router]);

  const handleMarkAll = useCallback(async () => {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    try {
      await markAllAsRead();
    } catch (err) {
      Alert.alert(
        'Could not mark all as read',
        err instanceof Error ? err.message : 'Please try again.',
      );
    } finally {
      setMarkingAll(false);
    }
  }, [markAllAsRead, markingAll, unreadCount]);

  const renderItem = useCallback(
    ({ item }: SectionListRenderItemInfo<Notification, NotificationSection>) => (
      <NotificationListItem notification={item} onPress={handlePress} />
    ),
    [handlePress],
  );

  // -------------------- states --------------------

  if (loading && notifications.length === 0) {
    return <NotificationsSkeleton onBack={handleBack} />;
  }

  if (error && notifications.length === 0) {
    return (
      <NotificationsErrorState
        message={error}
        onBack={handleBack}
        onRetry={() => void handleRefresh()}
        retrying={refreshing}
      />
    );
  }

  if (notifications.length === 0) {
    return (
      <NotificationsEmptyState
        onBack={handleBack}
        onRefresh={() => void handleRefresh()}
        refreshing={refreshing}
      />
    );
  }

  // -------------------- list --------------------

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to property discovery"
            onPress={handleBack}
            style={({ pressed }) => [
              styles.headerIconButton,
              pressed && styles.markAllButtonPressed,
            ]}
          >
            <Ionicons name="arrow-back" size={22} color={colors.onSurface} />
          </Pressable>
          <Text style={styles.headerTitle}>Notifications</Text>
          {unreadCount > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mark all notifications as read"
              accessibilityState={{ disabled: markingAll }}
              disabled={markingAll}
              onPress={() => void handleMarkAll()}
              style={({ pressed }) => [
                styles.markAllButton,
                (pressed || markingAll) && styles.markAllButtonPressed,
              ]}
            >
              {markingAll ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <>
                  <Ionicons
                    name="checkmark-done-outline"
                    size={18}
                    color={colors.primary}
                  />
                  <Text style={styles.markAllText}>Mark read</Text>
                </>
              )}
            </Pressable>
          ) : null}
        </View>
        <Text style={styles.headerSubtitle} numberOfLines={1}>
          {unreadCount > 0
            ? `${unreadCount} unread · Messages and property activity`
            : 'Messages and property activity, all in one place'}
        </Text>
      </View>

      <ScrollView
        horizontal
        style={styles.filterScroll}
        contentContainerStyle={styles.filterList}
        showsHorizontalScrollIndicator={false}
        accessibilityLabel="Filter notifications"
      >
        {filters.map((filter) => {
          const selected = activeFilter === filter.value;
          const count = filter.value === 'unread' ? unreadCount : undefined;
          return (
            <Pressable
              key={filter.value}
              accessibilityRole="button"
              accessibilityLabel={
                count === undefined
                  ? `${filter.label} notifications`
                  : `${filter.label} notifications, ${count}`
              }
              accessibilityState={{ selected }}
              hitSlop={{ top: 4, bottom: 4 }}
              onPress={() => setActiveFilter(filter.value)}
              style={({ pressed }) => [
                styles.filterTouchArea,
                pressed && styles.filterChipPressed,
              ]}
            >
              <View
                style={[
                  styles.filterChip,
                  selected && styles.filterChipSelected,
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    selected && styles.filterTextSelected,
                  ]}
                >
                  {filter.label}
                </Text>
                {count !== undefined && count > 0 ? (
                  <Text
                    style={[
                      styles.filterCount,
                      selected && styles.filterCountSelected,
                    ]}
                  >
                    {count}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      {error ? (
        <View style={styles.inlineError}>
          <Ionicons name="alert-circle-outline" size={16} color={colors.error} />
          <Text style={styles.inlineErrorText} numberOfLines={2}>
            {error}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss error"
            hitSlop={8}
            onPress={clearError}
          >
            <Ionicons name="close" size={16} color={colors.error} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retry loading notifications"
            hitSlop={8}
            onPress={() => void handleRefresh()}
          >
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : null}

      {visibleNotifications.length === 0 ? (
        <View style={styles.filteredEmpty}>
          <View style={styles.filteredEmptyIcon}>
            <Ionicons
              name={activeFilter === 'messages' ? 'chatbubble-outline' : 'home-outline'}
              size={25}
              color={colors.primary}
            />
          </View>
          <Text style={styles.filteredEmptyTitle}>
            {activeFilter === 'unread'
              ? 'You’re all caught up'
              : 'No updates in this filter'}
          </Text>
          <Text style={styles.filteredEmptyText}>
            {activeFilter === 'unread'
              ? 'New messages and property activity will appear here.'
              : 'Try another category to see more activity.'}
          </Text>
          {activeFilter !== 'all' ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setActiveFilter('all')}
              style={({ pressed }) => [
                styles.showAllButton,
                pressed && styles.markAllButtonPressed,
              ]}
            >
              <Text style={styles.showAllText}>Show all notifications</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <SectionList
          style={styles.list}
          sections={sections}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          renderSectionHeader={({ section }) => (
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{section.title}</Text>
              <View style={styles.sectionRule} />
            </View>
          )}
          stickySectionHeadersEnabled={false}
          ItemSeparatorComponent={ItemSeparator}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void handleRefresh()}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: 0,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  headerIconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  headerTitle: {
    ...theme.fonts.titleLarge,
    flex: 1,
    color: colors.onBackground,
  },
  headerSubtitle: {
    ...typography.caption,
    color: colors.secondary,
    marginTop: 0,
    lineHeight: 18,
    marginLeft: 44 + spacing.md,
  },
  markAllButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surface,
  },
  markAllText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '700',
  },
  markAllButtonPressed: {
    opacity: 0.7,
  },

  filterList: {
    height: 30,
    paddingHorizontal: spacing.lg,
    paddingVertical: 0,
    alignItems: 'center',
    gap: spacing.sm,
  },
  filterScroll: {
    height: 30,
    flexGrow: 0,
    flexShrink: 0,
  },
  filterTouchArea: {
    height: 30,
    justifyContent: 'center',
  },
  filterChip: {
    height: 30,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surface,
  },
  filterChipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  filterChipPressed: {
    opacity: 0.78,
  },
  filterText: {
    ...theme.fonts.labelLarge,
    color: colors.onSurface,
  },
  filterTextSelected: {
    color: colors.onPrimary,
  },
  filterCount: {
    ...typography.caption,
    minWidth: 18,
    textAlign: 'center',
    color: colors.secondary,
    fontWeight: '700',
  },
  filterCountSelected: {
    color: colors.onPrimary,
  },

  inlineError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.error,
  },
  inlineErrorText: {
    flex: 1,
    ...typography.caption,
    color: colors.error,
  },
  retryText: {
    ...theme.fonts.labelLarge,
    color: colors.error,
  },

  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    flexGrow: 1,
  },
  list: {
    flex: 1,
  },
  separator: {
    height: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: 0,
    paddingBottom: spacing.xs,
  },
  sectionTitle: {
    ...typography.caption,
    fontWeight: '700',
    color: colors.secondary,
  },
  sectionRule: {
    height: StyleSheet.hairlineWidth,
    flex: 1,
    backgroundColor: colors.outlineVariant,
  },
  filteredEmpty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  filteredEmptyIcon: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceVariant,
  },
  filteredEmptyTitle: {
    ...theme.fonts.titleMedium,
    color: colors.onBackground,
    textAlign: 'center',
  },
  filteredEmptyText: {
    ...typography.body,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  showAllButton: {
    minHeight: 44,
    marginTop: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  showAllText: {
    ...theme.fonts.labelLarge,
    color: colors.onPrimary,
  },
});