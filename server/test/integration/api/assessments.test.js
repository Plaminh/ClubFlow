import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import app from '../../../src/app.js';
import { pool, resetDatabase } from '../../helpers/db.js';
import { tokenForSeedUser } from '../../helpers/tokens.js';

// docs/api/05-interviewer.md, POST /api/interviews/{interviewId}/assessment (C10, rule R8).
// Every test starts from the fresh seed and builds the confirmed schedule through the API, as
// the contract's starting state says: close applications, shortlist A01-A03, generate, save and
// confirm. The confirmation creates int-A01 (iv-giahuy), int-A02 and int-A03 (iv-comms).

const CAMPAIGN = '/api/campaigns/cmp-2026-hk1';
const SETTINGS = {
  interviewDate: '2026-12-02',
  interviewWindow: { start: '09:00', end: '12:00' },
  slotMinutes: 30,
};

const as = (name) => `Bearer ${tokenForSeedUser(name)}`;
const post = (path, user = 'exec') =>
  request(app).post(`${CAMPAIGN}${path}`).set('Authorization', as(user));
const confirm = (user = 'exec') => post('/schedule/confirm', user);
const generate = () => post('/schedule/draft/generate').send(SETTINGS);
const save = () => post('/schedule/draft/save');
const decide = (id, decision) => post(`/applications/${id}/screening-decision`).send({ decision });
const submit = (interviewId, body, user = 'int-content') =>
  request(app)
    .post(`/api/interviews/${interviewId}/assessment`)
    .set('Authorization', as(user))
    .send(body);

// The opening requests: close applications, then shortlist A01, A02 and A03.
async function open() {
  expect((await post('/close-applications')).status).toBe(200);
  for (const id of ['A01', 'A02', 'A03'])
    expect((await decide(id, 'shortlisted')).status).toBe(200);
}

// A saved draft with every application assigned and no conflict: ready to confirm.
async function readyDraft() {
  await open();
  expect((await generate()).status).toBe(200);
  expect((await save()).body.canConfirm).toBe(true);
}

beforeEach(async () => {
  await resetDatabase();
});

describe('POST /api/interviews/{interviewId}/assessment (R8)', () => {
  it('R8 the assigned interviewer submits one assessment after confirmation', async () => {
    await readyDraft();
    expect((await confirm()).status).toBe(200);

    const response = await submit('int-A01', {
      notes: '  Clear examples and good collaboration.  ',
      recommendation: 'pass',
    });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: 'as-A01',
      interviewId: 'int-A01',
      interviewerId: 'iv-giahuy',
      notes: 'Clear examples and good collaboration.',
      recommendation: 'pass',
      submittedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+07:00$/u),
    });
  });

  it('R8 an assessment before confirmation returns 409 SCHEDULE_NOT_CONFIRMED', async () => {
    await readyDraft();

    const before = await submit('int-A01', { notes: 'Too early.' });
    expect(before.status).toBe(409);
    expect(before.body).toEqual({
      error: 'Schedule is not confirmed.',
      code: 'SCHEDULE_NOT_CONFIRMED',
    });

    // Nothing was stored before the confirmation: the same interview accepts one afterwards.
    expect((await confirm()).status).toBe(200);
    expect((await submit('int-A01', { notes: 'Now allowed.' })).status).toBe(201);
  });

  it('R8 a second assessment for the same interview returns 409 ASSESSMENT_ALREADY_SUBMITTED', async () => {
    await readyDraft();
    expect((await confirm()).status).toBe(200);

    expect((await submit('int-A01', { notes: 'First.' })).status).toBe(201);
    const second = await submit('int-A01', { notes: 'Second.', recommendation: 'fail' });

    expect(second.status).toBe(409);
    expect(second.body).toEqual({
      error: 'An assessment was already submitted.',
      code: 'ASSESSMENT_ALREADY_SUBMITTED',
    });
  });

  it('R8 two assessments sent at once: one is accepted and the other refused', async () => {
    await readyDraft();
    expect((await confirm()).status).toBe(200);

    const answers = await Promise.all([
      submit('int-A01', { notes: 'One.' }),
      submit('int-A01', { notes: 'Two.' }),
    ]);

    expect(answers.map((answer) => answer.status).sort()).toEqual([201, 409]);
    const refused = answers.find((answer) => answer.status === 409);
    expect(refused.body.code).toBe('ASSESSMENT_ALREADY_SUBMITTED');
  });

  it('R8 an interviewer not assigned to the interview gets 404 INTERVIEW_NOT_FOUND', async () => {
    await readyDraft();
    expect((await confirm()).status).toBe(200);

    const other = await submit('int-A01', { notes: 'Not mine.' }, 'int-comms');
    expect(other.status).toBe(404);
    expect(other.body).toEqual({
      error: 'Interview not found.',
      code: 'INTERVIEW_NOT_FOUND',
    });

    const unknown = await submit('int-A99', { notes: 'Unknown.' });
    expect(unknown.status).toBe(404);
    expect(unknown.body.code).toBe('INTERVIEW_NOT_FOUND');

    // The other interviewer still submits their own interview.
    expect((await submit('int-A02', { notes: 'Mine.' }, 'int-comms')).status).toBe(201);
  });

  it('R8 only an interviewer may submit and a token is required', async () => {
    await readyDraft();
    expect((await confirm()).status).toBe(200);

    const applicant = await submit('int-A01', { notes: 'No.' }, 'studentA');
    expect(applicant.status).toBe(403);
    expect(applicant.body.code).toBe('ROLE_FORBIDDEN');

    const executive = await submit('int-A01', { notes: 'No.' }, 'exec');
    expect(executive.status).toBe(403);
    expect(executive.body.code).toBe('ROLE_FORBIDDEN');

    const anonymous = await request(app)
      .post('/api/interviews/int-A01/assessment')
      .send({ notes: 'No.' });
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.code).toBe('INVALID_TOKEN');
  });

  it('R8 notes are required, trimmed, and at most 2000 characters', async () => {
    await readyDraft();
    expect((await confirm()).status).toBe(200);

    for (const body of [{}, { notes: '   ' }]) {
      const response = await submit('int-A01', body);
      expect(response.status).toBe(400);
      expect(response.body.code).toBe('VALIDATION_ERROR');
      expect(response.body.fieldErrors.notes).toBe('Notes are required.');
    }

    const tooLong = await submit('int-A01', { notes: 'x'.repeat(2001) });
    expect(tooLong.status).toBe(400);
    expect(tooLong.body.fieldErrors.notes).toBe('Notes must be 2000 characters or fewer.');

    const atLimit = await submit('int-A01', { notes: `  ${'x'.repeat(2000)}  ` });
    expect(atLimit.status).toBe(201);
    expect(atLimit.body.notes).toHaveLength(2000);
  });

  it('R8 recommendation is optional pass, fail, or null', async () => {
    await readyDraft();
    expect((await confirm()).status).toBe(200);

    const invalid = await submit('int-A01', { notes: 'Bad.', recommendation: 'maybe' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.fieldErrors.recommendation).toBe('Recommendation must be pass or fail.');

    const nullish = await submit('int-A01', { notes: 'Null.', recommendation: null });
    expect(nullish.status).toBe(201);
    expect(nullish.body.recommendation).toBeNull();

    const omitted = await submit('int-A02', { notes: 'Omitted.' }, 'int-comms');
    expect(omitted.status).toBe(201);
    expect(omitted.body.recommendation).toBeNull();

    const failed = await submit('int-A03', { notes: 'Fail.', recommendation: 'fail' }, 'int-comms');
    expect(failed.status).toBe(201);
    expect(failed.body).toMatchObject({
      id: 'as-A03',
      interviewerId: 'iv-comms',
      recommendation: 'fail',
    });
  });

  it('R8 the interviewer id comes from the token, not the request body', async () => {
    await readyDraft();
    expect((await confirm()).status).toBe(200);

    const response = await submit('int-A01', {
      notes: 'Identity comes from the token.',
      interviewerId: 'iv-comms',
    });

    expect(response.status).toBe(201);
    expect(response.body.interviewerId).toBe('iv-giahuy');
  });

  it('R8 a refused duplicate leaves the stored assessment unchanged', async () => {
    await readyDraft();
    expect((await confirm()).status).toBe(200);

    const first = await submit('int-A01', {
      notes: 'The original assessment.',
      recommendation: 'pass',
    });
    expect(first.status).toBe(201);

    const stored = async () => {
      const { rows } = await pool.query(
        'SELECT notes, recommendation, submitted_at FROM assessments WHERE interview_id = $1',
        ['int-A01'],
      );
      return rows[0];
    };
    const before = await stored();

    const duplicate = await submit('int-A01', {
      notes: 'A different assessment.',
      recommendation: 'fail',
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('ASSESSMENT_ALREADY_SUBMITTED');

    expect(await stored()).toEqual(before);
  });
});
