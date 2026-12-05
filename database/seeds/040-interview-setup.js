// Seed State (docs/api/README.md): the rooms, and the interview setup of cmp-2026-hk1 as in
// mock/data/campaigns.json: int-content for Content, int-comms for Communications, both 09:00-12:00.
const ROOMS = [
  ['room-a201', 'A-201'],
  ['room-b105', 'B-105'],
];

const ASSIGNMENTS = [
  ['iv-giahuy', 'pos-content'],
  ['iv-comms', 'pos-comms'],
];

export default async function seed(client) {
  for (const [id, name] of ROOMS) {
    await client.query('INSERT INTO rooms (id, name) VALUES ($1, $2)', [id, name]);
    await client.query('INSERT INTO campaign_rooms (campaign_id, room_id) VALUES ($1, $2)', [
      'cmp-2026-hk1',
      id,
    ]);
  }

  for (const [interviewerId, positionId] of ASSIGNMENTS) {
    await client.query(
      'INSERT INTO interviewer_positions (interviewer_id, position_id) VALUES ($1, $2)',
      [interviewerId, positionId],
    );
    await client.query(
      `INSERT INTO interviewer_slots (campaign_id, interviewer_id, starts_at, ends_at)
       VALUES ($1, $2, $3, $4)`,
      ['cmp-2026-hk1', interviewerId, '2026-12-02T09:00:00+07:00', '2026-12-02T12:00:00+07:00'],
    );
  }
}
