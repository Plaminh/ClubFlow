import { readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import app from '../../../src/app.js';
import { env } from '../../../src/config/env.js';
import { afterEach, beforeEach } from 'vitest';
import { pool, resetDatabase } from '../../helpers/db.js';
import { tokenForSeedUser } from '../../helpers/tokens.js';

const cv = await readFile(new URL('../../../../mock/data/sample-cv.pdf', import.meta.url));
const uploadedNames = [];
const applicationForm = (positionId = 'pos-content', campaignId = 'cmp-2026-hk1') => ({
  campaignId,
  positionId,
  email: 'lan.chi@demo.example',
  faculty: 'Business Administration',
  sop: 'I would like to contribute thoughtful work to the club.',
  slotIds: ['slot-0900', 'slot-1000'],
});
const submit = (user = 'studentC', form = applicationForm(), file = cv) => {
  const req = request(app)
    .post('/api/applications')
    .set('Authorization', `Bearer ${tokenForSeedUser(user)}`);
  for (const [key, value] of Object.entries(form)) {
    for (const fieldValue of Array.isArray(value) ? value : [value]) req.field(key, fieldValue);
  }
  return req.attach('cv', file, { filename: 'cv.pdf', contentType: 'application/pdf' });
};

beforeAll(async () => resetDatabase());
beforeEach(async () => resetDatabase());
afterEach(async () => {
  await Promise.all(
    uploadedNames.splice(0).map((name) => unlink(path.join(path.resolve(env.uploadDir), name))),
  );
});
afterAll(async () => {
  await resetDatabase();
  await pool.end();
});

describe('Applications (T044)', () => {
  it('R2 accepts an active published campaign and returns the Applicant-safe application DTO', async () => {
    const response = await submit();

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      id: 'A04',
      campaignId: 'cmp-2026-hk1',
      applicantId: 'ap-lanchi',
      positionId: 'pos-content',
      positionName: 'Content',
      slotIds: ['slot-0900', 'slot-1000'],
      sop: 'I would like to contribute thoughtful work to the club.',
      cv: { fileName: 'cv.pdf', sizeBytes: cv.length },
      screeningStatus: 'pendingReview',
      confirmedInterview: null,
      result: null,
    });
    expect(response.body).not.toHaveProperty('privateNote');
    expect(response.body).not.toHaveProperty('studentInfo');
    const stored = await pool.query("SELECT cv_storage_name FROM applications WHERE id = 'A04'");
    expect(stored.rows[0].cv_storage_name).toMatch(/^[0-9a-f-]{36}\.pdf$/);
    expect(stored.rows[0].cv_storage_name).not.toBe('cv.pdf');
    uploadedNames.push(stored.rows[0].cv_storage_name);
  });

  it('R3 refuses a second application for the same applicant, campaign, and position', async () => {
    const response = await submit('studentA');

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({
      code: 'DUPLICATE_APPLICATION',
      details: { existingApplicationId: 'A01' },
    });
  });

  it('creates independent applications for two positions of the same applicant', async () => {
    const first = await submit('studentC', applicationForm('pos-content'));
    const second = await submit('studentC', applicationForm('pos-comms'));

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(first.body.id).not.toBe(second.body.id);
    expect([first.body.id, second.body.id]).toEqual(['A04', 'A05']);
    expect(first.body).toMatchObject({ applicantId: 'ap-lanchi', positionId: 'pos-content' });
    expect(second.body).toMatchObject({ applicantId: 'ap-lanchi', positionId: 'pos-comms' });

    const stored = await pool.query(
      "SELECT id, cv_storage_name FROM applications WHERE applicant_id = 'ap-lanchi' ORDER BY id",
    );
    expect(stored.rows.map(({ id }) => id)).toEqual(['A04', 'A05']);
    uploadedNames.push(...stored.rows.map(({ cv_storage_name: name }) => name));
  });

  it('S5 rejects bytes without the PDF signature even when the MIME type claims PDF', async () => {
    const response = await submit('studentC', applicationForm(), Buffer.from('not a PDF'));

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(response.body.fieldErrors.cv).toBeTruthy();
  });

  it('S5 enforces the 5 MiB upload limit', async () => {
    const response = await submit(
      'studentC',
      applicationForm(),
      Buffer.alloc(5 * 1024 * 1024 + 1, 0x25),
    );

    expect(response.status).toBe(413);
    expect(response.body.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('S5 requires exactly one CV file', async () => {
    const form = applicationForm();
    const withoutCv = request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${tokenForSeedUser('studentC')}`);
    for (const [key, value] of Object.entries(form)) {
      for (const fieldValue of Array.isArray(value) ? value : [value])
        withoutCv.field(key, fieldValue);
    }
    const missing = await withoutCv;
    expect(missing.status).toBe(400);
    expect(missing.body.fieldErrors.cv).toBeTruthy();

    const twoFiles = request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${tokenForSeedUser('studentC')}`);
    for (const [key, value] of Object.entries(form)) {
      for (const fieldValue of Array.isArray(value) ? value : [value])
        twoFiles.field(key, fieldValue);
    }
    twoFiles.attach('cv', cv, { filename: 'cv.pdf', contentType: 'application/pdf' });
    twoFiles.attach('cv', cv, { filename: 'cv2.pdf', contentType: 'application/pdf' });
    const multiple = await twoFiles;
    expect(multiple.status).toBe(400);
    expect(multiple.body.fieldErrors.cv).toBeTruthy();
  });

  it('validates required fields and campaign slots before inserting an application', async () => {
    const missingField = await submit('studentC', { ...applicationForm(), email: '' });
    expect(missingField.status).toBe(400);
    expect(missingField.body.fieldErrors.email).toBeTruthy();

    const invalidProfile = await submit('studentC', {
      ...applicationForm(),
      faculty: ' ',
      sop: Array(301).fill('word').join(' '),
    });
    expect(invalidProfile.status).toBe(400);
    expect(invalidProfile.body.fieldErrors.faculty).toBeTruthy();
    expect(invalidProfile.body.fieldErrors.sop).toBeTruthy();

    const invalidSlot = await submit('studentC', { ...applicationForm(), slotIds: ['slot-1300'] });
    expect(invalidSlot.status).toBe(400);
    expect(invalidSlot.body.fieldErrors.slotIds).toBeTruthy();

    const duplicateSlots = await submit('studentC', {
      ...applicationForm(),
      slotIds: ['slot-0900', 'slot-0900'],
    });
    expect(duplicateSlots.status).toBe(400);
    expect(duplicateSlots.body.fieldErrors.slotIds).toBeTruthy();

    const { rows } = await pool.query(
      "SELECT count(*)::int AS count FROM applications WHERE applicant_id = 'ap-lanchi'",
    );
    expect(rows[0].count).toBe(0);
  });

  it('R2 refuses an early-closed campaign', async () => {
    await pool.query(
      "UPDATE campaigns SET applications_closed_at = NOW() WHERE id = 'cmp-2026-hk1'",
    );

    const response = await submit();

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('APPLICATIONS_CLOSED');
  });

  it('R2 refuses a draft campaign', async () => {
    await pool.query(
      `INSERT INTO campaigns (
         id, interview_date, interview_window_start, interview_window_end, slot_minutes, status
       ) VALUES ('cmp-2026-draft', '2026-12-02', '09:00', '12:00', 30, 'draft')`,
    );

    const response = await submit('studentC', applicationForm('pos-content', 'cmp-2026-draft'));

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('APPLICATIONS_CLOSED');
  });

  it('returns the documented not-found errors for unknown campaigns and positions', async () => {
    const missingCampaign = await submit(
      'studentC',
      applicationForm('pos-content', 'cmp-does-not-exist'),
    );
    expect(missingCampaign.status).toBe(404);
    expect(missingCampaign.body.code).toBe('CAMPAIGN_NOT_FOUND');

    const missingPosition = await submit('studentC', applicationForm('pos-does-not-exist'));
    expect(missingPosition.status).toBe(404);
    expect(missingPosition.body.code).toBe('POSITION_NOT_FOUND');
  });

  it('first successful application locks interview configuration and position application counts', async () => {
    await pool.query(
      `INSERT INTO campaigns (
         id, name, host_club, description, instructions, opens_on, closes_on, interview_date,
         interview_window_start, interview_window_end, slot_minutes, status, published_at
       ) VALUES ('cmp-2026-t044', 'T044 test campaign', 'ClubFlow', 'Test campaign', 'Apply',
                '2026-11-10', '2026-11-30', '2026-12-02', '09:00', '12:00', 30,
                'published', '2026-11-09T09:00:00+07:00')`,
    );
    await pool.query(
      `INSERT INTO positions (id, campaign_id, department_id, name, quota, description, requirements)
       VALUES ('pos-t044-content', 'cmp-2026-t044', 'dep-comms', 'Content', 1, 'Test', 'Test')`,
    );
    const before = await request(app)
      .get('/api/campaigns/cmp-2026-t044')
      .set('Authorization', `Bearer ${tokenForSeedUser('exec')}`);
    expect(before.body.interviewSetup).toMatchObject({ locked: false, lockReason: null });

    const response = await submit('studentC', applicationForm('pos-t044-content', 'cmp-2026-t044'));
    expect(response.status).toBe(201);
    const stored = await pool.query("SELECT cv_storage_name FROM applications WHERE id = 'A04'");
    uploadedNames.push(stored.rows[0].cv_storage_name);

    const campaign = await request(app)
      .get('/api/campaigns/cmp-2026-t044')
      .set('Authorization', `Bearer ${tokenForSeedUser('exec')}`);
    expect(campaign.body.interviewSetup).toMatchObject({
      locked: true,
      lockReason: 'applicationExists',
    });
    expect(
      campaign.body.positions.find(({ id }) => id === 'pos-t044-content').applicationCount,
    ).toBe(1);

    const deletePosition = await request(app)
      .delete('/api/campaigns/cmp-2026-t044/positions/pos-t044-content')
      .set('Authorization', `Bearer ${tokenForSeedUser('exec')}`);
    expect(deletePosition.status).toBe(409);
    expect(deletePosition.body.code).toBe('POSITION_HAS_APPLICATIONS');
  });

  it('reads the seeded campaign as locked by its existing applications', async () => {
    const response = await request(app)
      .get('/api/campaigns/cmp-2026-hk1')
      .set('Authorization', `Bearer ${tokenForSeedUser('exec')}`);

    expect(response.status).toBe(200);
    expect(response.body.interviewSetup).toMatchObject({
      locked: true,
      lockReason: 'applicationExists',
    });
    expect(response.body.positions.find(({ id }) => id === 'pos-content').applicationCount).toBe(1);
    expect(response.body.positions.find(({ id }) => id === 'pos-comms').applicationCount).toBe(2);
  });

  it('R3 refuses to change the interview setup once an application exists', async () => {
    const response = await request(app)
      .patch('/api/campaigns/cmp-2026-hk1/interview-setup')
      .set('Authorization', `Bearer ${tokenForSeedUser('exec')}`)
      .send({
        interviewDate: '2026-12-02',
        interviewWindow: { start: '09:00', end: '12:00' },
        slotMinutes: 30,
        roomIds: ['room-a201'],
        assignments: [
          {
            interviewerId: 'iv-giahuy',
            positionIds: ['pos-content'],
            availability: [
              { start: '2026-12-02T09:00:00+07:00', end: '2026-12-02T12:00:00+07:00' },
            ],
          },
        ],
      });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('INTERVIEW_SETUP_LOCKED');

    const { rows } = await pool.query(
      "SELECT count(*)::int AS count FROM campaign_rooms WHERE campaign_id = 'cmp-2026-hk1'",
    );
    expect(rows[0].count).toBe(2);
  });

  it('requires an authenticated Applicant role', async () => {
    const noToken = await request(app).post('/api/applications');
    expect(noToken.status).toBe(401);

    const forbidden = await submit('exec');
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.code).toBe('ROLE_FORBIDDEN');
  });
});
