import request from 'supertest';
import app from '../../../src/app.js';
import { resetDatabase, snapshotDatabase } from '../../helpers/db.js';
import { tokenForSeedUser } from '../../helpers/tokens.js';

// docs/api/03-review-files.md (C7): the Executive application review. Every test starts from
// the fresh seed: A01 and A02 (Student A), A03 (Student B), all pending review, the note on A01.

const SEED_NOTE = 'Internal screening note: strong writing sample; ask about weekly availability.';
const BASE = '/api/campaigns/cmp-2026-hk1/applications';

const as = (name) => `Bearer ${tokenForSeedUser(name)}`;

const list = (query = {}, user = 'exec') =>
  request(app).get(BASE).query(query).set('Authorization', as(user));
const detail = (id, campaignId = 'cmp-2026-hk1', user = 'exec') =>
  request(app)
    .get(`/api/campaigns/${campaignId}/applications/${id}`)
    .set('Authorization', as(user));
const saveNote = (id, note, campaignId = 'cmp-2026-hk1', user = 'exec') =>
  request(app)
    .patch(`/api/campaigns/${campaignId}/applications/${id}/private-note`)
    .set('Authorization', as(user))
    .send({ note });
const decide = (id, decision, campaignId = 'cmp-2026-hk1', user = 'exec') =>
  request(app)
    .post(`/api/campaigns/${campaignId}/applications/${id}/screening-decision`)
    .set('Authorization', as(user))
    .send({ decision });
const csv = (query = {}) =>
  request(app)
    .get('/api/campaigns/cmp-2026-hk1/applications.csv')
    .query(query)
    .set('Authorization', as('exec'));

const SUMMARIES = [
  {
    id: 'A01',
    applicantId: 'ap-minhanh',
    applicantName: 'Nguyen Minh Anh',
    positionId: 'pos-content',
    positionName: 'Content',
    submittedAt: '2026-11-17T09:10:00+07:00',
    screeningStatus: 'pendingReview',
  },
  {
    id: 'A02',
    applicantId: 'ap-minhanh',
    applicantName: 'Nguyen Minh Anh',
    positionId: 'pos-comms',
    positionName: 'Communications',
    submittedAt: '2026-11-17T09:12:00+07:00',
    screeningStatus: 'pendingReview',
  },
  {
    id: 'A03',
    applicantId: 'ap-quocbao',
    applicantName: 'Pham Quoc Bao',
    positionId: 'pos-comms',
    positionName: 'Communications',
    submittedAt: '2026-11-17T09:14:00+07:00',
    screeningStatus: 'pendingReview',
  },
];
const ALL_PENDING = {
  applications: 3,
  applicants: 2,
  pendingReview: 3,
  shortlisted: 0,
  rejected: 0,
};
const EMPTY = { applications: 0, applicants: 0, pendingReview: 0, shortlisted: 0, rejected: 0 };

async function createOtherCampaign() {
  const created = await request(app)
    .post('/api/campaigns')
    .set('Authorization', as('exec'))
    .send({
      name: 'ClubFlow 2027 Recruitment',
      interviewDate: '2027-02-01',
      interviewWindow: { start: '09:00', end: '12:00' },
      slotMinutes: 30,
    });
  expect(created.status).toBe(201);
  return created.body.campaign.id;
}

beforeEach(async () => {
  await resetDatabase();
});

describe('Executive application list (C7)', () => {
  it('lists the seeded applications oldest first with campaign statistics and positions', async () => {
    const response = await list({ sort: 'oldest', page: 1, pageSize: 5 });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      items: SUMMARIES,
      total: 3,
      page: 1,
      pageSize: 5,
      pageCount: 1,
      stats: { campaign: ALL_PENDING, filtered: ALL_PENDING, isFiltered: false },
      positions: [
        { id: 'pos-content', name: 'Content' },
        { id: 'pos-comms', name: 'Communications' },
      ],
    });
  });

  it('sorts newest first by default', async () => {
    const response = await list();

    expect(response.status).toBe(200);
    expect(response.body.items.map((item) => item.id)).toEqual(['A03', 'A02', 'A01']);
    expect(response.body).toMatchObject({ page: 1, pageSize: 5 });
  });

  it('filters by search, position and status with filter-aware statistics', async () => {
    const byName = await list({ search: 'quoc bao' });
    expect(byName.status).toBe(200);
    expect(byName.body.items.map((item) => item.id)).toEqual(['A03']);
    expect(byName.body.stats).toEqual({
      campaign: ALL_PENDING,
      filtered: { applications: 1, applicants: 1, pendingReview: 1, shortlisted: 0, rejected: 0 },
      isFiltered: true,
    });

    const byId = await list({ search: 'a02' });
    expect(byId.body.items.map((item) => item.id)).toEqual(['A02']);

    const byPosition = await list({ positionId: 'pos-comms', sort: 'oldest' });
    expect(byPosition.body.items.map((item) => item.id)).toEqual(['A02', 'A03']);
    expect(byPosition.body.stats.filtered).toMatchObject({ applications: 2, applicants: 2 });

    expect((await decide('A01', 'shortlisted')).status).toBe(200);
    const byStatus = await list({ status: 'shortlisted' });
    expect(byStatus.body.items.map((item) => item.id)).toEqual(['A01']);
    expect(byStatus.body.stats.campaign).toEqual({
      ...ALL_PENDING,
      pendingReview: 2,
      shortlisted: 1,
    });
  });

  it('pages the results and returns an empty page with zero filtered counts', async () => {
    const second = await list({ sort: 'oldest', page: 2, pageSize: 2 });
    expect(second.status).toBe(200);
    expect(second.body).toMatchObject({ total: 3, page: 2, pageSize: 2, pageCount: 2 });
    expect(second.body.items.map((item) => item.id)).toEqual(['A03']);

    const none = await list({ status: 'rejected' });
    expect(none.status).toBe(200);
    expect(none.body).toMatchObject({ items: [], total: 0, pageCount: 0 });
    expect(none.body.stats).toEqual({ campaign: ALL_PENDING, filtered: EMPTY, isFiltered: true });
  });

  it('refuses page and pageSize outside their limits with 400 INVALID_QUERY', async () => {
    for (const query of [
      { page: 0 },
      { pageSize: 51 },
      { pageSize: 'all' },
      { search: 'x'.repeat(101) },
    ]) {
      const response = await list(query);
      expect(response.status, JSON.stringify(query)).toBe(400);
      expect(response.body.code).toBe('INVALID_QUERY');
    }
    expect((await list({ pageSize: 50 })).status).toBe(200);
  });

  it('returns 404 CAMPAIGN_NOT_FOUND for an unknown campaign', async () => {
    const response = await request(app)
      .get('/api/campaigns/cmp-unknown/applications')
      .set('Authorization', as('exec'));

    expect(response.status).toBe(404);
    expect(response.body.code).toBe('CAMPAIGN_NOT_FOUND');
  });
});

describe('Executive application detail and private note (C7)', () => {
  it('returns the A01 detail with its snapshot, CV, seeded note and sibling', async () => {
    const response = await detail('A01');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      ...SUMMARIES[0],
      student: {
        name: 'Nguyen Minh Anh',
        studentId: '26DEMO0142',
        email: 'minh.anh@demo.example',
        faculty: 'Information Technology',
        year: 'Year 2',
      },
      availabilityText: '09:00-10:00, 10:00-11:00',
      cv: { fileName: 'cv.pdf', downloadPath: '/api/applications/A01/cv' },
      reviewedAt: null,
      privateNote: SEED_NOTE,
      siblingIds: ['A02'],
      locked: false,
    });
    expect(response.body.sop).toEqual(expect.any(String));
    expect(response.body.cv.sizeBytes).toBeGreaterThan(0);
  });

  it('saves the private note and shows it in the detail', async () => {
    const note = 'Ask for a concrete example of cross-team content planning.';
    const saved = await saveNote('A01', note);

    expect(saved.status).toBe(200);
    expect(saved.body).toEqual({
      id: 'A01',
      privateNote: note,
      screeningStatus: 'pendingReview',
      locked: false,
    });
    expect((await detail('A01')).body.privateNote).toBe(note);
    expect((await saveNote('A01', '')).body.privateNote).toBe('');
  });

  it('refuses a missing or too long note with 400 VALIDATION_ERROR and keeps the note', async () => {
    const missing = await request(app)
      .patch(`${BASE}/A01/private-note`)
      .set('Authorization', as('exec'))
      .send({});
    expect(missing.status).toBe(400);
    expect(missing.body).toMatchObject({
      code: 'VALIDATION_ERROR',
      fieldErrors: { note: expect.any(String) },
    });

    const long = await saveNote('A01', 'x'.repeat(2001));
    expect(long.status).toBe(400);
    expect(long.body.fieldErrors.note).toEqual(expect.any(String));

    expect((await saveNote('A01', 'x'.repeat(2000))).status).toBe(200);
  });
});

describe('Screening decisions (C7, R4)', () => {
  it('R4 shortlisting A01 changes only A01 and leaves A02 pending review', async () => {
    const response = await decide('A01', 'shortlisted');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: 'A01',
      screeningStatus: 'shortlisted',
      reviewedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+07:00$/),
    });
    expect((await detail('A01')).body).toMatchObject({ screeningStatus: 'shortlisted' });
    expect((await detail('A02')).body).toMatchObject({
      screeningStatus: 'pendingReview',
      reviewedAt: null,
    });
    expect((await detail('A03')).body.screeningStatus).toBe('pendingReview');
  });

  it('R4 rejecting A02 leaves A01 as it was', async () => {
    expect((await decide('A02', 'rejected')).body.screeningStatus).toBe('rejected');

    expect((await detail('A01')).body).toMatchObject({
      screeningStatus: 'pendingReview',
      reviewedAt: null,
      privateNote: SEED_NOTE,
    });
  });

  it('R4 a second decision on A01 returns 409 SCREENING_ALREADY_DECIDED and A01 stays shortlisted', async () => {
    expect((await decide('A01', 'shortlisted')).status).toBe(200);

    const again = await decide('A01', 'rejected');

    expect(again.status).toBe(409);
    expect(again.body).toEqual({
      error: 'Screening has already been decided.',
      code: 'SCREENING_ALREADY_DECIDED',
    });
    expect((await detail('A01')).body.screeningStatus).toBe('shortlisted');
  });

  it('R4 the internal note stays with the application it was written on', async () => {
    const note = 'Only for A02.';
    expect((await saveNote('A02', note)).status).toBe(200);
    expect((await decide('A01', 'shortlisted')).status).toBe(200);

    expect((await detail('A01')).body.privateNote).toBe(SEED_NOTE);
    expect((await detail('A02')).body.privateNote).toBe(note);
    expect((await detail('A03')).body.privateNote).toBe('');
  });

  it('R4 a decision other than shortlisted or rejected returns 400 and A01 stays pending', async () => {
    for (const decision of ['pendingReview', 'accepted', undefined]) {
      const response = await decide('A01', decision);
      expect(response.status).toBe(400);
      expect(response.body.code).toBe('VALIDATION_ERROR');
    }
    expect((await detail('A01')).body.screeningStatus).toBe('pendingReview');
    expect((await decide('A01', 'rejected')).status).toBe(200);
  });
});

describe('CSV export (C7)', () => {
  it('exports the filtered list without CV content or private notes', async () => {
    for (const id of ['A01', 'A02', 'A03']) {
      expect((await decide(id, 'shortlisted')).status).toBe(200);
    }

    const response = await csv({ status: 'shortlisted', sort: 'oldest' });

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(response.headers['content-disposition']).toBe(
      'attachment; filename="clubflow-applications.csv"',
    );
    expect(response.text).toBe(
      [
        'Application ID,Applicant,Student ID,Email,Position,Submitted At,Status',
        'A01,Nguyen Minh Anh,26DEMO0142,minh.anh@demo.example,Content,2026-11-17T09:10:00+07:00,shortlisted',
        'A02,Nguyen Minh Anh,26DEMO0142,minh.anh@demo.example,Communications,2026-11-17T09:12:00+07:00,shortlisted',
        'A03,Pham Quoc Bao,26DEMO0177,quoc.bao@demo.example,Communications,2026-11-17T09:14:00+07:00,shortlisted',
        '',
      ].join('\n'),
    );
    expect(response.text).not.toContain(SEED_NOTE);
  });

  it('returns the header row only for an empty filter', async () => {
    const response = await csv({ status: 'rejected' });

    expect(response.status).toBe(200);
    expect(response.text).toBe(
      'Application ID,Applicant,Student ID,Email,Position,Submitted At,Status\n',
    );
  });
});

describe('S1 search, filter and sort in the executive review', () => {
  it('S1 sort by an unknown field returns 400', async () => {
    for (const sort of ['student_name', 'submitted_at; DROP TABLE users; --', "' OR '1'='1"]) {
      const response = await list({ sort });
      expect(response.status, sort).toBe(400);
      expect(response.body.code).toBe('INVALID_QUERY');
    }
    expect((await csv({ sort: 'id' })).status).toBe(400);
    expect((await list({ sort: 'oldest' })).status).toBe(200);
  });

  it('S1 an injection string in search returns no extra rows', async () => {
    for (const search of ["' OR '1'='1", "'; DROP TABLE users; --", '%', '_', '\\']) {
      const response = await list({ search });
      expect(response.status, search).toBe(200);
      expect(response.body.items, search).toEqual([]);
      expect(response.body.stats.filtered, search).toEqual(EMPTY);

      const exported = await csv({ search });
      expect(exported.status, search).toBe(200);
      expect(exported.text.trim().split('\n'), search).toHaveLength(1);
    }
    // The users table is still there and the list still answers.
    expect((await list()).body.total).toBe(3);
    const signIn = await request(app)
      .post('/api/auth/login')
      .send({ username: 'exec', password: 'ClubFlowDemo!' });
    expect(signIn.status).toBe(200);
  });

  it('S1 an injection string in a filter returns no extra rows', async () => {
    const position = await list({ positionId: "' OR '1'='1" });
    expect(position.status).toBe(200);
    expect(position.body.items).toEqual([]);

    const status = await list({ status: "' OR '1'='1" });
    expect(status.status).toBe(400);
    expect(status.body.code).toBe('INVALID_QUERY');

    const object = await list({ 'status[$ne]': 'rejected', 'positionId[$ne]': '' });
    expect(object.status).toBe(200);
    expect(object.body.stats.isFiltered).toBe(false);
    expect(object.body.total).toBe(3);
  });

  it('S1 positionId injection returns no extra rows and keeps campaign statistics', async () => {
    for (const positionId of ["' OR '1'='1", "'; DROP TABLE applications; --", '%', '_', '\\']) {
      const response = await list({ positionId });

      expect(response.status, positionId).toBe(200);
      expect(response.body.items, positionId).toEqual([]);
      expect(response.body.total, positionId).toBe(0);
      expect(response.body.stats, positionId).toEqual({
        campaign: ALL_PENDING,
        filtered: EMPTY,
        isFiltered: true,
      });

      const exported = await csv({ positionId });
      expect(exported.status, positionId).toBe(200);
      expect(exported.text.trim().split('\n'), positionId).toHaveLength(1);
    }

    // Positive control: a real position still filters.
    const real = await list({ positionId: 'pos-comms', sort: 'oldest' });
    expect(real.status).toBe(200);
    expect(real.body.items.map((item) => item.id)).toEqual(['A02', 'A03']);
  });

  it('S1 injection in search or positionId cannot change campaign statistics or stored data', async () => {
    const before = await snapshotDatabase();
    const queries = [
      { search: "' OR '1'='1" },
      { search: "'; UPDATE applications SET screening_status = 'shortlisted'; --" },
      { positionId: "'; UPDATE applications SET private_note = 'pwned'; --" },
      { positionId: "'; DROP TABLE applications; --" },
    ];

    for (const query of queries) {
      const response = await list(query);
      const label = JSON.stringify(query);

      expect(response.status, label).toBe(200);
      expect(response.body.items, label).toEqual([]);
      expect(response.body.stats.campaign, label).toEqual(ALL_PENDING);
    }

    expect(await snapshotDatabase()).toEqual(before);
    expect((await detail('A01')).body).toMatchObject({
      screeningStatus: 'pendingReview',
      privateNote: SEED_NOTE,
    });
  });
});

describe('S4 executive review access', () => {
  it('S4 an application of another campaign returns 404 and nothing changes', async () => {
    const otherCampaignId = await createOtherCampaign();

    const read = await detail('A01', otherCampaignId);
    expect(read.status).toBe(404);
    expect(read.body).toMatchObject({ code: 'APPLICATION_NOT_FOUND' });
    expect(JSON.stringify(read.body)).not.toContain(SEED_NOTE);

    expect((await saveNote('A01', 'changed', otherCampaignId)).status).toBe(404);
    expect((await decide('A01', 'rejected', otherCampaignId)).status).toBe(404);

    const listed = await request(app)
      .get(`/api/campaigns/${otherCampaignId}/applications`)
      .set('Authorization', as('exec'));
    expect(listed.status).toBe(200);
    expect(listed.body.items).toEqual([]);

    expect((await detail('A01')).body).toMatchObject({
      screeningStatus: 'pendingReview',
      privateNote: SEED_NOTE,
    });
  });

  it('S4 an unknown application returns 404 APPLICATION_NOT_FOUND', async () => {
    for (const response of [
      await detail('A99'),
      await saveNote('A99', 'x'),
      await decide('A99', 'shortlisted'),
    ]) {
      expect(response.status).toBe(404);
      expect(response.body.code).toBe('APPLICATION_NOT_FOUND');
    }
    expect((await detail('A01')).status).toBe(200);
  });

  it('S4 applicants and interviewers get 403 and never the note on A01', async () => {
    for (const user of ['studentA', 'studentB', 'int-content', 'int-comms']) {
      const responses = [
        await list({}, user),
        await detail('A01', 'cmp-2026-hk1', user),
        await saveNote('A01', 'changed', 'cmp-2026-hk1', user),
        await decide('A01', 'rejected', 'cmp-2026-hk1', user),
        await request(app)
          .get('/api/campaigns/cmp-2026-hk1/applications.csv')
          .set('Authorization', as(user)),
      ];
      for (const response of responses) {
        expect(response.status, user).toBe(403);
        expect(response.body.code).toBe('ROLE_FORBIDDEN');
        expect(response.text).not.toContain(SEED_NOTE);
      }
    }

    expect((await detail('A01')).body).toMatchObject({
      screeningStatus: 'pendingReview',
      privateNote: SEED_NOTE,
    });
  });

  it('S4 without a token every review endpoint returns 401', async () => {
    const responses = [
      await request(app).get(BASE),
      await request(app).get(`${BASE}/A01`),
      await request(app).patch(`${BASE}/A01/private-note`).send({ note: 'x' }),
      await request(app).post(`${BASE}/A01/screening-decision`).send({ decision: 'rejected' }),
      await request(app).get('/api/campaigns/cmp-2026-hk1/applications.csv'),
    ];
    for (const response of responses) {
      expect(response.status).toBe(401);
      expect(response.body.code).toBe('INVALID_TOKEN');
    }
    expect((await list()).status).toBe(200);
  });
});
