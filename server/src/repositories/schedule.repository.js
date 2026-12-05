import pool from '../db/pool.js';

// docs/api/04-scheduling.md (C8, migration 070). Columns are aliased to the contract's field
// names; instants come back in UTC+7, the contract's format (docs/api/README.md).

const LOCAL_TIME = `'YYYY-MM-DD"T"HH24:MI:SS"+07:00"'`;
const local = (column) => `to_char(${column} AT TIME ZONE 'Asia/Ho_Chi_Minh', ${LOCAL_TIME})`;

export async function findSchedule(campaignId, db = pool) {
  const { rows } = await db.query(
    `SELECT status, dirty,
            to_char(interview_date, 'YYYY-MM-DD') AS "interviewDate",
            to_char(interview_window_start, 'HH24:MI') AS "windowStart",
            to_char(interview_window_end, 'HH24:MI') AS "windowEnd",
            slot_minutes AS "slotMinutes",
            ${local('generated_at')} AS "generatedAt",
            ${local('saved_at')} AS "savedAt",
            ${local('confirmed_at')} AS "confirmedAt"
     FROM schedules WHERE campaign_id = $1`,
    [campaignId],
  );
  const row = rows[0];
  if (!row) return null;
  const { windowStart, windowEnd, ...schedule } = row;
  return { ...schedule, interviewWindow: { start: windowStart, end: windowEnd } };
}

// Shortlisted applications in the product owners' order (Q-01): submittedAt, then ID.
export async function findShortlisted(campaignId, db = pool) {
  const { rows } = await db.query(
    `SELECT a.id, a.applicant_id AS "applicantId", a.student_name AS "applicantName",
            a.position_id AS "positionId", p.name AS "positionName",
            ARRAY(SELECT s.slot_id FROM application_slots s
                  WHERE s.application_id = a.id ORDER BY s.slot_id) AS "slotIds"
     FROM applications a JOIN positions p ON p.id = a.position_id
     WHERE a.campaign_id = $1 AND a.screening_status = 'shortlisted'
     ORDER BY a.submitted_at, a.id`,
    [campaignId],
  );
  return rows;
}

// The screening status of one application of this campaign, or null when it has none (S4).
export async function findScreeningStatus(campaignId, applicationId, db = pool) {
  const { rows } = await db.query(
    'SELECT screening_status FROM applications WHERE id = $1 AND campaign_id = $2',
    [applicationId, campaignId],
  );
  return rows[0]?.screening_status ?? null;
}

// The interviews of the schedule, in application order, as the contract's rows without status.
export async function findInterviews(campaignId, db = pool) {
  const { rows } = await db.query(
    `SELECT i.id AS "interviewId", i.application_id AS "applicationId",
            a.applicant_id AS "applicantId", a.student_name AS "applicantName",
            a.position_id AS "positionId", p.name AS "positionName",
            ARRAY(SELECT s.slot_id FROM application_slots s
                  WHERE s.application_id = a.id ORDER BY s.slot_id) AS "slotIds",
            ${local('i.starts_at')} AS start, ${local('i.ends_at')} AS end,
            i.interviewer_id AS "interviewerId", u.display_name AS "interviewerName",
            i.room_id AS "roomId", r.name AS "roomName",
            i.unassigned_reason AS "unassignedReason"
     FROM interviews i
     JOIN applications a ON a.id = i.application_id
     JOIN positions p ON p.id = a.position_id
     LEFT JOIN users u ON u.id = i.interviewer_id
     LEFT JOIN rooms r ON r.id = i.room_id
     WHERE i.campaign_id = $1
     ORDER BY a.submitted_at, a.id`,
    [campaignId],
  );
  return rows;
}

// Replaces the campaign's draft with a new, unsaved one.
export async function replaceDraft(campaignId, settings, interviews, db) {
  await db.query('DELETE FROM schedules WHERE campaign_id = $1', [campaignId]);
  await db.query(
    `INSERT INTO schedules (campaign_id, interview_date, interview_window_start,
                            interview_window_end, slot_minutes)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      campaignId,
      settings.interviewDate,
      settings.interviewWindow.start,
      settings.interviewWindow.end,
      settings.slotMinutes,
    ],
  );
  for (const interview of interviews) {
    await db.query(
      `INSERT INTO interviews (id, campaign_id, application_id, starts_at, ends_at,
                               interviewer_id, room_id, unassigned_reason)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        `int-${interview.applicationId}`,
        campaignId,
        interview.applicationId,
        interview.start,
        interview.end,
        interview.interviewerId,
        interview.roomId,
        interview.unassignedReason,
      ],
    );
  }
}

// Places one interview and marks the draft unsaved.
export async function updateInterview(campaignId, applicationId, placement, db) {
  await db.query(
    `UPDATE interviews
     SET starts_at = $3, ends_at = $4, interviewer_id = $5, room_id = $6, unassigned_reason = NULL
     WHERE campaign_id = $1 AND application_id = $2`,
    [
      campaignId,
      applicationId,
      placement.start,
      placement.end,
      placement.interviewerId,
      placement.roomId,
    ],
  );
  await db.query('UPDATE schedules SET dirty = TRUE WHERE campaign_id = $1', [campaignId]);
}

export async function isConfirmed(campaignId, db = pool) {
  const { rows } = await db.query(
    "SELECT 1 FROM schedules WHERE campaign_id = $1 AND status = 'confirmed'",
    [campaignId],
  );
  return rows.length > 0;
}

// R7: one statement, so every interview of the schedule is confirmed together.
export async function markConfirmed(campaignId, db) {
  await db.query(
    "UPDATE schedules SET status = 'confirmed', confirmed_at = NOW() WHERE campaign_id = $1",
    [campaignId],
  );
}

export async function markSaved(campaignId, db) {
  await db.query('UPDATE schedules SET dirty = FALSE, saved_at = NOW() WHERE campaign_id = $1', [
    campaignId,
  ]);
}
