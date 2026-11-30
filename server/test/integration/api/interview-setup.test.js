import request from 'supertest';
import app from '../../../src/app.js';
import { resetDatabase } from '../../helpers/db.js';
import { tokenForSeedUser } from '../../helpers/tokens.js';

// docs/api/07-campaign-management.md, PATCH /api/campaigns/{campaignId}/interview-setup (C4).
// Every test starts from the fresh seed and creates the draft cmp-2027-hk1 of the contract.

const exec = () => `Bearer ${tokenForSeedUser('exec')}`;

const DRAFT_2027 = {
  name: 'ClubFlow 2027 Recruitment',
  hostClub: 'Technology and Innovation Club',
  description: 'Recruit the next club cohort.',
  instructions: 'Choose a position and submit one PDF CV.',
  opensOn: '2027-01-10',
  closesOn: '2027-01-25',
  interviewDate: '2027-02-01',
  interviewWindow: { start: '09:00', end: '12:00' },
  slotMinutes: 30,
  positions: [
    {
      departmentName: 'Communications',
      name: 'Content',
      quota: 2,
      description: 'Create useful club content.',
      requirements: 'Clear writing.',
    },
  ],
};

// The contract's request.
const SETUP_2027 = {
  interviewDate: '2027-02-01',
  interviewWindow: { start: '09:00', end: '12:00' },
  slotMinutes: 30,
  roomIds: ['room-a201', 'room-b105'],
  assignments: [
    {
      interviewerId: 'iv-giahuy',
      positionIds: ['pos-2027-content'],
      availability: [{ start: '2027-02-01T09:00:00+07:00', end: '2027-02-01T12:00:00+07:00' }],
    },
  ],
};

const INTERVIEWERS = [
  { id: 'iv-giahuy', name: 'Gia Huy' },
  { id: 'iv-comms', name: 'Linh Tran' },
];
const ROOMS = [
  { id: 'room-a201', name: 'A-201' },
  { id: 'room-b105', name: 'B-105' },
];

function saveSetup(campaignId, body, authorization = exec()) {
  return request(app)
    .patch(`/api/campaigns/${campaignId}/interview-setup`)
    .set('Authorization', authorization)
    .send(body);
}

function getCampaign(campaignId) {
  return request(app).get(`/api/campaigns/${campaignId}`).set('Authorization', exec());
}

async function createDraft() {
  const created = await request(app)
    .post('/api/campaigns')
    .set('Authorization', exec())
    .send(DRAFT_2027);
  expect(created.status).toBe(201);
  expect(created.body.campaign.id).toBe('cmp-2027-hk1');
}

beforeEach(async () => {
  await resetDatabase();
});

describe('Interview setup (C4)', () => {
  it('Setup the seeded campaign shows its rooms and interviewer assignments', async () => {
    const response = await getCampaign('cmp-2026-hk1');

    expect(response.status).toBe(200);
    expect(response.body.interviewSetup).toMatchObject({
      interviewers: INTERVIEWERS,
      rooms: ROOMS,
      assignments: [
        {
          interviewerId: 'iv-giahuy',
          interviewerName: 'Gia Huy',
          positionIds: ['pos-content'],
          positionNames: ['Content'],
          availability: [{ start: '2026-12-02T09:00:00+07:00', end: '2026-12-02T12:00:00+07:00' }],
          availabilityText: '09:00-12:00',
        },
        {
          interviewerId: 'iv-comms',
          interviewerName: 'Linh Tran',
          positionIds: ['pos-comms'],
          positionNames: ['Communications'],
          availability: [{ start: '2026-12-02T09:00:00+07:00', end: '2026-12-02T12:00:00+07:00' }],
          availabilityText: '09:00-12:00',
        },
      ],
      roomIds: ['room-a201', 'room-b105'],
    });
  });

  it('Setup saving the interview setup before any application returns 200 and is kept', async () => {
    await createDraft();

    const saved = await saveSetup('cmp-2027-hk1', { ...SETUP_2027, slotMinutes: 20 });

    expect(saved.status).toBe(200);
    expect(saved.body.campaign).toMatchObject({
      id: 'cmp-2027-hk1',
      interviewDate: '2027-02-01',
      interviewWindow: { start: '09:00', end: '12:00' },
      slotMinutes: 20,
      status: 'draft',
    });
    const expectedSetup = {
      interviewers: INTERVIEWERS,
      rooms: ROOMS,
      assignments: [
        {
          interviewerId: 'iv-giahuy',
          interviewerName: 'Gia Huy',
          positionIds: ['pos-2027-content'],
          positionNames: ['Content'],
          availability: [{ start: '2027-02-01T09:00:00+07:00', end: '2027-02-01T12:00:00+07:00' }],
          availabilityText: '09:00-12:00',
        },
      ],
      roomIds: ['room-a201', 'room-b105'],
      locked: false,
      lockReason: null,
    };
    expect(saved.body.interviewSetup).toEqual(expectedSetup);
    expect(saved.body).toMatchObject({ locked: false, lockReason: null });

    const after = await getCampaign('cmp-2027-hk1');
    expect(after.body.campaign.slotMinutes).toBe(20);
    expect(after.body.interviewSetup).toEqual(expectedSetup);

    // Saving again replaces the setup.
    const replaced = await saveSetup('cmp-2027-hk1', { ...SETUP_2027, roomIds: ['room-b105'] });
    expect(replaced.status).toBe(200);
    expect(replaced.body.interviewSetup.roomIds).toEqual(['room-b105']);
  });

  it('Setup invalid fields return 400 VALIDATION_ERROR with nested fieldErrors and nothing is saved', async () => {
    await createDraft();

    const badShape = await saveSetup('cmp-2027-hk1', {
      ...SETUP_2027,
      interviewWindow: { start: '12:00', end: '09:00' },
      slotMinutes: 45,
      roomIds: [],
      assignments: [{ interviewerId: 'iv-giahuy', positionIds: [], availability: [] }],
    });
    expect(badShape.status).toBe(400);
    expect(badShape.body.code).toBe('VALIDATION_ERROR');
    for (const field of [
      'interviewWindow',
      'slotMinutes',
      'roomIds',
      'assignments.0.positionIds',
      'assignments.0.availability',
    ]) {
      expect(typeof badShape.body.fieldErrors[field], field).toBe('string');
    }

    const badValues = await saveSetup('cmp-2027-hk1', {
      ...SETUP_2027,
      interviewDate: '2027-01-20',
      roomIds: ['room-a201', 'room-z999', 'room-a201'],
      assignments: [
        {
          interviewerId: 'iv-giahuy',
          positionIds: ['pos-2027-content', 'pos-content'],
          availability: [{ start: '2027-02-01T09:00:00+07:00', end: '2027-02-01T12:00:00+07:00' }],
        },
        {
          interviewerId: 'iv-giahuy',
          positionIds: ['pos-2027-content'],
          availability: [{ start: '2027-02-01T09:00:00+07:00', end: '2027-02-01T12:00:00+07:00' }],
        },
        {
          interviewerId: 'ap-minhanh',
          positionIds: ['pos-2027-content'],
          availability: [{ start: '2027-01-31T09:00:00+07:00', end: '2027-01-31T12:00:00+07:00' }],
        },
      ],
    });
    expect(badValues.status).toBe(400);
    expect(badValues.body.code).toBe('VALIDATION_ERROR');
    for (const field of [
      'interviewDate',
      'roomIds.1',
      'roomIds.2',
      'assignments.0.positionIds.1',
      'assignments.1.interviewerId',
      'assignments.2.interviewerId',
      'assignments.2.availability',
    ]) {
      expect(typeof badValues.body.fieldErrors[field], field).toBe('string');
    }

    const tooShort = await saveSetup('cmp-2027-hk1', {
      ...SETUP_2027,
      interviewWindow: { start: '09:00', end: '09:10' },
      slotMinutes: 15,
    });
    expect(tooShort.status).toBe(400);
    expect(typeof tooShort.body.fieldErrors.slotMinutes).toBe('string');

    const after = await getCampaign('cmp-2027-hk1');
    expect(after.body.campaign).toMatchObject({ interviewDate: '2027-02-01', slotMinutes: 30 });
    expect(after.body.interviewSetup).toMatchObject({ assignments: [], roomIds: [] });
  });

  it('Access an applicant gets 403 ROLE_FORBIDDEN and an unknown campaign 404, the executive saves the setup', async () => {
    await createDraft();

    const forbidden = await saveSetup(
      'cmp-2027-hk1',
      SETUP_2027,
      `Bearer ${tokenForSeedUser('studentA')}`,
    );
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.code).toBe('ROLE_FORBIDDEN');

    const missing = await saveSetup('cmp-2099-hk1', SETUP_2027);
    expect(missing.status).toBe(404);
    expect(missing.body.code).toBe('CAMPAIGN_NOT_FOUND');

    expect((await getCampaign('cmp-2027-hk1')).body.interviewSetup.roomIds).toEqual([]);

    const allowed = await saveSetup('cmp-2027-hk1', SETUP_2027);
    expect(allowed.status).toBe(200);
    expect(allowed.body.interviewSetup.roomIds).toEqual(['room-a201', 'room-b105']);
  });

  it.todo(
    'Setup saving the interview setup after the first valid application returns 409 INTERVIEW_SETUP_LOCKED (needs applications, migration 050, T044)',
  );
});
