import request from 'supertest';
import { env } from '../../../src/config/env.js';
import app from '../../../src/app.js';
import { resetDatabase, pool } from '../../helpers/db.js';

const CAMPAIGN_ID = 'cmp-2026-hk1';

async function setCampaignDates({ opensOn, closesOn }) {
  await pool.query('UPDATE campaigns SET opens_on = $1, closes_on = $2 WHERE id = $3', [
    opensOn,
    closesOn,
    CAMPAIGN_ID,
  ]);
}

async function setCampaignStatus(status) {
  await pool.query('UPDATE campaigns SET status = $1 WHERE id = $2', [status, CAMPAIGN_ID]);
}

function shiftDate(date, days) {
  const shifted = new Date(`${date}T00:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

describe('GET /api/campaigns/current', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('returns the active campaign in the public contract shape', async () => {
    const response = await request(app).get('/api/campaigns/current').expect(200);

    expect(response.body).toEqual({
      campaign: {
        id: CAMPAIGN_ID,
        name: 'ClubFlow 2026 Recruitment',
        hostClub: 'Technology and Innovation Club',
        description: "Recruitment for the club's 2026 team.",
        instructions: 'Submit one application per position.',
        opensOn: '2026-11-10',
        closesOn: '2026-11-30',
        applicationsClosedAt: null,
        interviewDate: '2026-12-02',
        interviewWindow: { start: '09:00', end: '12:00' },
        slotMinutes: 30,
        status: 'published',
        publishedAt: '2026-11-09T09:00:00+07:00',
      },
      phase: 'open',
      acceptingApplications: true,
      positions: [
        {
          id: 'pos-content',
          departmentId: 'dep-comms',
          departmentName: 'Communications',
          name: 'Content',
          quota: 2,
          description: 'Create campaign content.',
          requirements: 'Clear writing and collaboration.',
        },
        {
          id: 'pos-comms',
          departmentId: 'dep-comms',
          departmentName: 'Communications',
          name: 'Communications',
          quota: 2,
          description: 'Coordinate recruitment communications.',
          requirements: 'Clear speaking and dependable coordination.',
        },
      ],
      slots: [
        {
          id: 'slot-0900',
          start: '2026-12-02T09:00:00+07:00',
          end: '2026-12-02T10:00:00+07:00',
        },
        {
          id: 'slot-1000',
          start: '2026-12-02T10:00:00+07:00',
          end: '2026-12-02T11:00:00+07:00',
        },
        {
          id: 'slot-1100',
          start: '2026-12-02T11:00:00+07:00',
          end: '2026-12-02T12:00:00+07:00',
        },
      ],
    });
  });

  it('includes a campaign opening on APP_TODAY', async () => {
    await setCampaignDates({ opensOn: env.appToday, closesOn: shiftDate(env.appToday, 10) });

    const response = await request(app).get('/api/campaigns/current').expect(200);

    expect(response.body.campaign.opensOn).toBe(env.appToday);
    expect(response.body.phase).toBe('open');
    expect(response.body.acceptingApplications).toBe(true);
  });

  it('includes a campaign closing on APP_TODAY', async () => {
    await setCampaignDates({ opensOn: shiftDate(env.appToday, -10), closesOn: env.appToday });

    const response = await request(app).get('/api/campaigns/current').expect(200);

    expect(response.body.campaign.closesOn).toBe(env.appToday);
    expect(response.body.phase).toBe('open');
    expect(response.body.acceptingApplications).toBe(true);
  });

  it('returns 404 NO_PUBLIC_CAMPAIGN when no published campaign exists', async () => {
    await setCampaignStatus('draft');

    const response = await request(app).get('/api/campaigns/current').expect(404);

    expect(response.body).toEqual({
      error: 'No public campaign is currently available.',
      code: 'NO_PUBLIC_CAMPAIGN',
    });
  });

  it('returns a published campaign before its opening date', async () => {
    await setCampaignDates({
      opensOn: shiftDate(env.appToday, 1),
      closesOn: shiftDate(env.appToday, 10),
    });

    const response = await request(app).get('/api/campaigns/current').expect(200);

    expect(response.body).toMatchObject({
      campaign: { id: CAMPAIGN_ID },
      phase: 'before-open',
      acceptingApplications: false,
    });
  });

  it('returns a published campaign after its closing date', async () => {
    await setCampaignDates({
      opensOn: shiftDate(env.appToday, -10),
      closesOn: shiftDate(env.appToday, -1),
    });

    const response = await request(app).get('/api/campaigns/current').expect(200);

    expect(response.body).toMatchObject({
      campaign: { id: CAMPAIGN_ID },
      phase: 'closed',
      acceptingApplications: false,
    });
  });

  it('is accessible without authentication', async () => {
    const response = await request(app).get('/api/campaigns/current').expect(200);

    expect(response.body.campaign.id).toBe(CAMPAIGN_ID);
  });

  it('matches the static route before the authenticated campaign-id route', async () => {
    const response = await request(app)
      .get('/api/campaigns/current')
      .set('Authorization', 'Bearer invalid-token')
      .expect(200);

    expect(response.body.campaign.id).toBe(CAMPAIGN_ID);
  });
});
