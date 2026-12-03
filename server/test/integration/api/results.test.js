import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../../../src/app.js';
import { pool, resetDatabase } from '../../helpers/db.js';
import { tokenForSeedUser } from '../../helpers/tokens.js';

// docs/api/06-results-notifications.md, the results part (C11, rule R8): the Executive's result
// workspace, the assessment view, the Pass/Fail Final Result and its publication. Every test
// starts from the fresh seed and builds the contract's opening requests through the API: close
// applications, shortlist A01-A03, generate, save, confirm, then the assessments of A01
// (int-content) and A02 (int-comms). A03 keeps no assessment.

const CAMPAIGN = '/api/campaigns/cmp-2026-hk1';
const SETTINGS = {
  interviewDate: '2026-12-02',
  interviewWindow: { start: '09:00', end: '12:00' },
  slotMinutes: 30,
};
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+07:00$/u;

const as = (name) => `Bearer ${tokenForSeedUser(name)}`;
const post = (path, user = 'exec') =>
  request(app).post(`${CAMPAIGN}${path}`).set('Authorization', as(user));
const get = (path, user = 'exec') =>
  request(app).get(`${CAMPAIGN}${path}`).set('Authorization', as(user));
const putResult = (id, body, user = 'exec') =>
  request(app)
    .put(`${CAMPAIGN}/applications/${id}/final-result`)
    .set('Authorization', as(user))
    .send(body);
const publish = (user = 'exec') => post('/results/publish', user);
const assess = (interviewId, user, recommendation) =>
  request(app)
    .post(`/api/interviews/${interviewId}/assessment`)
    .set('Authorization', as(user))
    .send({ notes: 'Notes for the Executive.', recommendation });
const notifications = (user) =>
  request(app).get('/api/me/notifications').set('Authorization', as(user));

async function shortlistAndConfirm() {
  expect((await post('/close-applications')).status).toBe(200);
  for (const id of ['A01', 'A02', 'A03']) {
    expect(
      (await post(`/applications/${id}/screening-decision`).send({ decision: 'shortlisted' }))
        .status,
    ).toBe(200);
  }
  expect((await post('/schedule/draft/generate').send(SETTINGS)).status).toBe(200);
  // The contract moves A02 and A03 to room-b105 (A02 09:30, A03 10:00, both with iv-comms).
  for (const [id, time] of [
    ['A02', '09:30'],
    ['A03', '10:00'],
  ]) {
    const edit = await request(app)
      .patch(`${CAMPAIGN}/schedule/draft/rows/${id}`)
      .set('Authorization', as('exec'))
      .send({
        start: `2026-12-02T${time}:00+07:00`,
        interviewerId: 'iv-comms',
        roomId: 'room-b105',
      });
    expect(edit.status).toBe(200);
  }
  expect((await post('/schedule/draft/save')).body.canConfirm).toBe(true);
  expect((await post('/schedule/confirm')).status).toBe(200);
}

// The contract's starting state: confirmed schedule, assessments of A01 and A02.
async function openingRequests() {
  await shortlistAndConfirm();
  expect((await assess('int-A01', 'int-content', 'pass')).status).toBe(201);
  expect((await assess('int-A02', 'int-comms', 'fail')).status).toBe(201);
}

beforeEach(async () => {
  await resetDatabase();
});
afterAll(async () => {
  await resetDatabase();
  await pool.end();
});

describe('GET /api/campaigns/{campaignId}/results', () => {
  it('R8 the workspace lists every interviewed application with its assessment state', async () => {
    await openingRequests();

    const response = await get('/results');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      scheduleConfirmed: true,
      interviewDate: '2026-12-02',
      rejectedIds: [],
      rows: [
        {
          applicationId: 'A01',
          applicantName: 'Nguyen Minh Anh',
          positionId: 'pos-content',
          positionName: 'Content',
          interviewId: 'int-A01',
          assessmentSubmitted: true,
          decision: null,
          recordedAt: null,
          publishedAt: null,
        },
        {
          applicationId: 'A02',
          applicantName: 'Nguyen Minh Anh',
          positionId: 'pos-comms',
          positionName: 'Communications',
          interviewId: 'int-A02',
          assessmentSubmitted: true,
          decision: null,
          recordedAt: null,
          publishedAt: null,
        },
        {
          applicationId: 'A03',
          applicantName: 'Pham Quoc Bao',
          positionId: 'pos-comms',
          positionName: 'Communications',
          interviewId: 'int-A03',
          assessmentSubmitted: false,
          decision: null,
          recordedAt: null,
          publishedAt: null,
        },
      ],
    });
  });

  it('R8 before confirmation the workspace has no rows and lists the rejected ids', async () => {
    expect((await post('/close-applications')).status).toBe(200);
    await post('/applications/A01/screening-decision').send({ decision: 'rejected' });

    const response = await get('/results');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      scheduleConfirmed: false,
      interviewDate: '2026-12-02',
      rejectedIds: ['A01'],
      rows: [],
    });
  });

  it('R8 recorded and published decisions appear on the rows', async () => {
    await openingRequests();
    await putResult('A01', { decision: 'pass' });
    await putResult('A02', { decision: 'fail' });
    await publish();

    const rows = (await get('/results')).body.rows;

    expect(rows[0]).toMatchObject({ applicationId: 'A01', decision: 'pass' });
    expect(rows[0].recordedAt).toMatch(INSTANT);
    expect(rows[0].publishedAt).toMatch(INSTANT);
    expect(rows[1]).toMatchObject({ applicationId: 'A02', decision: 'fail' });
    expect(rows[2]).toMatchObject({ applicationId: 'A03', decision: null, publishedAt: null });
  });

  it('R8 an unknown campaign returns 404 CAMPAIGN_NOT_FOUND', async () => {
    const response = await request(app)
      .get('/api/campaigns/cmp-unknown/results')
      .set('Authorization', as('exec'));

    expect(response.status).toBe(404);
    expect(response.body.code).toBe('CAMPAIGN_NOT_FOUND');
  });
});

describe('GET /api/campaigns/{campaignId}/applications/{applicationId}/assessment', () => {
  it('R8 returns the submitted assessment, or null when the interview has none', async () => {
    await openingRequests();

    const submitted = await get('/applications/A01/assessment');
    expect(submitted.status).toBe(200);
    expect(submitted.body).toEqual({
      id: 'as-A01',
      interviewId: 'int-A01',
      interviewerId: 'iv-giahuy',
      notes: 'Notes for the Executive.',
      recommendation: 'pass',
      submittedAt: expect.stringMatching(INSTANT),
    });

    const missing = await get('/applications/A03/assessment');
    expect(missing.status).toBe(200);
    expect(missing.body).toBeNull();
  });

  it('R8 an application that is not in the campaign returns 404 APPLICATION_NOT_FOUND', async () => {
    await openingRequests();

    expect((await get('/applications/A01/assessment')).status).toBe(200);
    const response = await get('/applications/A99/assessment');

    expect(response.status).toBe(404);
    expect(response.body.code).toBe('APPLICATION_NOT_FOUND');
  });
});

describe('PUT /api/campaigns/{campaignId}/applications/{applicationId}/final-result', () => {
  it('R8 the Executive records Pass and Fail for assessed applications', async () => {
    await openingRequests();

    const pass = await putResult('A01', { decision: 'pass' });
    const fail = await putResult('A02', { decision: 'fail' });

    expect(pass.status).toBe(200);
    expect(pass.body).toEqual({
      applicationId: 'A01',
      decision: 'pass',
      recordedAt: expect.stringMatching(INSTANT),
      publishedAt: null,
    });
    expect(fail.status).toBe(200);
    expect(fail.body).toMatchObject({ applicationId: 'A02', decision: 'fail', publishedAt: null });
  });

  it('R8 an unpublished decision can be replaced', async () => {
    await openingRequests();

    expect((await putResult('A01', { decision: 'fail' })).status).toBe(200);
    const replaced = await putResult('A01', { decision: 'pass' });

    expect(replaced.status).toBe(200);
    expect(replaced.body.decision).toBe('pass');
    const { rows } = await pool.query('SELECT decision FROM final_results');
    expect(rows).toEqual([{ decision: 'pass' }]);
  });

  it('R8 a decision other than pass or fail returns 400 VALIDATION_ERROR', async () => {
    await openingRequests();

    expect((await putResult('A01', { decision: 'pass' })).status).toBe(200);
    for (const body of [{}, { decision: 'maybe' }, { decision: 'Pass' }, { decision: null }]) {
      const response = await putResult('A01', body);
      expect(response.status).toBe(400);
      expect(response.body.code).toBe('VALIDATION_ERROR');
      expect(response.body.fieldErrors).toHaveProperty('decision');
    }
  });

  it('R8 a decision before the schedule is confirmed returns 409 SCHEDULE_NOT_CONFIRMED', async () => {
    expect((await post('/close-applications')).status).toBe(200);
    await post('/applications/A01/screening-decision').send({ decision: 'shortlisted' });

    const response = await putResult('A01', { decision: 'pass' });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('SCHEDULE_NOT_CONFIRMED');
  });

  it('R8 a decision without an assessment returns 409 ASSESSMENT_REQUIRED', async () => {
    await openingRequests();

    expect((await putResult('A01', { decision: 'pass' })).status).toBe(200);
    const response = await putResult('A03', { decision: 'pass' });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('ASSESSMENT_REQUIRED');
    const { rows } = await pool.query('SELECT 1 FROM final_results WHERE application_id = $1', [
      'A03',
    ]);
    expect(rows).toHaveLength(0);
  });

  it('R8 an unknown application returns 404 APPLICATION_NOT_FOUND', async () => {
    await openingRequests();

    expect((await putResult('A01', { decision: 'pass' })).status).toBe(200);
    const response = await putResult('A99', { decision: 'pass' });

    expect(response.status).toBe(404);
    expect(response.body.code).toBe('APPLICATION_NOT_FOUND');
  });

  it('R8 a published decision is immutable: 409 RESULT_ALREADY_PUBLISHED', async () => {
    await openingRequests();
    expect((await putResult('A01', { decision: 'pass' })).status).toBe(200);
    expect((await publish()).status).toBe(200);

    const response = await putResult('A01', { decision: 'fail' });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('RESULT_ALREADY_PUBLISHED');
    const { rows } = await pool.query('SELECT decision FROM final_results');
    expect(rows).toEqual([{ decision: 'pass' }]);
  });

  it('R8 the interviewer recommendation does not decide the result', async () => {
    await openingRequests();

    const response = await putResult('A02', { decision: 'pass' });

    expect(response.status).toBe(200);
    expect(response.body.decision).toBe('pass');
  });
});

describe('POST /api/campaigns/{campaignId}/results/publish', () => {
  it('R8 publishing creates one notification per applicant that GET /api/me/notifications returns', async () => {
    await openingRequests();
    await putResult('A01', { decision: 'pass' });
    await putResult('A02', { decision: 'fail' });

    const response = await publish();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ publishedIds: ['A01', 'A02'] });

    const mine = await notifications('studentA');
    expect(mine.status).toBe(200);
    expect(mine.body.unreadCount).toBe(2);
    expect(mine.body.items).toEqual([
      {
        id: 'nt-A02',
        accountId: 'ap-minhanh',
        applicationId: 'A02',
        message: 'The result for application A02 has been published: Fail.',
        createdAt: expect.stringMatching(INSTANT),
        readAt: null,
      },
      {
        id: 'nt-A01',
        accountId: 'ap-minhanh',
        applicationId: 'A01',
        message: 'The result for application A01 has been published: Pass.',
        createdAt: expect.stringMatching(INSTANT),
        readAt: null,
      },
    ]);
    // A03 had no recorded result, so nobody is told anything about it.
    expect((await notifications('studentB')).body).toEqual({ items: [], unreadCount: 0 });
  });

  it('R8 the notification time equals the published time of the result', async () => {
    await openingRequests();
    await putResult('A01', { decision: 'pass' });
    await publish();

    const row = (await get('/results')).body.rows[0];
    const notice = (await notifications('studentA')).body.items[0];

    expect(notice.createdAt).toBe(row.publishedAt);
  });

  it('R8 publishing twice creates no second notification and returns an empty list', async () => {
    await openingRequests();
    await putResult('A01', { decision: 'pass' });

    expect((await publish()).body).toEqual({ publishedIds: ['A01'] });
    const again = await publish();

    expect(again.status).toBe(200);
    expect(again.body).toEqual({ publishedIds: [] });
    const { rows } = await pool.query('SELECT 1 FROM notifications');
    expect(rows).toHaveLength(1);
  });

  it('R8 a result recorded after a first publication is published by the next one', async () => {
    await openingRequests();
    await putResult('A01', { decision: 'pass' });
    expect((await publish()).body).toEqual({ publishedIds: ['A01'] });

    await putResult('A02', { decision: 'fail' });

    expect((await publish()).body).toEqual({ publishedIds: ['A02'] });
    expect((await notifications('studentA')).body.items).toHaveLength(2);
  });

  it('R8 two publications sent at once publish every result exactly once', async () => {
    await openingRequests();
    await putResult('A01', { decision: 'pass' });
    await putResult('A02', { decision: 'fail' });

    const [first, second] = await Promise.all([publish(), publish()]);

    expect([first.status, second.status]).toEqual([200, 200]);
    expect([...first.body.publishedIds, ...second.body.publishedIds].sort()).toEqual([
      'A01',
      'A02',
    ]);
    const { rows } = await pool.query('SELECT 1 FROM notifications');
    expect(rows).toHaveLength(2);
  });

  it('R8 publishing a campaign that never had a recorded result returns 409 NO_RECORDED_RESULTS', async () => {
    await openingRequests();

    const response = await publish();

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('NO_RECORDED_RESULTS');
    expect((await pool.query('SELECT 1 FROM notifications')).rowCount).toBe(0);
  });

  it('R8 an unknown campaign returns 404 CAMPAIGN_NOT_FOUND', async () => {
    const response = await request(app)
      .post('/api/campaigns/cmp-unknown/results/publish')
      .set('Authorization', as('exec'));

    expect(response.status).toBe(404);
    expect(response.body.code).toBe('CAMPAIGN_NOT_FOUND');
  });

  it('R8 the applicant sees a result only after it is published', async () => {
    await openingRequests();
    await putResult('A01', { decision: 'pass' });
    await putResult('A02', { decision: 'fail' });
    const mine = () =>
      request(app)
        .get('/api/me/applications?campaignId=cmp-2026-hk1')
        .set('Authorization', as('studentA'));

    const before = await mine();
    expect(before.body.items.map(({ result }) => result)).toEqual([null, null]);

    await publish();
    const after = await mine();

    expect(after.status).toBe(200);
    expect(after.body.items[0]).toMatchObject({
      id: 'A01',
      confirmedInterview: {
        interviewId: 'int-A01',
        start: '2026-12-02T09:00:00+07:00',
        end: '2026-12-02T09:30:00+07:00',
        roomName: 'A-201',
      },
      result: { decision: 'pass', publishedAt: expect.stringMatching(INSTANT) },
    });
    expect(after.body.items[1]).toMatchObject({
      id: 'A02',
      confirmedInterview: { interviewId: 'int-A02', roomName: 'B-105' },
      result: { decision: 'fail' },
    });
    // studentB's application A03 has no published result.
    const other = await request(app)
      .get('/api/me/applications?campaignId=cmp-2026-hk1')
      .set('Authorization', as('studentB'));
    expect(other.body.items.find(({ id }) => id === 'A03').result).toBeNull();
  });
});

describe('results endpoints are for the Executive only', () => {
  const calls = [
    ['GET', '/results'],
    ['GET', '/applications/A01/assessment'],
    ['PUT', '/applications/A01/final-result'],
    ['POST', '/results/publish'],
  ];

  it('R8 an applicant or an interviewer gets 403 ROLE_FORBIDDEN, no token gets 401, the Executive succeeds', async () => {
    await openingRequests();
    const send = (method, path, authorization) => {
      const call = request(app)[method.toLowerCase()](`${CAMPAIGN}${path}`);
      if (authorization) call.set('Authorization', authorization);
      return method === 'PUT' ? call.send({ decision: 'pass' }) : call;
    };

    for (const [method, path] of calls) {
      for (const user of ['studentA', 'int-content']) {
        const refused = await send(method, path, as(user));
        expect(refused.status, `${method} ${path} as ${user}`).toBe(403);
        expect(refused.body.code).toBe('ROLE_FORBIDDEN');
      }
      expect((await send(method, path)).status, `${method} ${path} without token`).toBe(401);
    }
    expect((await pool.query('SELECT 1 FROM final_results')).rowCount).toBe(0);

    expect((await send('GET', '/results', as('exec'))).status).toBe(200);
    expect((await send('GET', '/applications/A01/assessment', as('exec'))).status).toBe(200);
    expect((await send('PUT', '/applications/A01/final-result', as('exec'))).status).toBe(200);
    expect((await send('POST', '/results/publish', as('exec'))).status).toBe(200);
  });
});
