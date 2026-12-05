// Runtime validation coverage for chronological chat message presentation.
import { describe, expect, it } from 'vitest';

import { buildChatListItems } from './chatFormatters';
import type { Message } from '../types/chat';

function createMessage(
  id: string,
  createdAt: string,
  overrides: Partial<Message> = {},
): Message {
  return {
    id,
    chat_id: 'chat-1',
    sender_id: 'buyer-1',
    content: `Message ${id}`,
    is_read: false,
    created_at: createdAt,
    ...overrides,
  };
}

describe('chat message list formatting', () => {
  it('places a single date divider before messages from the same day', () => {
    const now = new Date();
    const first = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      9,
    ).toISOString();
    const second = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      10,
    ).toISOString();

    const items = buildChatListItems([
      createMessage('message-1', first),
      createMessage('message-2', second),
    ]);

    expect(items.map((item) => item.type)).toEqual([
      'date',
      'message',
      'message',
    ]);
    expect(items[0]).toMatchObject({ label: 'Today' });
    expect(items[1]).toMatchObject({ key: 'message-1' });
    expect(items[2]).toMatchObject({ key: 'message-2' });
  });

  it('uses the optimistic temporary id as the message list key', () => {
    const message = createMessage(new Date().toISOString(), new Date().toISOString(), {
      tempId: 'optimistic-message-1',
    });

    expect(buildChatListItems([message])[1]).toMatchObject({
      type: 'message',
      key: 'optimistic-message-1',
    });
  });

  it('keeps a message with an invalid timestamp without adding a date divider', () => {
    const items = buildChatListItems(
      [createMessage('message-1', 'invalid-date')],
    );

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      type: 'message',
      key: 'message-1',
    });
  });
});
