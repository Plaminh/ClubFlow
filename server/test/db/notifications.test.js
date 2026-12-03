import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pool, resetDatabase } from '../helpers/db.js';

// docs/api/06-results-notifications.md, T049. The seed must not create notifications, and the
// UNIQUE application_id is the race-safe guard T056's publication relies on for idempotency.
beforeAll(async () => resetDatabase());
afterAll(async () => {
  await resetDatabase();
  await pool.end();
});

describe('notifications table (T049)', () => {
  it('the seed creates no notifications', async () => {
    const { rows } = await pool.query('SELECT COUNT(*)::int AS count FROM notifications');

    expect(rows[0].count).toBe(0);
  });

  it('allows one notification per application', async () => {
    await pool.query(
      `INSERT INTO notifications (id, application_id, account_id, message)
       VALUES ('nt-A01', 'A01', 'ap-minhanh',
               'The result for application A01 has been published: Pass.')`,
    );

    await expect(
      pool.query(
        `INSERT INTO notifications (id, application_id, account_id, message)
         VALUES ('nt-A01-second', 'A01', 'ap-minhanh', 'A second notice.')`,
      ),
    ).rejects.toMatchObject({ code: '23505' });
  });
});
