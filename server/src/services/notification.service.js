import * as notifications from '../repositories/notification.repository.js';

// docs/api/06-results-notifications.md (T049): list the token's own notifications and mark every
// own unread notification read. Creating a notification belongs to T056's publication.
export async function listMyNotifications(accountId, { unreadOnly } = {}) {
  const [items, unreadCount] = await Promise.all([
    notifications.listByAccount(accountId, unreadOnly === 'true'),
    notifications.countUnread(accountId),
  ]);
  return { items, unreadCount };
}

export async function markMyNotificationsRead(accountId) {
  await notifications.markAllRead(accountId);
}
