import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../../../src/app.js';
import { pool, resetDatabase, snapshotDatabase } from '../../helpers/db.js';
import { tokenForSeedUser } from '../../helpers/tokens.js';

// docs/api/06-results-notifications.md, T049. Publication (T056) is the only production creation
// path and is not merged yet, so these tests insert the contract's fixture rows directly. Every
// test starts from the fresh seed (no notification in it) and then owns its small state.
const ITEM_KEYS = ['accountId', 'applicationId', 'createdAt', 'id', 'message', 'readAt'];

const FIXTURES = [
  {
    id: 'nt-A01',
    applicationId: 'A01',
    accountId: 'ap-minhanh',
    message: 'The result for application A01 has been published: Pass.',
    createdAt: '2026-12-02T13:20:00+07:00',
  },
  {
    id: 'nt-A02',
    applicationId: 'A02',
    accountId: 'ap-minhanh',
    message: 'The result for application A02 has been published: Fail.',
    createdAt: '2026-12-02T13:20:00+07:00',
  },
  {
    id: 'nt-A03',
    applicationId: 'A03',
    accountId: 'ap-quocbao',
    message: 'The result for application A03 has been published: Pass.',
    createdAt: '2026-12-02T13:21:00+07:00',
  },
];

const as = (user) => `Bearer ${tokenForSeedUser(user)}`;
const list = (user, query = '') =>
  request(app).get(`/api/me/notifications${query}`).set('Authorization', as(user));
const markRead = (user = 'studentA') =>
  request(app).patch('/api/me/notifications').set('Authorization', as(user));

async function insertFixtures() {
  for (const fixture of FIXTURES) {
    await pool.query(
      `INSERT INTO notifications (id, application_id, account_id, message, created_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [fixture.id, fixture.applicationId, fixture.accountId, fixture.message, fixture.createdAt],
    );
  }
}

async function readAtById() {
  const { rows } = await pool.query('SELECT id, read_at FROM notifications ORDER BY id');
  return Object.fromEntries(rows.map((row) => [row.id, row.read_at]));
}

beforeAll(async () => resetDatabase());
beforeEach(async () => {
  await resetDatabase();
  await insertFixtures();
});
afterAll(async () => {
  await resetDatabase();
  await pool.end();
});

describe('GET /api/me/notifications (T049)', () => {
  it('lists only the authenticated applicant notifications, newest first', async () => {
    const response = await list('studentA');

    expect(response.status).toBe(200);
    expect(response.body.items.map(({ id }) => id)).toEqual(['nt-A02', 'nt-A01']);
    expect(response.body.unreadCount).toBe(2);
    expect(response.body.items[0]).toEqual({
      id: 'nt-A02',
      accountId: 'ap-minhanh',
      applicationId: 'A02',
      message: 'The result for application A02 has been published: Fail.',
      createdAt: '2026-12-02T13:20:00+07:00',
      readAt: null,
    });
    for (const item of response.body.items) {
      expect(Object.keys(item).sort()).toEqual(ITEM_KEYS);
      expect(item.accountId).toBe('ap-minhanh');
    }
  });

  it('S4 hides another applicant notifications', async () => {
    const response = await list('studentB');

    expect(response.status).toBe(200);
    expect(response.body.items.map(({ id }) => id)).toEqual(['nt-A03']);
    expect(response.body.items[0]).toMatchObject({
      accountId: 'ap-quocbao',
      applicationId: 'A03',
    });
    expect(response.body.items.map(({ id }) => id)).not.toContain('nt-A01');
    expect(response.body.items.map(({ id }) => id)).not.toContain('nt-A02');
  });

  it('returns an empty list for an applicant with no notifications', async () => {
    const response = await list('studentC');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ items: [], unreadCount: 0 });
  });

  it('unreadOnly=true returns only unread rows and still counts all unread', async () => {
    await pool.query("UPDATE notifications SET read_at = NOW() WHERE id = 'nt-A01'");

    const response = await list('studentA', '?unreadOnly=true');

    expect(response.status).toBe(200);
    expect(response.body.items.map(({ id }) => id)).toEqual(['nt-A02']);
    expect(response.body.unreadCount).toBe(1);
  });

  it('unreadOnly=false and no parameter return every own row', async () => {
    await pool.query("UPDATE notifications SET read_at = NOW() WHERE id = 'nt-A01'");

    for (const query of ['', '?unreadOnly=false']) {
      const response = await list('studentA', query);

      expect(response.status).toBe(200);
      expect(response.body.items.map(({ id }) => id)).toEqual(['nt-A02', 'nt-A01']);
      expect(response.body.unreadCount).toBe(1);
    }
  });

  it('returns 400 INVALID_QUERY for a malformed unreadOnly', async () => {
    for (const query of [
      '?unreadOnly=yes',
      '?unreadOnly=1',
      '?unreadOnly=',
      '?unreadOnly=true&unreadOnly=false',
    ]) {
      const response = await list('studentA', query);

      expect(response.status).toBe(400);
      expect(response.body.code).toBe('INVALID_QUERY');
      expect(response.body.fieldErrors).toHaveProperty('unreadOnly');
    }
  });

  it('returns 401 without a token and 403 for another role', async () => {
    const anonymous = await request(app).get('/api/me/notifications');
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.code).toBe('INVALID_TOKEN');

    const invalid = await request(app)
      .get('/api/me/notifications')
      .set('Authorization', 'Bearer not-a-token');
    expect(invalid.status).toBe(401);
    expect(invalid.body.code).toBe('INVALID_TOKEN');

    for (const user of ['exec', 'int-content', 'int-comms']) {
      const response = await list(user);
      expect(response.status).toBe(403);
      expect(response.body.code).toBe('ROLE_FORBIDDEN');
    }
  });
});

describe('PATCH /api/me/notifications (T049)', () => {
  it('marks every own unread notification read and answers 204', async () => {
    const response = await markRead('studentA');

    expect(response.status).toBe(204);
    expect(response.text).toBe('');
    const readAt = await readAtById();
    expect(readAt['nt-A01']).not.toBeNull();
    expect(readAt['nt-A02']).not.toBeNull();
    expect(readAt['nt-A03']).toBeNull();
  });

  it('S4 never marks another applicant notifications read', async () => {
    const response = await markRead('studentB');

    expect(response.status).toBe(204);
    const readAt = await readAtById();
    expect(readAt['nt-A03']).not.toBeNull();
    expect(readAt['nt-A01']).toBeNull();
    expect(readAt['nt-A02']).toBeNull();
  });

  it('is idempotent and never overwrites an existing readAt', async () => {
    expect((await markRead('studentA')).status).toBe(204);
    const first = await pool.query(
      "SELECT id, read_at FROM notifications WHERE id IN ('nt-A01','nt-A02') ORDER BY id",
    );

    expect((await markRead('studentA')).status).toBe(204);
    const second = await pool.query(
      "SELECT id, read_at FROM notifications WHERE id IN ('nt-A01','nt-A02') ORDER BY id",
    );

    expect(second.rows).toEqual(first.rows);
  });

  it('answers 204 for an applicant with no notifications', async () => {
    expect((await markRead('studentC')).status).toBe(204);
    expect((await list('studentC')).body).toEqual({ items: [], unreadCount: 0 });
  });

  it('reads the notifications as read on the next GET', async () => {
    await markRead('studentA');

    const response = await list('studentA');

    expect(response.body.unreadCount).toBe(0);
    for (const item of response.body.items) {
      expect(item.readAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+07:00$/);
    }
  });

  it('returns 401 without a token and 403 for another role', async () => {
    const anonymous = await request(app).patch('/api/me/notifications');
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.code).toBe('INVALID_TOKEN');

    const invalid = await request(app)
      .patch('/api/me/notifications')
      .set('Authorization', 'Bearer not-a-token');
    expect(invalid.status).toBe(401);
    expect(invalid.body.code).toBe('INVALID_TOKEN');

    for (const user of ['exec', 'int-content', 'int-comms']) {
      const response = await markRead(user);
      expect(response.status).toBe(403);
      expect(response.body.code).toBe('ROLE_FORBIDDEN');
    }
  });
});

describe('S1 unreadOnly search filter (T049)', () => {
  it('S1 unreadOnly injection is refused and GET never mutates readAt', async () => {
    const before = await snapshotDatabase();

    for (const unreadOnly of [
      "' OR '1'='1",
      "'; DROP TABLE notifications; --",
      "true' OR '1'='1",
    ]) {
      const response = await list('studentA', `?unreadOnly=${encodeURIComponent(unreadOnly)}`);

      expect(response.status, unreadOnly).toBe(400);
      expect(response.body.code, unreadOnly).toBe('INVALID_QUERY');
      expect(response.body.fieldErrors, unreadOnly).toHaveProperty('unreadOnly');
    }

    // A valid GET is read-only too: it never sets read_at.
    expect((await list('studentA', '?unreadOnly=true')).status).toBe(200);
    expect(await snapshotDatabase()).toEqual(before);
  });

  it('S1 unreadOnly filter stays inside the authenticated applicant', async () => {
    const mine = await list('studentA', '?unreadOnly=true');

    expect(mine.status).toBe(200);
    expect(mine.body.items.map(({ id }) => id)).toEqual(['nt-A02', 'nt-A01']);
    expect(mine.body.items.every((item) => item.accountId === 'ap-minhanh')).toBe(true);

    const theirs = await list('studentB', '?unreadOnly=true');

    expect(theirs.status).toBe(200);
    expect(theirs.body.items.map(({ id }) => id)).toEqual(['nt-A03']);
    expect(theirs.body.items.map(({ id }) => id)).not.toContain('nt-A01');
  });
});
