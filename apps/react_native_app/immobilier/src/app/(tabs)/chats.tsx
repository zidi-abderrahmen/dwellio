import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ListRenderItemInfo,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';

import { useAuthSession } from '../../context/AuthContext';
import { chatService } from '../../services/chatService';
import { ConversationRow } from '../../components/chats/ConversationRow';
import { theme, spacing, radius, typography } from '../../theme';
import type { ChatWithRelations } from '../../types/chat';

const colors = theme.colors;

export default function ChatsScreen() {
  const { session } = useAuthSession();
  const userId = session?.user?.id ?? null;
  const router = useRouter();

  const [chats, setChats] = useState<ChatWithRelations[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'unread'>('all');

  const isMounted = useRef(false);
  const requestId = useRef(0);

  const loadChats = useCallback(
    async (opts?: { refresh?: boolean }) => {
      if (!userId) {
        setLoading(false);
        return;
      }

      const currentRequestId = ++requestId.current;

      if (opts?.refresh) setRefreshing(true);
      else setLoading(true);
      setLoadError(null);

      try {
        const data = await chatService.getChatsForCurrentUser();

        if (isMounted.current && requestId.current === currentRequestId) {
          setChats(data);
        }
      } catch (error) {
        if (isMounted.current && requestId.current === currentRequestId) {
          console.error('Failed to load conversations:', error);
          setLoadError(
            error instanceof Error
              ? error.message
              : 'Unable to load your conversations. Please try again.',
          );
        }
      } finally {
        if (isMounted.current && requestId.current === currentRequestId) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [userId],
  );

  useFocusEffect(
    useCallback(() => {
      isMounted.current = true;
      void loadChats();

      return () => {
        isMounted.current = false;
        requestId.current += 1;
      };
    }, [loadChats]),
  );

  const unreadConversationCount = useMemo(
    () => chats.filter((chat) => chat.unread_count > 0).length,
    [chats],
  );

  const filteredChats = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return chats.filter((chat) => {
      if (activeFilter === 'unread' && chat.unread_count === 0) return false;
      if (!q) return true;

      const isBuyer = userId === chat.buyer_id;
      const participant = isBuyer ? chat.owner : chat.buyer;
      const searchableFields = [
        participant?.full_name,
        chat.properties?.title,
        chat.last_message?.content,
      ];
      return searchableFields.some((value) =>
        value?.toLocaleLowerCase().includes(q),
      );
    });
  }, [activeFilter, chats, query, userId]);

  const handleChatPress = useCallback(
    (chatId: string) => {
      router.push({ pathname: '/chat/[id]', params: { id: chatId } });
    },
    [router],
  );

  const renderChat = useCallback(
    ({ item }: ListRenderItemInfo<ChatWithRelations>) => (
      <ConversationRow
        chat={item}
        userId={userId}
        onPress={handleChatPress}
      />
    ),
    [userId, handleChatPress],
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.headerTitle}>Inbox</Text>
          <Text style={styles.headerSubtitle}>
            Conversations about the homes you love
          </Text>
        </View>
        {unreadConversationCount > 0 ? (
          <View
            style={styles.unreadSummary}
            accessibilityLabel={`${unreadConversationCount} conversations with unread messages`}
          >
            <View style={styles.unreadSummaryDot} />
            <Text style={styles.unreadSummaryText}>
              {unreadConversationCount} unread
            </Text>
          </View>
        ) : null}
      </View>

      {loading ? (
        <View style={styles.stateContainer} accessibilityRole="progressbar">
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.stateText}>Loading conversations…</Text>
        </View>
      ) : loadError ? (
        <View style={styles.stateContainer}>
          <View style={styles.stateIcon}>
            <Ionicons
              name="cloud-offline-outline"
              size={28}
              color={colors.error}
            />
          </View>
          <Text style={styles.stateTitle}>Your inbox didn’t load</Text>
          <Text style={styles.stateText}>{loadError}</Text>
          <Pressable
            style={styles.primaryButton}
            onPress={() => void loadChats()}
            accessibilityRole="button"
          >
            <Text style={styles.primaryButtonText}>Try again</Text>
          </Pressable>
        </View>
      ) : chats.length === 0 ? (
        <View style={styles.stateContainer}>
          <View style={styles.emptyIllustration}>
            <Ionicons
              name="home-outline"
              size={38}
              color={colors.primary}
            />
            <View style={styles.emptyChatIcon}>
              <Ionicons
                name="chatbubble-ellipses"
                size={18}
                color={colors.onPrimary}
              />
            </View>
          </View>
          <Text style={styles.stateTitle}>A great home starts with a chat</Text>
          <Text style={styles.stateText}>
            Ask about a property or arrange a viewing. Your conversations will
            be kept together here.
          </Text>
          <Pressable
            style={styles.primaryButton}
            onPress={() => router.push('/')}
            accessibilityRole="button"
          >
            <Text style={styles.primaryButtonText}>Explore homes</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.searchContainer}>
            <Ionicons
              name="search-outline"
              size={20}
              color={colors.secondary}
            />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search people, homes, latest messages"
              placeholderTextColor={colors.placeholder}
              style={styles.searchInput}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
              onSubmitEditing={Keyboard.dismiss}
              accessibilityLabel="Search conversations by person, property, or latest message"
            />
            {query.length > 0 ? (
              <Pressable
                onPress={() => setQuery('')}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                style={styles.clearSearchButton}
              >
                <Ionicons
                  name="close-circle"
                  size={20}
                  color={colors.secondary}
                />
              </Pressable>
            ) : null}
          </View>

          <View style={styles.filterRow} accessibilityLabel="Inbox filters">
            <InboxFilterChip
              label="All"
              count={chats.length}
              selected={activeFilter === 'all'}
              onPress={() => setActiveFilter('all')}
            />
            <InboxFilterChip
              label="Unread"
              count={unreadConversationCount}
              selected={activeFilter === 'unread'}
              onPress={() => setActiveFilter('unread')}
            />
          </View>

          <FlatList
            data={filteredChats}
            keyExtractor={(item) => item.id}
            renderItem={renderChat}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.listContent,
              filteredChats.length === 0 && styles.emptyListContent,
            ]}
            initialNumToRender={12}
            windowSize={7}
            removeClippedSubviews
            ListEmptyComponent={
              <View style={styles.emptySearch}>
                <View style={styles.stateIcon}>
                  <Ionicons
                    name="search-outline"
                    size={24}
                    color={colors.secondary}
                  />
                </View>
                <Text style={styles.stateTitle}>
                  {activeFilter === 'unread' && query.trim().length === 0
                    ? 'You’re all caught up'
                    : 'No conversations found'}
                </Text>
                <Text style={styles.stateText}>
                  {activeFilter === 'unread' && query.trim().length === 0
                    ? 'New messages will appear here.'
                    : 'Try another search or view all conversations.'}
                </Text>
                {activeFilter === 'unread' || query.length > 0 ? (
                  <Pressable
                    onPress={() => {
                      setActiveFilter('all');
                      setQuery('');
                    }}
                    accessibilityRole="button"
                    style={styles.secondaryButton}
                  >
                    <Text style={styles.secondaryButtonText}>
                      Show all conversations
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            }
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => void loadChats({ refresh: true })}
                tintColor={colors.primary}
                colors={[colors.primary]}
              />
            }
          />
        </>
      )}
    </SafeAreaView>
  );
}

type InboxFilterChipProps = {
  label: string;
  count: number;
  selected: boolean;
  onPress: () => void;
};

function InboxFilterChip({
  label,
  count,
  selected,
  onPress,
}: InboxFilterChipProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${label}, ${count} ${count === 1 ? 'conversation' : 'conversations'}`}
      style={[styles.filterChip, selected && styles.filterChipSelected]}
    >
      <Text style={[styles.filterChipText, selected && styles.filterChipTextSelected]}>
        {label}
      </Text>
      <Text
        style={[styles.filterCount, selected && styles.filterCountSelected]}
        accessibilityElementsHidden
        importantForAccessibility="no"
      >
        {count}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  headerCopy: { flex: 1 },
  headerTitle: { ...theme.fonts.headlineMedium, color: colors.onBackground },
  headerSubtitle: {
    ...typography.caption,
    color: colors.secondary,
    marginTop: spacing.xs,
  },
  unreadSummary: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  unreadSummaryDot: {
    width: 7,
    height: 7,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  unreadSummaryText: {
    ...theme.fonts.labelSmall,
    color: colors.primary,
  },

  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    paddingHorizontal: spacing.md,
    minHeight: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  searchInput: {
    flex: 1,
    ...typography.body,
    color: colors.onBackground,
    minHeight: 50,
    paddingVertical: spacing.xs,
  },
  clearSearchButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },

  filterRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  filterChip: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  filterChipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterChipText: {
    ...theme.fonts.labelMedium,
    color: colors.onBackground,
  },
  filterChipTextSelected: { color: colors.onPrimary },
  filterCount: {
    ...theme.fonts.labelSmall,
    color: colors.secondary,
  },
  filterCountSelected: { color: colors.onPrimary },

  listContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  emptyListContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },

  stateContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xxl,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  stateIcon: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.surfaceVariant,
  },
  emptyIllustration: {
    width: 112,
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.surfaceVariant,
  },
  emptyChatIcon: {
    position: 'absolute',
    right: 3,
    bottom: 3,
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    borderWidth: 3,
    borderColor: colors.background,
  },
  stateTitle: {
    ...theme.fonts.titleLarge,
    color: colors.onBackground,
    textAlign: 'center',
  },
  stateText: {
    ...typography.body,
    color: colors.secondary,
    textAlign: 'center',
  },
  emptySearch: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    gap: spacing.md,
  },

  primaryButton: {
    minHeight: 48,
    paddingHorizontal: spacing.xl,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    marginTop: spacing.sm,
  },
  primaryButtonText: {
    ...theme.fonts.labelLarge,
    color: colors.onPrimary,
  },
  secondaryButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  secondaryButtonText: {
    ...theme.fonts.labelLarge,
    color: colors.primary,
  },
});