import request from 'supertest';
import app from '../../../src/app.js';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { pool, resetDatabase, snapshotDatabase } from '../../helpers/db.js';
import { tokenForSeedUser } from '../../helpers/tokens.js';

// docs/api/02-public-applicant.md, C6 GET /api/me/applications.
const list = (user, query = '') =>
  request(app)
    .get(`/api/me/applications${query}`)
    .set('Authorization', `Bearer ${tokenForSeedUser(user)}`);

const ITEM_KEYS = [
  'campaignId',
  'campaignName',
  'confirmedInterview',
  'id',
  'positionId',
  'positionName',
  'result',
  'screeningStatus',
  'submittedAt',
];

beforeAll(async () => resetDatabase());
beforeEach(async () => resetDatabase());
afterAll(async () => {
  await resetDatabase();
  await pool.end();
});

describe('GET /api/me/applications (C6)', () => {
  it('S4 lists only the authenticated applicant applications in contract order', async () => {
    const response = await list('studentA');

    expect(response.status).toBe(200);
    expect(response.body.items.map(({ id }) => id)).toEqual(['A01', 'A02']);
    expect(response.body.items[0]).toEqual({
      id: 'A01',
      campaignId: 'cmp-2026-hk1',
      campaignName: 'ClubFlow 2026 Recruitment',
      positionId: 'pos-content',
      positionName: 'Content',
      submittedAt: '2026-11-17T09:10:00+07:00',
      screeningStatus: 'pendingReview',
      confirmedInterview: null,
      result: null,
    });
    expect(response.body.items[1]).toMatchObject({
      id: 'A02',
      positionId: 'pos-comms',
      positionName: 'Communications',
      submittedAt: '2026-11-17T09:12:00+07:00',
    });
    for (const item of response.body.items) {
      expect(Object.keys(item).sort()).toEqual(ITEM_KEYS);
    }
  });

  it("S4 hides another applicant's applications", async () => {
    const response = await list('studentB');

    expect(response.status).toBe(200);
    expect(response.body.items.map(({ id }) => id)).toEqual(['A03']);
    expect(response.body.items[0]).toMatchObject({
      campaignId: 'cmp-2026-hk1',
      positionId: 'pos-comms',
      positionName: 'Communications',
      submittedAt: '2026-11-17T09:14:00+07:00',
    });
    expect(response.body.items.map(({ id }) => id)).not.toContain('A01');
    expect(response.body.items.map(({ id }) => id)).not.toContain('A02');
  });

  it('returns an empty list for an applicant with no applications', async () => {
    const response = await list('studentC');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ items: [] });
  });

  it('S4 never exposes the seeded private screening note or private snapshot fields', async () => {
    const { rows } = await pool.query("SELECT private_note FROM applications WHERE id = 'A01'");
    expect(rows[0].private_note).not.toBe('');

    const response = await list('studentA');
    const a01 = response.body.items.find(({ id }) => id === 'A01');

    expect(a01).toBeDefined();
    for (const key of [
      'privateNote',
      'studentInfo',
      'sop',
      'cv',
      'applicantId',
      'studentName',
      'studentId',
      'email',
      'faculty',
      'year',
    ]) {
      expect(a01).not.toHaveProperty(key);
    }
  });

  it('filters by campaignId and returns an empty list for a campaign without applications', async () => {
    await pool.query(
      `INSERT INTO campaigns (
         id, interview_date, interview_window_start, interview_window_end, slot_minutes, status
       ) VALUES ('cmp-2026-t045-empty', '2026-12-03', '09:00', '12:00', 30, 'draft')`,
    );

    const seeded = await list('studentA', '?campaignId=cmp-2026-hk1');
    expect(seeded.status).toBe(200);
    expect(seeded.body.items.map(({ id }) => id)).toEqual(['A01', 'A02']);

    const empty = await list('studentA', '?campaignId=cmp-2026-t045-empty');
    expect(empty.status).toBe(200);
    expect(empty.body).toEqual({ items: [] });
  });

  it('returns 400 INVALID_QUERY for an unknown or malformed campaignId', async () => {
    const unknown = await list('studentA', '?campaignId=cmp-2099-hk1');
    expect(unknown.status).toBe(400);
    expect(unknown.body.code).toBe('INVALID_QUERY');

    const blank = await list('studentA', '?campaignId=');
    expect(blank.status).toBe(400);
    expect(blank.body.code).toBe('INVALID_QUERY');

    const repeated = await list('studentA', '?campaignId=cmp-2026-hk1&campaignId=cmp-2099-hk1');
    expect(repeated.status).toBe(400);
    expect(repeated.body.code).toBe('INVALID_QUERY');
  });

  it('returns 401 without authentication', async () => {
    const response = await request(app).get('/api/me/applications');

    expect(response.status).toBe(401);
    expect(response.body.code).toBe('INVALID_TOKEN');
  });

  it('returns 403 for Executive and Interviewer roles', async () => {
    for (const user of ['exec', 'int-content', 'int-comms']) {
      const response = await list(user);
      expect(response.status).toBe(403);
      expect(response.body.code).toBe('ROLE_FORBIDDEN');
    }
  });
});

describe('S1 campaignId search filter (C6)', () => {
  it('S1 campaignId injection cannot broaden the list or reveal another applicant', async () => {
    const before = await snapshotDatabase();

    for (const campaignId of ["' OR '1'='1", "'; DROP TABLE applications; --", '%', '_', '\\']) {
      const response = await list('studentA', `?campaignId=${encodeURIComponent(campaignId)}`);

      expect(response.status, campaignId).toBe(400);
      expect(response.body.code, campaignId).toBe('INVALID_QUERY');
    }

    expect(await snapshotDatabase()).toEqual(before);

    // Positive control: the real campaign still narrows the owner's list, and another
    // applicant never sees A01/A02.
    expect(
      (await list('studentA', '?campaignId=cmp-2026-hk1')).body.items.map(({ id }) => id),
    ).toEqual(['A01', 'A02']);
    expect(
      (await list('studentB', '?campaignId=cmp-2026-hk1')).body.items.map(({ id }) => id),
    ).toEqual(['A03']);
  });
});
