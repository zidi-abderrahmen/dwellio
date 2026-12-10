import { supabase } from '../lib/supabase';
import type {
  Chat,
  ChatParticipant,
  ChatPropertyPreview,
  ChatWithRelations,
  Message,
} from '../types/chat';
import { getPublicProfilesByIds } from './publicProfileService';

export class ChatServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ChatServiceError';
    Object.setPrototypeOf(this, ChatServiceError.prototype);
  }
}

async function getCurrentUserId(): Promise<string> {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error) {
    throw new ChatServiceError(
      `Failed to verify the current user: ${error.message}`,
    );
  }

  if (!user) {
    throw new ChatServiceError('You must be signed in to continue.');
  }

  return user.id;
}

export const chatService = {
  /** Load the current user's conversations (buyer or owner). */
  async getChatsForCurrentUser(): Promise<ChatWithRelations[]> {
    const userId = await getCurrentUserId();

    const { data: chatsData, error } = await supabase
      .from('chats')
      .select(`
        *,
        properties(title)
      `)
      .or(`buyer_id.eq.${userId},owner_id.eq.${userId}`)
      .order('last_message_at', { ascending: false });

    if (error) {
      throw new ChatServiceError(`Unable to load conversations: ${error.message}`);
    }

    type ChatRow = Chat & { properties: ChatPropertyPreview | null };
    const chats = (chatsData ?? []) as ChatRow[];
    if (chats.length === 0) return [];

    const participantProfiles = await getPublicProfilesByIds(
      chats.flatMap((chat) => [chat.buyer_id, chat.owner_id]),
    );

    const toParticipant = (id: string): ChatParticipant | null => {
      const profile = participantProfiles.get(id);
      return profile
        ? { full_name: profile.full_name, avatar_url: profile.avatar_url }
        : null;
    };

    // One batched query for all messages across the user's chats.
    const chatIds = chats.map((c) => c.id);

    const { data: messagesData, error: messagesError } = await supabase
      .from('messages')
      .select('id, chat_id, sender_id, content, is_read, created_at')
      .in('chat_id', chatIds)
      .order('created_at', { ascending: false });

    if (messagesError) {
      throw new ChatServiceError(`Unable to load messages: ${messagesError.message}`);
    }

    const lastByChat = new Map<string, Message>();
    const unreadByChat = new Map<string, number>();

    for (const msg of (messagesData ?? []) as Message[]) {
      if (!lastByChat.has(msg.chat_id)) {
        lastByChat.set(msg.chat_id, msg);
      }
      if (msg.sender_id !== userId && !msg.is_read) {
        unreadByChat.set(msg.chat_id, (unreadByChat.get(msg.chat_id) ?? 0) + 1);
      }
    }

    return chats.map((chat) => ({
      ...chat,
      buyer: toParticipant(chat.buyer_id),
      owner: toParticipant(chat.owner_id),
      last_message: lastByChat.get(chat.id) ?? null,
      unread_count: unreadByChat.get(chat.id) ?? 0,
    }));
  },

  /** Load a single conversation with the current user's access. */
  async getChatById(chatId: string): Promise<ChatWithRelations | null> {
    const { data, error } = await supabase
      .from('chats')
      .select(
        `
        *,
        properties(title)
      `,
      )
      .eq('id', chatId)
      .maybeSingle();

    if (error) {
      throw new ChatServiceError(
        `Unable to load the conversation: ${error.message}`,
      );
    }

    if (!data) return null;

    const chat = data as Chat & { properties: ChatPropertyPreview | null };
    const participantProfiles = await getPublicProfilesByIds([
      chat.buyer_id,
      chat.owner_id,
    ]);

    const toParticipant = (id: string): ChatParticipant | null => {
      const profile = participantProfiles.get(id);
      return profile
        ? { full_name: profile.full_name, avatar_url: profile.avatar_url }
        : null;
    };

    return {
      ...chat,
      buyer: toParticipant(chat.buyer_id),
      owner: toParticipant(chat.owner_id),
      last_message: null,
      unread_count: 0,
    };
  },

  /** Open (or create) the buyer↔owner conversation for a property. */
  async getOrCreateChat(propertyId: string, ownerId: string): Promise<string> {
    const userId = await getCurrentUserId();
    const normalizedPropertyId = propertyId.trim();
    const normalizedOwnerId = ownerId.trim();

    if (!normalizedPropertyId) {
      throw new ChatServiceError('A valid property ID is required.');
    }
    if (!normalizedOwnerId) {
      throw new ChatServiceError('A valid owner ID is required.');
    }
    if (normalizedOwnerId === userId) {
      throw new ChatServiceError(
        'You cannot start a conversation with your own listing.',
      );
    }

    const { data: existing, error } = await supabase
      .from('chats')
      .select('id')
      .eq('property_id', normalizedPropertyId)
      .eq('buyer_id', userId)
      .maybeSingle();

    if (error) {
      throw new ChatServiceError(
        `Unable to find the conversation: ${error.message}`,
      );
    }
    if (existing) return existing.id;

    const { data, error: insertError } = await supabase
      .from('chats')
      .insert({
        property_id: normalizedPropertyId,
        buyer_id: userId,
        owner_id: normalizedOwnerId,
      })
      .select('id')
      .single();

    if (insertError) {
      // Concurrent creation race — reuse the existing chat.
      if (insertError.code === '23505') {
        const { data: recovered, error: recoverError } = await supabase
          .from('chats')
          .select('id')
          .eq('property_id', normalizedPropertyId)
          .eq('buyer_id', userId)
          .maybeSingle();

        if (!recoverError && recovered) return recovered.id;
      }
      throw new ChatServiceError(
        `Unable to create the conversation: ${insertError.message}`,
      );
    }

    if (!data) throw new ChatServiceError('The conversation could not be created.');
    return data.id;
  },
};