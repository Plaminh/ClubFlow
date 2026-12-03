import pool from '../db/pool.js';

// docs/api/06-results-notifications.md (T049): the Applicant's own in-app notifications.
// Every query is scoped to the token's account, so another applicant's rows are never selected.
// Instants come back in UTC+7, the contract's format (docs/api/README.md).

const LOCAL_TIME = `'YYYY-MM-DD"T"HH24:MI:SS"+07:00"'`;
const local = (column) => `to_char(${column} AT TIME ZONE 'Asia/Ho_Chi_Minh', ${LOCAL_TIME})`;

// `unreadOnly` is a boolean derived from the validated enum; it stays a $2 placeholder so no
// request text reaches the query. The tie-break by id reproduces the contract example, where
// two notifications published in the same second are listed A02 then A01 (docs/api/06, GET).
export async function listByAccount(accountId, unreadOnly, db = pool) {
  const { rows } = await db.query(
    `SELECT id, account_id AS "accountId", application_id AS "applicationId",
            message, ${local('created_at')} AS "createdAt", ${local('read_at')} AS "readAt"
     FROM notifications
     WHERE account_id = $1 AND ($2::boolean = FALSE OR read_at IS NULL)
     ORDER BY created_at DESC, id DESC`,
    [accountId, unreadOnly],
  );
  return rows;
}

// The contract's unreadCount is the applicant's total unread count, not the size of a filtered
// list, so it is counted independently of unreadOnly.
export async function countUnread(accountId, db = pool) {
  const { rows } = await db.query(
    `SELECT COUNT(*)::int AS "unreadCount"
     FROM notifications
     WHERE account_id = $1 AND read_at IS NULL`,
    [accountId],
  );
  return rows[0].unreadCount;
}

// Only rows that are still unread are touched, so a second PATCH never overwrites a readAt.
export async function markAllRead(accountId, db = pool) {
  await db.query(
    `UPDATE notifications SET read_at = NOW()
     WHERE account_id = $1 AND read_at IS NULL`,
    [accountId],
  );
}
