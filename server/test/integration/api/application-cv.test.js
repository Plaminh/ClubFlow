import { readFile, rename } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../../../src/app.js';
import { env } from '../../../src/config/env.js';
import { pool, resetDatabase } from '../../helpers/db.js';
import { tokenForSeedUser } from '../../helpers/tokens.js';

// docs/api/03-review-files.md (T046): GET /api/applications/{applicationId}/cv. The seed gives
// A01-A03 a stored `seed-aXX.pdf`; every test starts from the fresh seed, and the confirmation
// tests reuse the opening requests of docs/api/05-interviewer.md (T055/T048).

const seededCv = await readFile(new URL('../../../../mock/data/sample-cv.pdf', import.meta.url));

const CAMPAIGN = '/api/campaigns/cmp-2026-hk1';
const SETTINGS = {
  interviewDate: '2026-12-02',
  interviewWindow: { start: '09:00', end: '12:00' },
  slotMinutes: 30,
};

const as = (name) => `Bearer ${tokenForSeedUser(name)}`;
const get = (applicationId, user = 'exec') =>
  request(app).get(`/api/applications/${applicationId}/cv`).set('Authorization', as(user));
const post = (route, user = 'exec') =>
  request(app).post(`${CAMPAIGN}${route}`).set('Authorization', as(user));

// The opening requests up to the saved draft: close applications, shortlist A01-A03, generate
// and save. The draft already places int-A01 with iv-giahuy (int-content).
async function saveDraft() {
  expect((await post('/close-applications')).status).toBe(200);
  for (const id of ['A01', 'A02', 'A03']) {
    const decision = await post(`/applications/${id}/screening-decision`).send({
      decision: 'shortlisted',
    });
    expect(decision.status).toBe(200);
  }
  expect((await post('/schedule/draft/generate').send(SETTINGS)).status).toBe(200);
  expect((await post('/schedule/draft/save')).status).toBe(200);
}

// The confirmation places int-A01 with iv-giahuy (int-content) and int-A02/int-A03 with iv-comms.
async function confirmSchedule() {
  await saveDraft();
  expect((await post('/schedule/confirm')).status).toBe(200);
}

beforeEach(async () => {
  await resetDatabase();
});
afterAll(async () => {
  await resetDatabase();
  await pool.end();
});

describe('GET /api/applications/{applicationId}/cv (T046)', () => {
  it('S4 the owning applicant downloads the seeded PDF', async () => {
    const response = await get('A01', 'studentA');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('application/pdf');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['content-disposition']).toBe('inline; filename="cv.pdf"');
    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(Buffer.compare(response.body, seededCv)).toBe(0);
  });

  it("S4 another applicant's CV answers 404 APPLICATION_NOT_FOUND", async () => {
    const response = await get('A01', 'studentB');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: 'Application not found.',
      code: 'APPLICATION_NOT_FOUND',
    });
    expect(response.headers['content-type']).toMatch(/^application\/json/u);
  });

  it('S4 an unknown application answers 404 APPLICATION_NOT_FOUND', async () => {
    const response = await get('A99', 'studentA');

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ code: 'APPLICATION_NOT_FOUND' });
  });

  it('S4 a request with no token answers 401 INVALID_TOKEN', async () => {
    const response = await request(app).get('/api/applications/A01/cv');

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ code: 'INVALID_TOKEN' });
  });

  it('S4 a request with an invalid token answers 401 INVALID_TOKEN', async () => {
    const response = await request(app)
      .get('/api/applications/A01/cv')
      .set('Authorization', 'Bearer not-a-real-token');

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ code: 'INVALID_TOKEN' });
  });

  it('S4 an executive downloads any existing application', async () => {
    const response = await get('A03');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('application/pdf');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.compare(response.body, seededCv)).toBe(0);
  });

  it('S5 an assigned interviewer gets 404 before the schedule is confirmed', async () => {
    const response = await get('A01', 'int-content');

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ code: 'APPLICATION_NOT_FOUND' });
  });

  it('S5 an assigned interviewer gets 404 on a saved but unconfirmed schedule', async () => {
    await saveDraft();

    // The saved draft really has an assigned interviewer; only the status is not confirmed.
    const draft = await pool.query(
      `SELECT s.status, i.interviewer_id
       FROM schedules s
       JOIN interviews i ON i.campaign_id = s.campaign_id
       WHERE s.campaign_id = 'cmp-2026-hk1' AND i.id = 'int-A01'`,
    );
    expect(draft.rows[0]).toEqual({ status: 'draft', interviewer_id: 'iv-giahuy' });

    const response = await get('A01', 'int-content');

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ code: 'APPLICATION_NOT_FOUND' });
  });

  it('S5 an assigned interviewer downloads after confirmation', async () => {
    await confirmSchedule();

    const response = await get('A01', 'int-content');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('application/pdf');
    expect(Buffer.compare(response.body, seededCv)).toBe(0);
  });

  it('S5 an interviewer assigned to another application gets 404 after confirmation', async () => {
    await confirmSchedule();

    const response = await get('A01', 'int-comms');

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ code: 'APPLICATION_NOT_FOUND' });
  });

  it('S5 a missing stored file answers 404 APPLICATION_NOT_FOUND', async () => {
    const stored = path.join(path.resolve(env.uploadDir), 'seed-a01.pdf');
    const hidden = `${stored}.hidden`;
    await rename(stored, hidden);

    try {
      const response = await get('A01');

      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ code: 'APPLICATION_NOT_FOUND' });
      expect(response.headers['content-type']).toMatch(/^application\/json/u);
    } finally {
      await rename(hidden, stored);
    }
  });

  it('S5 a storage name outside UPLOAD_DIR answers 404 and serves no file', async () => {
    await pool.query(
      "UPDATE applications SET cv_storage_name = '../../package.json' WHERE id = 'A01'",
    );

    const response = await get('A01');

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ code: 'APPLICATION_NOT_FOUND' });
    expect(response.headers['content-type']).toMatch(/^application\/json/u);
  });

  it('S5 an unsafe stored file name cannot inject a header', async () => {
    await pool.query('UPDATE applications SET cv_file_name = $1 WHERE id = $2', [
      'evil"\r\nX-Injected: 1.pdf',
      'A01',
    ]);

    const response = await get('A01');

    expect(response.status).toBe(200);
    expect(response.headers['content-disposition']).toBe(
      'inline; filename="evilX-Injected: 1.pdf"',
    );
    expect(response.headers['x-injected']).toBeUndefined();

    // A non-ASCII name keeps an ASCII fallback and adds the RFC 5987 form.
    await pool.query('UPDATE applications SET cv_file_name = $1 WHERE id = $2', [
      'hồ sơ.pdf',
      'A01',
    ]);
    const unicode = await get('A01');

    expect(unicode.status).toBe(200);
    expect(unicode.headers['content-disposition']).toBe(
      `inline; filename="h s.pdf"; filename*=UTF-8''h%E1%BB%93%20s%C6%A1.pdf`,
    );
  });
});
