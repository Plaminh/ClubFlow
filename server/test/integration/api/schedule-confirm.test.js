import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import app from '../../../src/app.js';
import { resetDatabase } from '../../helpers/db.js';
import { tokenForSeedUser } from '../../helpers/tokens.js';

// docs/api/04-scheduling.md, POST .../schedule/confirm (C9, rule R7). Every test starts from the
// fresh seed: applications open, A01, A02 and A03 pending review.

const CAMPAIGN = '/api/campaigns/cmp-2026-hk1';
const SETTINGS = {
  interviewDate: '2026-12-02',
  interviewWindow: { start: '09:00', end: '12:00' },
  slotMinutes: 30,
};
const at = (time) => `2026-12-02T${time}:00+07:00`;

const as = (name) => `Bearer ${tokenForSeedUser(name)}`;
const post = (path, user = 'exec') =>
  request(app).post(`${CAMPAIGN}${path}`).set('Authorization', as(user));
const confirm = (user = 'exec') => post('/schedule/confirm', user);
const generate = (body = SETTINGS) => post('/schedule/draft/generate').send(body);
const save = () => post('/schedule/draft/save');
const editRow = (applicationId, body) =>
  request(app)
    .patch(`${CAMPAIGN}/schedule/draft/rows/${applicationId}`)
    .set('Authorization', as('exec'))
    .send(body);
const getSchedule = () => request(app).get(`${CAMPAIGN}/schedule`).set('Authorization', as('exec'));
const getCampaign = () => request(app).get(CAMPAIGN).set('Authorization', as('exec'));
const decide = (id, decision) => post(`/applications/${id}/screening-decision`).send({ decision });
const saveNote = (id, note) =>
  request(app)
    .patch(`${CAMPAIGN}/applications/${id}/private-note`)
    .set('Authorization', as('exec'))
    .send({ note });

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

const LABELS = {
  APPLICATIONS_CLOSED: 'Applications are closed',
  ALL_REVIEWED: 'All applications are reviewed',
  DRAFT_SAVED: 'Draft changes are saved',
  ALL_ASSIGNED: 'Every shortlisted application is assigned',
  NO_CONFLICTS: 'No conflicts remain',
};
const conditions = (...entries) =>
  entries.map(([code, met, detail]) => ({ code, label: LABELS[code], met, detail }));
const ALL_MET = conditions(
  ['APPLICATIONS_CLOSED', true, 'Closed.'],
  ['ALL_REVIEWED', true, '3 of 3 applications reviewed.'],
  ['DRAFT_SAVED', true, 'Saved.'],
  ['ALL_ASSIGNED', true, '3 of 3 assigned.'],
  ['NO_CONFLICTS', true, 'No conflicts.'],
);

// What the generated draft places (contract: A01 09:00, A02 09:30, A03 10:00), once confirmed.
const A01 = {
  interviewId: 'int-A01',
  applicationId: 'A01',
  applicantId: 'ap-minhanh',
  applicantName: 'Nguyen Minh Anh',
  positionId: 'pos-content',
  positionName: 'Content',
  availabilityText: '09:00-10:00, 10:00-11:00',
  start: at('09:00'),
  end: at('09:30'),
  interviewerId: 'iv-giahuy',
  interviewerName: 'Gia Huy',
  roomId: 'room-a201',
  roomName: 'A-201',
  status: 'confirmed',
  reasons: [],
  conflictWith: [],
};
const A02 = {
  ...A01,
  interviewId: 'int-A02',
  applicationId: 'A02',
  positionId: 'pos-comms',
  positionName: 'Communications',
  start: at('09:30'),
  end: at('10:00'),
  interviewerId: 'iv-comms',
  interviewerName: 'Linh Tran',
};
const A03 = {
  ...A02,
  interviewId: 'int-A03',
  applicationId: 'A03',
  applicantId: 'ap-quocbao',
  applicantName: 'Pham Quoc Bao',
  availabilityText: '10:00-11:00',
  start: at('10:00'),
  end: at('10:30'),
};

const SETUP = {
  interviewDate: '2026-12-02',
  interviewWindow: { start: '09:00', end: '12:00' },
  slotMinutes: 30,
  roomIds: ['room-a201', 'room-b105'],
  assignments: [
    {
      interviewerId: 'iv-giahuy',
      positionIds: ['pos-content'],
      availability: [{ start: at('09:00'), end: at('12:00') }],
    },
    {
      interviewerId: 'iv-comms',
      positionIds: ['pos-comms'],
      availability: [{ start: at('09:00'), end: at('12:00') }],
    },
  ],
};

beforeEach(async () => {
  await resetDatabase();
});

describe('POST /api/campaigns/{campaignId}/schedule/confirm refuses what is not ready', () => {
  it('R7 confirm with an unsaved or unassigned draft returns 409 SCHEDULE_NOT_READY', async () => {
    await open();
    await generate();

    const unsaved = await confirm();
    expect(unsaved.status).toBe(409);
    expect(unsaved.body).toEqual({
      error: 'Schedule cannot be confirmed.',
      code: 'SCHEDULE_NOT_READY',
      details: {
        conditions: conditions(
          ['APPLICATIONS_CLOSED', true, 'Closed.'],
          ['ALL_REVIEWED', true, '3 of 3 applications reviewed.'],
          ['DRAFT_SAVED', false, 'Unsaved generated draft.'],
          ['ALL_ASSIGNED', true, '3 of 3 assigned.'],
          ['NO_CONFLICTS', true, 'No conflicts.'],
        ),
      },
    });

    // A03 is only free from 10:00, so a 09:00-10:00 window leaves it unassigned, even when saved.
    await generate({ ...SETTINGS, interviewWindow: { start: '09:00', end: '10:00' } });
    await save();
    const unassigned = await confirm();
    expect(unassigned.status).toBe(409);
    expect(unassigned.body.code).toBe('SCHEDULE_NOT_READY');
    expect(unassigned.body.details.conditions).toContainEqual({
      code: 'ALL_ASSIGNED',
      label: LABELS.ALL_ASSIGNED,
      met: false,
      detail: 'A03 is unassigned.',
    });

    // A refused confirmation changes nothing: the draft is still a draft.
    expect((await getSchedule()).body).toMatchObject({ status: 'draft', confirmedAt: null });
  });

  it('R7 confirm with a conflict names the applications that block it', async () => {
    await open();
    await generate();
    await editRow('A02', { start: at('09:00'), interviewerId: 'iv-comms', roomId: 'room-b105' });
    await save();

    const response = await confirm();
    expect(response.status).toBe(409);
    expect(response.body.code).toBe('SCHEDULE_NOT_READY');
    expect(response.body.details.conditions).toEqual(
      conditions(
        ['APPLICATIONS_CLOSED', true, 'Closed.'],
        ['ALL_REVIEWED', true, '3 of 3 applications reviewed.'],
        ['DRAFT_SAVED', true, 'Saved.'],
        ['ALL_ASSIGNED', true, '3 of 3 assigned.'],
        ['NO_CONFLICTS', false, 'A01 and A02 conflict.'],
      ),
    );
  });

  it('R7 confirm before applications are closed and reviewed, or before any draft, returns 409 SCHEDULE_NOT_READY', async () => {
    const response = await confirm();

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('SCHEDULE_NOT_READY');
    expect(response.body.details.conditions).toEqual(
      conditions(
        ['APPLICATIONS_CLOSED', false, 'Applications remain open.'],
        ['ALL_REVIEWED', false, '0 of 3 applications reviewed.'],
        ['DRAFT_SAVED', false, 'Generate and save a draft.'],
        ['ALL_ASSIGNED', false, '0 shortlisted applications need assignments.'],
        ['NO_CONFLICTS', false, 'Generate and review a draft.'],
      ),
    );
    expect((await getSchedule()).body.status).toBe('none');
  });
});

describe('POST /api/campaigns/{campaignId}/schedule/confirm', () => {
  it('R7 confirm on a saved draft with every application assigned and no conflict returns 200 and every row is confirmed', async () => {
    await readyDraft();
    const response = await confirm();

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      status: 'confirmed',
      dirty: false,
      canConfirm: false,
      summary: { total: 3, proposed: 0, conflict: 0, unassigned: 0 },
      conditions: ALL_MET,
      rows: [A01, A02, A03],
    });
    expect(response.body.confirmedAt).toEqual(expect.any(String));

    // The confirmation is stored: the next read shows it.
    const read = await getSchedule();
    expect(read.body).toMatchObject({
      status: 'confirmed',
      canConfirm: false,
      rows: [A01, A02, A03],
    });
    expect(read.body.confirmedAt).toBe(response.body.confirmedAt);
  });

  it('R7 a second confirm returns 409 SCHEDULE_ALREADY_CONFIRMED', async () => {
    await readyDraft();
    const first = await confirm();
    expect(first.status).toBe(200);

    const second = await confirm();
    expect(second.status).toBe(409);
    expect(second.body).toEqual({
      error: 'Schedule is already confirmed.',
      code: 'SCHEDULE_ALREADY_CONFIRMED',
    });
    expect((await getSchedule()).body.confirmedAt).toBe(first.body.confirmedAt);
  });

  it('R7 two confirmations sent at once: one is confirmed, the other is refused', async () => {
    await readyDraft();
    const answers = await Promise.all([confirm(), confirm()]);

    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409]);
    const refused = answers.find((answer) => answer.status === 409);
    expect(refused.body.code).toBe('SCHEDULE_ALREADY_CONFIRMED');
  });

  it('R7 only the executive confirms, and an unknown campaign is 404', async () => {
    await readyDraft();

    const applicant = await confirm('studentA');
    expect(applicant.status).toBe(403);
    expect(applicant.body.code).toBe('ROLE_FORBIDDEN');
    expect((await confirm('int-content')).status).toBe(403);
    const anonymous = await request(app).post(`${CAMPAIGN}/schedule/confirm`);
    expect(anonymous.status).toBe(401);
    const unknown = await request(app)
      .post('/api/campaigns/cmp-9999-hk1/schedule/confirm')
      .set('Authorization', as('exec'));
    expect(unknown.status).toBe(404);
    expect(unknown.body.code).toBe('CAMPAIGN_NOT_FOUND');
    expect((await getSchedule()).body.status).toBe('draft');

    expect((await confirm()).status).toBe(200);
  });
});

describe('a confirmed schedule locks the schedule, screening and campaign (R7)', () => {
  beforeEach(async () => {
    await readyDraft();
    expect((await confirm()).status).toBe(200);
  });

  it('R7 generating after confirmation returns 409 SCHEDULE_CONFIRMED', async () => {
    const generated = await generate();
    expect(generated.status).toBe(409);
    expect(generated.body).toEqual({
      error: 'Schedule is already confirmed.',
      code: 'SCHEDULE_CONFIRMED',
    });

    const edited = await editRow('A01', {
      start: at('11:00'),
      interviewerId: 'iv-giahuy',
      roomId: 'room-a201',
    });
    expect(edited.status).toBe(409);
    expect(edited.body.code).toBe('SCHEDULE_CONFIRMED');
    expect((await save()).body.code).toBe('SCHEDULE_CONFIRMED');
    expect((await getSchedule()).body.rows).toEqual([A01, A02, A03]);
  });

  it('R7 a screening decision or private note after confirmation returns 409 SCHEDULE_CONFIRMED', async () => {
    const decision = await decide('A01', 'rejected');
    expect(decision.status).toBe(409);
    expect(decision.body.code).toBe('SCHEDULE_CONFIRMED');

    const note = await saveNote('A01', 'Changed my mind.');
    expect(note.status).toBe(409);
    expect(note.body.code).toBe('SCHEDULE_CONFIRMED');

    // An application that does not exist is still 404, not a lock refusal.
    expect((await decide('A99', 'rejected')).status).toBe(404);

    const detail = await request(app)
      .get(`${CAMPAIGN}/applications/A01`)
      .set('Authorization', as('exec'));
    expect(detail.body).toMatchObject({ screeningStatus: 'shortlisted', locked: true });
  });

  it('R7 editing the campaign, removing a position, changing the interview setup or closing applications after confirmation returns 409', async () => {
    const edited = await request(app)
      .patch(CAMPAIGN)
      .set('Authorization', as('exec'))
      .send({ closesOn: '2026-12-01' });
    expect(edited.status).toBe(409);
    expect(edited.body.code).toBe('CAMPAIGN_CONFIRMED');

    const removed = await request(app)
      .delete(`${CAMPAIGN}/positions/pos-content`)
      .set('Authorization', as('exec'));
    expect(removed.status).toBe(409);
    expect(removed.body.code).toBe('CAMPAIGN_CONFIRMED');

    const setup = await request(app)
      .patch(`${CAMPAIGN}/interview-setup`)
      .set('Authorization', as('exec'))
      .send(SETUP);
    expect(setup.status).toBe(409);
    expect(setup.body.code).toBe('CAMPAIGN_CONFIRMED');

    const closed = await post('/close-applications');
    expect(closed.status).toBe(409);
    expect(closed.body.code).toBe('CAMPAIGN_LOCKED');
  });

  it('R7 the campaign view shows the confirmed lock', async () => {
    const view = await getCampaign();

    expect(view.status).toBe(200);
    expect(view.body).toMatchObject({
      locked: true,
      lockReason: 'scheduleConfirmed',
      interviewSetup: { locked: true, lockReason: 'scheduleConfirmed' },
    });
  });
});
