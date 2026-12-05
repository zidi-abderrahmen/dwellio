import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ListRenderItemInfo,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { useAuthSession } from '../../context/AuthContext';
import { useChatConversation } from '../../hooks/useChatConversation';
import { buildChatListItems, type ChatListItem } from '../../lib/chatFormatters';
import { ChatHeader } from '../../components/chats/ChatHeader';
import { DateSeparator } from '../../components/chats/DateSeparator';
import { MessageBubble } from '../../components/chats/MessageBubble';
import { MessageInput } from '../../components/chats/MessageInput';
import { theme, spacing, radius, typography } from '../../theme';

const colors = theme.colors;
const LOAD_OLDER_THRESHOLD = 120;
const quickQuestions = [
  'Is this home still available?',
  'Can I arrange a viewing?',
  'Could you share more details?',
];

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuthSession();
  const userId = session?.user?.id ?? null;
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const chatId = !id || Array.isArray(id) ? undefined : id;

  const {
    chat,
    messages,
    loading,
    loadError,
    sending,
    sendError,
    hasMore,
    loadingOlder,
    sendMessage,
    retryMessage,
    loadOlder,
  } = useChatConversation(chatId, userId);

  const [draft, setDraft] = useState('');
  const flatListRef = useRef<FlatList<ChatListItem>>(null);
  const isAtBottomRef = useRef(true);
  const prevMessageCountRef = useRef(0);
  const initialScrollDoneRef = useRef(false);

  const listItems = useMemo(() => buildChatListItems(messages), [messages]);
  const lastItemKey = listItems.length > 0 ? listItems[listItems.length - 1].key : null;

  const counterpart = useMemo(() => {
    if (!chat || !userId) return null;
    return userId === chat.buyer_id ? chat.owner : chat.buyer;
  }, [chat, userId]);

  const displayName = counterpart?.full_name?.trim() || 'Conversation';
  const propertyTitle = chat?.properties?.title ?? 'Untitled property';
  const counterpartRole =
    chat && userId === chat.buyer_id ? 'Listing contact' : 'Buyer';

  // --------------------------------------------------
  // Navigation
  // --------------------------------------------------
  const handleBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/chats');
  }, [router]);

  const handlePressProperty = useCallback(() => {
    if (!chat) return;
    router.push({
      pathname: '/property/[id]',
      params: { id: chat.property_id },
    });
  }, [chat, router]);

  // --------------------------------------------------
  // Send
  // --------------------------------------------------
  const handleSend = useCallback(async () => {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    Keyboard.dismiss();
    try {
      await sendMessage(text);
    } catch {
      // Failed state is surfaced in the bubble; user can tap to retry.
    }
  }, [draft, sendMessage]);

  // --------------------------------------------------
  // Scroll management
  // --------------------------------------------------
  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } =
        event.nativeEvent;

      // At-bottom check (with small tolerance).
      isAtBottomRef.current =
        contentOffset.y + layoutMeasurement.height >=
        contentSize.height - 40;

      // Fetch older messages when scrolled near the top.
      if (
        contentOffset.y < LOAD_OLDER_THRESHOLD &&
        hasMore &&
        !loadingOlder &&
        messages.length > 0
      ) {
        void loadOlder();
      }
    },
    [hasMore, loadingOlder, loadOlder, messages.length],
  );

  const handleContentSizeChange = useCallback(() => {
    if (initialScrollDoneRef.current || messages.length === 0) return;
    initialScrollDoneRef.current = true;
    requestAnimationFrame(() => {
      flatListRef.current?.scrollToEnd({ animated: false });
    });
  }, [messages.length]);

  useEffect(() => {
    if (!initialScrollDoneRef.current) {
      prevMessageCountRef.current = messages.length;
      return;
    }

    const grew = messages.length > prevMessageCountRef.current;
    prevMessageCountRef.current = messages.length;

    if (grew && isAtBottomRef.current) {
      requestAnimationFrame(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      });
    }
  }, [messages.length]);

  // --------------------------------------------------
  // Item rendering
  // --------------------------------------------------
  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<ChatListItem>) => {
      if (item.type === 'date') {
        return <DateSeparator label={item.label} />;
      }
      return (
        <MessageBubble
          message={item.message}
          isOwn={item.message.sender_id === userId}
          onRetry={retryMessage}
        />
      );
    },
    [userId, retryMessage],
  );

  // --------------------------------------------------
  // State screens
  // --------------------------------------------------
  if (loading) {
    return (
      <SafeAreaView style={styles.stateScreen} edges={['top', 'bottom']}>
        <StatusBar style="dark" />
        <View style={styles.loadingAvatar} />
        <View style={styles.loadingLine} />
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.stateText}>Loading conversation…</Text>
      </SafeAreaView>
    );
  }

  if (loadError || !chat) {
    return (
      <SafeAreaView style={styles.stateScreen} edges={['top', 'bottom']}>
        <StatusBar style="dark" />
        <View style={styles.emptyIcon}>
          <Ionicons name="chatbubble-outline" size={27} color={colors.error} />
        </View>
        <Text style={styles.errorTitle}>We couldn’t open this conversation</Text>
        <Text style={styles.errorText}>
          {loadError ?? 'This conversation could not be found.'}
        </Text>
        <Pressable
          style={styles.primaryButton}
          onPress={handleBack}
          accessibilityRole="button"
        >
          <Text style={styles.primaryButtonText}>Back to messages</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  // --------------------------------------------------
  // Main
  // --------------------------------------------------
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar style="dark" />

      <ChatHeader
        displayName={displayName}
        counterpartRole={counterpartRole}
        propertyTitle={propertyTitle}
        avatarUrl={counterpart?.avatar_url ?? null}
        onBack={handleBack}
        onPressProperty={handlePressProperty}
      />

      {sendError ? (
        <View accessibilityRole="alert" style={styles.errorBanner}>
          <Ionicons name="alert-circle-outline" size={18} color={colors.error} />
          <Text style={styles.errorBannerText} numberOfLines={2}>
            {sendError}
          </Text>
        </View>
      ) : null}

      <FlatList
        ref={flatListRef}
        style={styles.list}
        data={listItems}
        keyExtractor={(item) => item.key}
        renderItem={renderItem}
        extraData={lastItemKey}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={80}
        onContentSizeChange={handleContentSizeChange}
        maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
        ListHeaderComponent={
          loadingOlder ? (
            <View style={styles.loadingOlder}>
              <ActivityIndicator size="small" color={colors.secondary} />
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIcon}>
              <Ionicons
                name="chatbubble-ellipses-outline"
                size={27}
                color={colors.primary}
              />
            </View>
            <Text style={styles.emptyTitle}>Start with a quick question</Text>
            <Text style={styles.emptyText}>
              Your message will stay connected to {propertyTitle}.
            </Text>
            {draft.trim().length === 0 ? (
              <View style={styles.quickQuestions}>
                {quickQuestions.map((question) => (
                  <Pressable
                    key={question}
                    accessibilityRole="button"
                    accessibilityLabel={`Use message: ${question}`}
                    onPress={() => setDraft(question)}
                    style={({ pressed }) => [
                      styles.quickQuestion,
                      pressed && styles.quickQuestionPressed,
                    ]}
                  >
                    <Text style={styles.quickQuestionText}>{question}</Text>
                    <Ionicons
                      name="arrow-up"
                      size={15}
                      color={colors.primary}
                    />
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        }
      />

      <MessageInput
        value={draft}
        onChangeText={setDraft}
        onSend={handleSend}
        sending={sending}
        bottomInset={Math.max(insets.bottom, spacing.xs)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },

  stateScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
    backgroundColor: colors.background,
  },
  loadingAvatar: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceVariant,
  },
  loadingLine: {
    width: 210,
    height: 14,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceVariant,
  },
  stateText: { ...typography.body, color: colors.secondary },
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
    paddingHorizontal: spacing.xl,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.full,
    marginTop: spacing.sm,
  },
  primaryButtonText: {
    ...theme.fonts.labelLarge,
    color: colors.onPrimary,
  },

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: '#FCEAE8',
  },
  errorBannerText: {
    ...typography.caption,
    color: colors.error,
    flex: 1,
    lineHeight: 18,
  },

  list: { flex: 1, backgroundColor: colors.background },
  listContent: {
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    flexGrow: 1,
  },

  loadingOlder: {
    paddingVertical: spacing.md,
    alignItems: 'center',
  },

  emptyContainer: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  emptyIcon: {
    width: 58,
    height: 58,
    marginBottom: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.secondaryContainer,
  },
  emptyTitle: {
    ...theme.fonts.titleLarge,
    color: colors.onBackground,
    textAlign: 'center',
  },
  emptyText: {
    ...typography.body,
    color: colors.secondary,
    textAlign: 'center',
    lineHeight: 21,
  },
  quickQuestions: {
    width: '100%',
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  quickQuestion: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  quickQuestionPressed: {
    opacity: 0.75,
  },
  quickQuestionText: {
    ...typography.body,
    flex: 1,
    color: colors.onSurface,
    fontSize: 13,
  },
});