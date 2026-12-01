import pool from '../db/pool.js';

// Rooms, interviewer-position assignments and interviewer availability (migration 040).
// Instants come back in UTC+7, the contract's format (docs/api/README.md).

export async function findRooms(db = pool) {
  const { rows } = await db.query('SELECT id, name FROM rooms ORDER BY id');
  return rows;
}

export async function findInterviewers(db = pool) {
  const { rows } = await db.query(
    "SELECT id, display_name AS name FROM users WHERE role = 'interviewer' ORDER BY display_name, id",
  );
  return rows;
}

export async function findRoomIds(campaignId, db = pool) {
  const { rows } = await db.query(
    'SELECT room_id FROM campaign_rooms WHERE campaign_id = $1 ORDER BY room_id',
    [campaignId],
  );
  return rows.map((row) => row.room_id);
}

// The positions of this campaign each interviewer may interview for, in position order.
export async function findInterviewerPositions(campaignId, db = pool) {
  const { rows } = await db.query(
    `SELECT ip.interviewer_id, p.id AS position_id, p.name AS position_name
     FROM interviewer_positions ip JOIN positions p ON p.id = ip.position_id
     WHERE p.campaign_id = $1
     ORDER BY p.sort_order`,
    [campaignId],
  );
  return rows.map((row) => ({
    interviewerId: row.interviewer_id,
    positionId: row.position_id,
    positionName: row.position_name,
  }));
}

export async function findInterviewerSlots(campaignId, db = pool) {
  const { rows } = await db.query(
    `SELECT interviewer_id,
       to_char(starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD"T"HH24:MI:SS"+07:00"') AS start,
       to_char(ends_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD"T"HH24:MI:SS"+07:00"') AS end
     FROM interviewer_slots WHERE campaign_id = $1
     ORDER BY starts_at, id`,
    [campaignId],
  );
  return rows.map((row) => ({ interviewerId: row.interviewer_id, start: row.start, end: row.end }));
}

// Replaces the campaign's rooms, assignments and availability with the given setup.
export async function replaceSetup(campaignId, { roomIds, assignments }, db) {
  await db.query('DELETE FROM campaign_rooms WHERE campaign_id = $1', [campaignId]);
  await db.query(
    `DELETE FROM interviewer_positions
     WHERE position_id IN (SELECT id FROM positions WHERE campaign_id = $1)`,
    [campaignId],
  );
  await db.query('DELETE FROM interviewer_slots WHERE campaign_id = $1', [campaignId]);

  await db.query(
    'INSERT INTO campaign_rooms (campaign_id, room_id) SELECT $1, unnest($2::varchar[])',
    [campaignId, roomIds],
  );
  for (const { interviewerId, positionIds, availability } of assignments) {
    await db.query(
      `INSERT INTO interviewer_positions (interviewer_id, position_id)
       SELECT $1, unnest($2::varchar[])`,
      [interviewerId, positionIds],
    );
    await db.query(
      `INSERT INTO interviewer_slots (campaign_id, interviewer_id, starts_at, ends_at)
       SELECT $1, $2, slot.starts_at, slot.ends_at
       FROM unnest($3::timestamptz[], $4::timestamptz[]) AS slot (starts_at, ends_at)`,
      [
        campaignId,
        interviewerId,
        availability.map((interval) => interval.start),
        availability.map((interval) => interval.end),
      ],
    );
  }
}
