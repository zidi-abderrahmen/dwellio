// Runtime validation coverage for notification feed filters.
import { describe, expect, it } from 'vitest';

import type { Notification } from '../types/notification';
import { filterNotifications } from './notifications';

function createNotification(
  id: string,
  type: Notification['type'],
  isRead: boolean,
): Notification {
  return {
    id,
    user_id: 'user-1',
    type,
    title: id,
    body: null,
    data: {},
    is_read: isRead,
    created_at: '2026-12-05T12:00:00.000Z',
  };
}

describe('notification feed filters', () => {
  const notifications = [
    createNotification('unread-message', 'new_message', false),
    createNotification('read-message', 'new_message', true),
    createNotification('property-activity', 'favorite_added', false),
    createNotification('system-update', 'system', false),
  ];

  it('shows unread notifications without excluding other event types', () => {
    expect(
      filterNotifications(notifications, 'unread').map(({ id }) => id),
    ).toEqual(['unread-message', 'property-activity', 'system-update']);
  });

  it('keeps message and property categories distinct', () => {
    expect(
      filterNotifications(notifications, 'messages').map(({ id }) => id),
    ).toEqual(['unread-message', 'read-message']);
    expect(
      filterNotifications(notifications, 'property').map(({ id }) => id),
    ).toEqual(['property-activity']);
  });
});
