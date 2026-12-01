import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import app from '../../../src/app.js';
import { resetDatabase } from '../../helpers/db.js';
import { tokenForSeedUser } from '../../helpers/tokens.js';

// docs/api/04-scheduling.md (C8). Every test starts from the fresh seed: applications open,
// A01 and A02 (Student A, 09:00-11:00), A03 (Student B, 10:00-11:00), all pending review.

const CAMPAIGN = '/api/campaigns/cmp-2026-hk1';
const SETTINGS = {
  interviewDate: '2026-12-02',
  interviewWindow: { start: '09:00', end: '12:00' },
  slotMinutes: 30,
};

const as = (name) => `Bearer ${tokenForSeedUser(name)}`;
const getSchedule = (user = 'exec', campaign = CAMPAIGN) =>
  request(app).get(`${campaign}/schedule`).set('Authorization', as(user));
const generate = (body = SETTINGS) =>
  request(app)
    .post(`${CAMPAIGN}/schedule/draft/generate`)
    .set('Authorization', as('exec'))
    .send(body);
const editRow = (applicationId, body) =>
  request(app)
    .patch(`${CAMPAIGN}/schedule/draft/rows/${applicationId}`)
    .set('Authorization', as('exec'))
    .send(body);
const save = () =>
  request(app).post(`${CAMPAIGN}/schedule/draft/save`).set('Authorization', as('exec'));
const csv = () => request(app).get(`${CAMPAIGN}/schedule.csv`).set('Authorization', as('exec'));
const close = () =>
  request(app).post(`${CAMPAIGN}/close-applications`).set('Authorization', as('exec'));
const decide = (id, decision) =>
  request(app)
    .post(`${CAMPAIGN}/applications/${id}/screening-decision`)
    .set('Authorization', as('exec'))
    .send({ decision });

// The opening requests: close applications, then one decision per application.
async function open(decisions = { A01: 'shortlisted', A02: 'shortlisted', A03: 'shortlisted' }) {
  expect((await close()).status).toBe(200);
  for (const [id, decision] of Object.entries(decisions)) {
    expect((await decide(id, decision)).status).toBe(200);
  }
}

const at = (time) => `2026-12-02T${time}:00+07:00`;

const condition = (code, met, detail) => {
  const labels = {
    APPLICATIONS_CLOSED: 'Applications are closed',
    ALL_REVIEWED: 'All applications are reviewed',
    DRAFT_SAVED: 'Draft changes are saved',
    ALL_ASSIGNED: 'Every shortlisted application is assigned',
    NO_CONFLICTS: 'No conflicts remain',
  };
  return { code, label: labels[code], met, detail };
};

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
  status: 'proposed',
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

const conflicting = (row, reason, other) => ({
  ...row,
  status: 'conflict',
  reasons: [`${reason} overlaps with application ${other}.`],
  conflictWith: [other],
});

beforeEach(async () => {
  await resetDatabase();
});

describe('GET /api/campaigns/{campaignId}/schedule', () => {
  it('answers the settings, resources and readiness before any draft', async () => {
    await open();
    const response = await getSchedule();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      settings: { ...SETTINGS, roomIds: ['room-a201', 'room-b105'] },
      assignments: [
        {
          interviewerId: 'iv-giahuy',
          interviewerName: 'Gia Huy',
          positionIds: ['pos-content'],
          positionNames: ['Content'],
          availability: [{ start: at('09:00'), end: at('12:00') }],
          availabilityText: '09:00-12:00',
        },
        {
          interviewerId: 'iv-comms',
          interviewerName: 'Linh Tran',
          positionIds: ['pos-comms'],
          positionNames: ['Communications'],
          availability: [{ start: at('09:00'), end: at('12:00') }],
          availabilityText: '09:00-12:00',
        },
      ],
      rooms: [
        { id: 'room-a201', name: 'A-201' },
        { id: 'room-b105', name: 'B-105' },
      ],
      rows: [],
      summary: { total: 0, proposed: 0, conflict: 0, unassigned: 0 },
      conditions: [
        condition('APPLICATIONS_CLOSED', true, 'Closed.'),
        condition('ALL_REVIEWED', true, '3 of 3 applications reviewed.'),
        condition('DRAFT_SAVED', false, 'Generate and save a draft.'),
        condition('ALL_ASSIGNED', false, '3 shortlisted applications need assignments.'),
        condition('NO_CONFLICTS', false, 'Generate and review a draft.'),
      ],
      status: 'none',
      dirty: false,
      generatedAt: null,
      savedAt: null,
      confirmedAt: null,
      canConfirm: false,
      zeroShortlisted: false,
    });
  });

  it('is for the Executive only, and an unknown campaign is 404', async () => {
    expect((await getSchedule('exec')).status).toBe(200);
    expect((await getSchedule('int-comms')).status).toBe(403);
    const missing = await getSchedule('exec', '/api/campaigns/cmp-missing');
    expect(missing.status).toBe(404);
    expect(missing.body.code).toBe('CAMPAIGN_NOT_FOUND');
  });
});

describe('POST /api/campaigns/{campaignId}/schedule/draft/generate', () => {
  it('refuses while applications are open, before checking the body', async () => {
    const response = await generate({});
    expect(response.status).toBe(409);
    expect(response.body.code).toBe('APPLICATIONS_STILL_OPEN');

    await open();
    expect((await generate()).status).toBe(200);
  });

  it('refuses while an application is unreviewed, and when nobody is shortlisted', async () => {
    await open({ A01: 'rejected', A02: 'rejected' });
    expect((await generate()).body.code).toBe('UNREVIEWED_APPLICATIONS');

    expect((await decide('A03', 'rejected')).status).toBe(200);
    const response = await generate();
    expect(response.status).toBe(409);
    expect(response.body.code).toBe('NO_SHORTLISTED_APPLICATIONS');
    expect((await getSchedule()).body.zeroShortlisted).toBe(true);
  });

  it('refuses a body without the settings, field by field', async () => {
    await open();
    const response = await generate({});

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: 'Schedule settings are invalid.',
      code: 'VALIDATION_ERROR',
      fieldErrors: {
        interviewDate: 'Interview date is required.',
        interviewWindow: 'A start and an end time are required.',
        slotMinutes: 'Duration is required.',
      },
    });
  });

  it('refuses impossible values, field by field', async () => {
    await open();
    const response = await generate({
      interviewDate: '2026-11-20',
      interviewWindow: { start: '12:00', end: '09:00' },
      slotMinutes: 45,
    });

    expect(response.status).toBe(400);
    expect(response.body.fieldErrors).toEqual({
      interviewDate: 'Interview date must be after the campaign closes.',
      interviewWindow: 'Start must be before end.',
      slotMinutes: 'Must be 15, 20, or 30.',
    });
    const tooShort = await generate({
      ...SETTINGS,
      interviewWindow: { start: '09:00', end: '09:15' },
    });
    expect(tooShort.body.fieldErrors).toEqual({
      interviewWindow: 'The window must fit at least one interview.',
    });
    expect((await getSchedule()).body.status).toBe('none');
  });

  it('R5 generation is first-fit in submittedAt then ID order, earliest time, interviewers then rooms by ID', async () => {
    await open();
    const response = await generate();

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      settings: { ...SETTINGS, roomIds: ['room-a201', 'room-b105'] },
      rows: [A01, A02, A03],
      summary: { total: 3, proposed: 3, conflict: 0, unassigned: 0 },
      status: 'draft',
      dirty: true,
      savedAt: null,
      confirmedAt: null,
      canConfirm: false,
      zeroShortlisted: false,
      conditions: [
        condition('APPLICATIONS_CLOSED', true, 'Closed.'),
        condition('ALL_REVIEWED', true, '3 of 3 applications reviewed.'),
        condition('DRAFT_SAVED', false, 'Unsaved generated draft.'),
        condition('ALL_ASSIGNED', true, '3 of 3 assigned.'),
        condition('NO_CONFLICTS', true, 'No conflicts.'),
      ],
    });
    expect(response.body.generatedAt).toEqual(expect.any(String));

    // The draft is stored: the canonical GET answers the same rows.
    expect((await getSchedule()).body.rows).toEqual([A01, A02, A03]);
  });

  it('R5 the same input generates the same draft', async () => {
    await open();
    const first = await generate();
    const second = await generate();

    expect(second.status).toBe(200);
    expect(second.body.rows).toEqual(first.body.rows);
    expect(second.body.settings).toEqual(first.body.settings);
  });

  it('R5 only shortlisted applications are scheduled, on the chosen settings', async () => {
    await open({ A01: 'shortlisted', A02: 'shortlisted', A03: 'rejected' });
    const response = await generate({ ...SETTINGS, slotMinutes: 20 });

    expect(response.status).toBe(200);
    expect(response.body.settings.slotMinutes).toBe(20);
    expect(response.body.rows).toEqual([
      { ...A01, end: at('09:20') },
      { ...A02, start: at('09:20'), end: at('09:40') },
    ]);
  });

  it('R5 an application that fits nowhere is Unassigned with its reason, not rejected', async () => {
    await open();
    // One start time only (10:00): A01 takes Gia Huy in A-201, A03 then takes Linh Tran in the
    // next room by ID, and Student A has no other time left for A02.
    const response = await generate({
      ...SETTINGS,
      interviewWindow: { start: '10:00', end: '10:30' },
    });

    expect(response.status).toBe(200);
    expect(response.body.rows).toEqual([
      { ...A01, start: at('10:00'), end: at('10:30') },
      {
        ...A02,
        start: null,
        end: null,
        interviewerId: null,
        interviewerName: null,
        roomId: null,
        roomName: null,
        status: 'unassigned',
        reasons: [
          'The applicant, an eligible interviewer and a room are never free at the same time.',
        ],
      },
      { ...A03, roomId: 'room-b105', roomName: 'B-105' },
    ]);
    expect(response.body.summary).toEqual({ total: 3, proposed: 2, conflict: 0, unassigned: 1 });
    expect(response.body.conditions[3]).toEqual(
      condition('ALL_ASSIGNED', false, 'A02 is unassigned.'),
    );

    const a02 = await request(app)
      .get(`${CAMPAIGN}/applications/A02`)
      .set('Authorization', as('exec'));
    expect(a02.body.screeningStatus).toBe('shortlisted');
  });

  it('R5 an application whose applicant is never available in the window is Unassigned with that reason', async () => {
    await open();
    const response = await generate({
      ...SETTINGS,
      interviewWindow: { start: '11:00', end: '12:00' },
    });

    expect(response.body.rows.map((row) => [row.status, row.reasons])).toEqual([
      ['unassigned', ['The applicant is not available in the chosen window.']],
      ['unassigned', ['The applicant is not available in the chosen window.']],
      ['unassigned', ['The applicant is not available in the chosen window.']],
    ]);
  });
});

describe('PATCH /api/campaigns/{campaignId}/schedule/draft/rows/{applicationId}', () => {
  it('refuses before a draft exists, an unknown application, and one not shortlisted', async () => {
    await open({ A01: 'shortlisted', A02: 'shortlisted', A03: 'rejected' });
    const change = { start: at('10:00'), interviewerId: 'iv-comms', roomId: 'room-b105' };

    const noDraft = await editRow('A02', change);
    expect(noDraft.status).toBe(409);
    expect(noDraft.body.code).toBe('NO_DRAFT');

    expect((await generate()).status).toBe(200);
    const unknown = await editRow('A99', change);
    expect(unknown.status).toBe(404);
    expect(unknown.body.code).toBe('APPLICATION_NOT_FOUND');

    const rejected = await editRow('A03', change);
    expect(rejected.status).toBe(409);
    expect(rejected.body.code).toBe('APPLICATION_NOT_SHORTLISTED');

    expect((await editRow('A02', change)).status).toBe(200);
  });

  it('R6 moving A02 onto A01 makes both Conflict, naming each other (applicant)', async () => {
    await open();
    await generate();
    const response = await editRow('A02', {
      start: at('09:00'),
      interviewerId: 'iv-comms',
      roomId: 'room-b105',
    });

    expect(response.status).toBe(200);
    expect(response.body.rows).toEqual([
      conflicting(A01, 'Applicant Nguyen Minh Anh', 'A02'),
      conflicting(
        { ...A02, start: at('09:00'), end: at('09:30'), roomId: 'room-b105', roomName: 'B-105' },
        'Applicant Nguyen Minh Anh',
        'A01',
      ),
      A03,
    ]);
    expect(response.body.summary).toEqual({ total: 3, proposed: 1, conflict: 2, unassigned: 0 });
    expect(response.body.dirty).toBe(true);
    expect(response.body.canConfirm).toBe(false);
    expect(response.body.conditions[4]).toEqual(
      condition('NO_CONFLICTS', false, 'A01 and A02 conflict.'),
    );
  });

  it('R6 giving one interviewer two interviews at once makes both Conflict', async () => {
    await open();
    await generate();
    const response = await editRow('A02', {
      start: at('10:00'),
      interviewerId: 'iv-comms',
      roomId: 'room-b105',
    });

    expect(response.status).toBe(200);
    expect(response.body.rows.slice(1)).toEqual([
      conflicting(
        { ...A02, start: at('10:00'), end: at('10:30'), roomId: 'room-b105', roomName: 'B-105' },
        'Interviewer Linh Tran',
        'A03',
      ),
      conflicting(A03, 'Interviewer Linh Tran', 'A02'),
    ]);
  });

  it('R6 giving one room two interviews at once makes both Conflict', async () => {
    await open();
    await generate();
    const response = await editRow('A01', {
      start: at('10:00'),
      interviewerId: 'iv-giahuy',
      roomId: 'room-a201',
    });

    expect(response.status).toBe(200);
    expect(response.body.rows).toEqual([
      conflicting({ ...A01, start: at('10:00'), end: at('10:30') }, 'Room A-201', 'A03'),
      A02,
      conflicting(A03, 'Room A-201', 'A01'),
    ]);
  });

  it('R6 an edit is checked again: wrong interviewer, time or room is refused and nothing changes', async () => {
    await open();
    await generate();

    const otherPosition = await editRow('A02', {
      start: at('09:30'),
      interviewerId: 'iv-giahuy',
      roomId: 'room-a201',
    });
    expect(otherPosition.status).toBe(400);
    expect(otherPosition.body.fieldErrors).toEqual({
      interviewerId: 'Choose an interviewer assigned to this position and available then.',
    });

    const applicantBusy = await editRow('A03', {
      start: at('09:00'),
      interviewerId: 'iv-comms',
      roomId: 'room-a201',
    });
    expect(applicantBusy.body.fieldErrors).toEqual({
      start: 'The applicant is not available then.',
    });

    const outsideWindow = await editRow('A01', {
      start: at('11:45'),
      interviewerId: 'iv-giahuy',
      roomId: 'room-a201',
    });
    expect(outsideWindow.body.fieldErrors.start).toBe(
      'The interview must be inside the draft date and window.',
    );

    const otherRoom = await editRow('A01', {
      start: at('09:00'),
      interviewerId: 'iv-giahuy',
      roomId: 'room-x',
    });
    expect(otherRoom.body.fieldErrors).toEqual({ roomId: 'Choose a room of this campaign.' });

    const empty = await editRow('A01', {});
    expect(empty.status).toBe(400);
    expect(Object.keys(empty.body.fieldErrors).sort()).toEqual([
      'interviewerId',
      'roomId',
      'start',
    ]);

    expect((await getSchedule()).body.rows).toEqual([A01, A02, A03]);
  });
});

describe('save and export', () => {
  it('save and CSV are refused before a draft exists', async () => {
    await open();
    expect((await save()).body.code).toBe('NO_DRAFT');
    expect((await csv()).body.code).toBe('NO_SCHEDULE');
    await generate();
    expect((await save()).status).toBe(200);
    expect((await csv()).status).toBe(200);
  });

  it('runs the contract walk: conflict, resolve, save, CSV', async () => {
    await open();
    await generate();
    await editRow('A02', { start: at('09:00'), interviewerId: 'iv-comms', roomId: 'room-b105' });
    await editRow('A02', { start: at('09:30'), interviewerId: 'iv-comms', roomId: 'room-b105' });
    const last = await editRow('A03', {
      start: at('10:00'),
      interviewerId: 'iv-comms',
      roomId: 'room-b105',
    });
    expect(last.body.summary).toEqual({ total: 3, proposed: 3, conflict: 0, unassigned: 0 });

    const saved = await save();
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({
      status: 'draft',
      dirty: false,
      canConfirm: true,
      conditions: [
        condition('APPLICATIONS_CLOSED', true, 'Closed.'),
        condition('ALL_REVIEWED', true, '3 of 3 applications reviewed.'),
        condition('DRAFT_SAVED', true, 'Saved.'),
        condition('ALL_ASSIGNED', true, '3 of 3 assigned.'),
        condition('NO_CONFLICTS', true, 'No conflicts.'),
      ],
    });
    expect(saved.body.savedAt).toEqual(expect.any(String));

    const exported = await csv();
    expect(exported.status).toBe(200);
    expect(exported.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(exported.headers['content-disposition']).toBe(
      'attachment; filename="clubflow-schedule.csv"',
    );
    expect(exported.text).toBe(
      [
        'Application ID,Applicant,Position,Start,End,Interviewer,Room,Status',
        'A01,Nguyen Minh Anh,Content,2026-12-02T09:00:00+07:00,2026-12-02T09:30:00+07:00,Gia Huy,A-201,proposed',
        'A02,Nguyen Minh Anh,Communications,2026-12-02T09:30:00+07:00,2026-12-02T10:00:00+07:00,Linh Tran,B-105,proposed',
        'A03,Pham Quoc Bao,Communications,2026-12-02T10:00:00+07:00,2026-12-02T10:30:00+07:00,Linh Tran,B-105,proposed',
        '',
      ].join('\n'),
    );

    // An edit after saving makes the draft unsaved again.
    const edited = await editRow('A03', {
      start: at('10:30'),
      interviewerId: 'iv-comms',
      roomId: 'room-b105',
    });
    expect(edited.body.dirty).toBe(true);
    expect(edited.body.conditions[2]).toEqual(
      condition('DRAFT_SAVED', false, 'Unsaved generated draft.'),
    );
  });
});
