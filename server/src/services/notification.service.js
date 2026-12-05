import * as notifications from '../repositories/notification.repository.js';

// docs/api/06-results-notifications.md (T049): list the token's own notifications and mark every
// own unread notification read. T056's publication creates them through createResultNotices.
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

// T056: one in-app notice per published Final Result, written with the publication's transaction
// client so the results and their notices are saved together or not at all.
export function createResultNotices(published, db) {
  return notifications.insertMany(
    published.map(({ applicationId, accountId, decision }) => ({
      id: `nt-${applicationId}`,
      applicationId,
      accountId,
      message: `The result for application ${applicationId} has been published: ${
        decision === 'pass' ? 'Pass' : 'Fail'
      }.`,
    })),
    db,
  );
}
