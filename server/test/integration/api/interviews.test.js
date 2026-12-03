import { readFile } from 'node:fs/promises';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import app from '../../../src/app.js';
import { pool, resetDatabase, snapshotDatabase } from '../../helpers/db.js';
import { tokenForSeedUser } from '../../helpers/tokens.js';

// docs/api/05-interviewer.md, C10 (T047): GET /api/me/interviews and
// GET /api/interviews/{interviewId}. Every test starts from the fresh seed and builds the
// confirmed schedule through the API, as the contract's starting state says: close applications,
// shortlist A01-A03, generate, resolve (A02/A03 into B-105), save and confirm. Confirmation
// creates int-A01 (iv-giahuy) and int-A02/int-A03 (iv-comms).

const CAMPAIGN = '/api/campaigns/cmp-2026-hk1';
const SETTINGS = {
  interviewDate: '2026-12-02',
  interviewWindow: { start: '09:00', end: '12:00' },
  slotMinutes: 30,
};
const sampleCvSize = (
  await readFile(new URL('../../../../mock/data/sample-cv.pdf', import.meta.url))
).length;

const as = (name) => `Bearer ${tokenForSeedUser(name)}`;
const get = (path, user = 'int-content') => request(app).get(path).set('Authorization', as(user));
const post = (path, user = 'exec') =>
  request(app).post(`${CAMPAIGN}${path}`).set('Authorization', as(user));
const patch = (path, body) =>
  request(app).patch(`${CAMPAIGN}${path}`).set('Authorization', as('exec')).send(body);

// The opening requests: close applications, then shortlist A01, A02 and A03.
async function open() {
  expect((await post('/close-applications')).status).toBe(200);
  for (const id of ['A01', 'A02', 'A03']) {
    expect(
      (await post(`/applications/${id}/screening-decision`).send({ decision: 'shortlisted' }))
        .status,
    ).toBe(200);
  }
}

// The contract's resolved draft: the first-fit rows, then A02 and A03 moved to B-105 (as in
// 04-scheduling.md), so the confirmed examples have A01 in A-201 and A02/A03 in B-105.
async function saveResolvedDraft() {
  await open();
  expect((await post('/schedule/draft/generate').send(SETTINGS)).status).toBe(200);
  expect(
    (
      await patch('/schedule/draft/rows/A02', {
        start: '2026-12-02T09:30:00+07:00',
        interviewerId: 'iv-comms',
        roomId: 'room-b105',
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await patch('/schedule/draft/rows/A03', {
        start: '2026-12-02T10:00:00+07:00',
        interviewerId: 'iv-comms',
        roomId: 'room-b105',
      })
    ).status,
  ).toBe(200);
  expect((await post('/schedule/draft/save')).status).toBe(200);
}

async function confirmSchedule() {
  await saveResolvedDraft();
  expect((await post('/schedule/confirm')).status).toBe(200);
}

const submit = (interviewId, body, user) =>
  request(app)
    .post(`/api/interviews/${interviewId}/assessment`)
    .set('Authorization', as(user))
    .send(body);

const interviewSummary = (overrides) => ({
  completed: true,
  assessmentSubmitted: false,
  ...overrides,
});

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await pool.end();
});

describe('GET /api/me/interviews (T047, C10)', () => {
  it('C10 lists only the confirmed interviews assigned to the authenticated interviewer', async () => {
    await confirmSchedule();

    const response = await get('/api/me/interviews?campaignId=cmp-2026-hk1');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      scheduleConfirmed: true,
      campaignId: 'cmp-2026-hk1',
      campaignName: 'ClubFlow 2026 Recruitment',
      interviewDate: '2026-12-02',
      interviews: [
        interviewSummary({
          interviewId: 'int-A01',
          applicationId: 'A01',
          applicantName: 'Nguyen Minh Anh',
          positionId: 'pos-content',
          positionName: 'Content',
          start: '2026-12-02T09:00:00+07:00',
          end: '2026-12-02T09:30:00+07:00',
          roomId: 'room-a201',
          roomName: 'A-201',
        }),
      ],
    });
  });

  it('C10 gives each interviewer only their own rows, in start order', async () => {
    await confirmSchedule();

    const response = await get('/api/me/interviews?campaignId=cmp-2026-hk1', 'int-comms');

    expect(response.status).toBe(200);
    expect(response.body.interviews).toEqual([
      interviewSummary({
        interviewId: 'int-A02',
        applicationId: 'A02',
        applicantName: 'Nguyen Minh Anh',
        positionId: 'pos-comms',
        positionName: 'Communications',
        start: '2026-12-02T09:30:00+07:00',
        end: '2026-12-02T10:00:00+07:00',
        roomId: 'room-b105',
        roomName: 'B-105',
      }),
      interviewSummary({
        interviewId: 'int-A03',
        applicationId: 'A03',
        applicantName: 'Pham Quoc Bao',
        positionId: 'pos-comms',
        positionName: 'Communications',
        start: '2026-12-02T10:00:00+07:00',
        end: '2026-12-02T10:30:00+07:00',
        roomId: 'room-b105',
        roomName: 'B-105',
      }),
    ]);
  });

  it('C10 before confirmation answers an empty list, not an error', async () => {
    await saveResolvedDraft();

    const response = await get('/api/me/interviews?campaignId=cmp-2026-hk1');

    expect(response.status).toBe(200);
    expect(response.body.scheduleConfirmed).toBe(false);
    expect(response.body.interviews).toEqual([]);
  });

  it('C10 without campaignId uses the current published campaign', async () => {
    await confirmSchedule();

    const response = await get('/api/me/interviews');

    expect(response.status).toBe(200);
    expect(response.body.campaignId).toBe('cmp-2026-hk1');
    expect(response.body.interviews.map((item) => item.interviewId)).toEqual(['int-A01']);
  });

  it('C10 an unknown campaignId is 400 INVALID_QUERY', async () => {
    const response = await get('/api/me/interviews?campaignId=cmp-unknown');

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('INVALID_QUERY');
  });

  it('C10 marks an interview whose assessment was submitted', async () => {
    await confirmSchedule();
    expect((await submit('int-A01', { notes: 'Strong.' }, 'int-content')).status).toBe(201);

    const response = await get('/api/me/interviews?campaignId=cmp-2026-hk1');

    expect(response.status).toBe(200);
    expect(response.body.interviews[0].assessmentSubmitted).toBe(true);
  });

  it('S4 list is interviewer-only and needs a token', async () => {
    await confirmSchedule();

    for (const user of ['studentA', 'exec']) {
      const response = await get('/api/me/interviews?campaignId=cmp-2026-hk1', user);
      expect(response.status).toBe(403);
      expect(response.body.code).toBe('ROLE_FORBIDDEN');
    }

    const anonymous = await request(app).get('/api/me/interviews?campaignId=cmp-2026-hk1');
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.code).toBe('INVALID_TOKEN');
  });
});

describe('GET /api/interviews/{interviewId} (T047, C10)', () => {
  it('S4 returns the permitted interview, student, statement and CV metadata', async () => {
    await confirmSchedule();

    const response = await get('/api/interviews/int-A01');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      interviewId: 'int-A01',
      applicationId: 'A01',
      applicantName: 'Nguyen Minh Anh',
      positionId: 'pos-content',
      positionName: 'Content',
      start: '2026-12-02T09:00:00+07:00',
      end: '2026-12-02T09:30:00+07:00',
      roomId: 'room-a201',
      roomName: 'A-201',
      completed: true,
      student: {
        name: 'Nguyen Minh Anh',
        studentId: '26DEMO0142',
        email: 'minh.anh@demo.example',
        faculty: 'Information Technology',
        year: 'Year 2',
      },
      availabilityText: '09:00-10:00, 10:00-11:00',
      sop: 'I want to create clear and useful content for new club members.',
      cv: {
        fileName: 'cv.pdf',
        sizeBytes: sampleCvSize,
        downloadPath: '/api/applications/A01/cv',
      },
      assessment: null,
    });
  });

  it('S4 the detail of the other assigned interviewer is its own row', async () => {
    await confirmSchedule();

    const response = await get('/api/interviews/int-A02', 'int-comms');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      interviewId: 'int-A02',
      applicationId: 'A02',
      positionName: 'Communications',
      roomId: 'room-b105',
      availabilityText: '09:00-10:00, 10:00-11:00',
      assessment: null,
    });
  });

  it('S4 never exposes the Executive private note', async () => {
    await confirmSchedule();

    const response = await get('/api/interviews/int-A01');

    expect(response.status).toBe(200);
    expect(response.body.privateNote).toBeUndefined();
    expect(JSON.stringify(response.body)).not.toContain('Internal screening note');
    expect(JSON.stringify(response.body)).not.toContain('privateNote');
  });

  it('C10 includes the submitted assessment and omits private data', async () => {
    await confirmSchedule();
    expect(
      (
        await submit(
          'int-A01',
          { notes: 'Clear examples and good collaboration.', recommendation: 'pass' },
          'int-content',
        )
      ).status,
    ).toBe(201);

    const response = await get('/api/interviews/int-A01');

    expect(response.status).toBe(200);
    expect(response.body.assessment).toEqual({
      id: 'as-A01',
      interviewId: 'int-A01',
      interviewerId: 'iv-giahuy',
      notes: 'Clear examples and good collaboration.',
      recommendation: 'pass',
      submittedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+07:00$/u),
    });
  });

  it('S4 an interview assigned to someone else is 404 INTERVIEW_NOT_FOUND', async () => {
    await confirmSchedule();

    for (const [interviewId, user] of [
      ['int-A01', 'int-comms'],
      ['int-A02', 'int-content'],
    ]) {
      const response = await get(`/api/interviews/${interviewId}`, user);
      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        error: 'Interview not found.',
        code: 'INTERVIEW_NOT_FOUND',
      });
    }
  });

  it('S4 an unknown interview is 404 INTERVIEW_NOT_FOUND', async () => {
    await confirmSchedule();

    const response = await get('/api/interviews/int-A99');

    expect(response.status).toBe(404);
    expect(response.body.code).toBe('INTERVIEW_NOT_FOUND');
  });

  it('C10 an assigned interview is 404 before the schedule is confirmed', async () => {
    await saveResolvedDraft();

    const response = await get('/api/interviews/int-A01');

    expect(response.status).toBe(404);
    expect(response.body.code).toBe('INTERVIEW_NOT_FOUND');
  });

  it('S4 detail is interviewer-only and needs a token', async () => {
    await confirmSchedule();

    for (const user of ['studentA', 'exec']) {
      const response = await get('/api/interviews/int-A01', user);
      expect(response.status).toBe(403);
      expect(response.body.code).toBe('ROLE_FORBIDDEN');
    }

    const anonymous = await request(app).get('/api/interviews/int-A01');
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.code).toBe('INVALID_TOKEN');
  });
});

describe('S1 campaignId search filter (C10)', () => {
  it('S1 campaignId injection cannot broaden the interviewer list', async () => {
    await confirmSchedule();
    const before = await snapshotDatabase();

    for (const campaignId of ["' OR '1'='1", "'; DROP TABLE interviews; --", '%', '_', '\\']) {
      const response = await get(`/api/me/interviews?campaignId=${encodeURIComponent(campaignId)}`);

      expect(response.status, campaignId).toBe(400);
      expect(response.body.code, campaignId).toBe('INVALID_QUERY');
    }

    expect(await snapshotDatabase()).toEqual(before);

    // Positive control: confirmed interviews remain visible only to their own interviewer.
    const mine = await get('/api/me/interviews?campaignId=cmp-2026-hk1');
    expect(mine.status).toBe(200);
    expect(mine.body.interviews.map((item) => item.interviewId)).toEqual(['int-A01']);

    const theirs = await get('/api/me/interviews?campaignId=cmp-2026-hk1', 'int-comms');
    expect(theirs.body.interviews.map((item) => item.interviewId)).toEqual(['int-A02', 'int-A03']);
  });
});
