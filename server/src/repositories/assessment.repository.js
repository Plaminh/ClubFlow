import pool from '../db/pool.js';

// docs/api/05-interviewer.md (C10, migration 080). Instants come back in UTC+7, the contract's
// format (docs/api/README.md).

const LOCAL_TIME = `'YYYY-MM-DD"T"HH24:MI:SS"+07:00"'`;
const local = (column) => `to_char(${column} AT TIME ZONE 'Asia/Ho_Chi_Minh', ${LOCAL_TIME})`;

// The interview when it is assigned to this interviewer. An interview assigned to someone else
// and an unknown id both return no row, so the answer does not reveal that the interview exists.
export async function findAssignedInterview(interviewId, interviewerId, db = pool) {
  const { rows } = await db.query(
    `SELECT i.id AS "interviewId", i.application_id AS "applicationId",
            i.interviewer_id AS "interviewerId", s.status AS "scheduleStatus"
     FROM interviews i
     JOIN schedules s ON s.campaign_id = i.campaign_id
     WHERE i.id = $1 AND i.interviewer_id = $2`,
    [interviewId, interviewerId],
  );
  return rows[0] ?? null;
}

// R8: UNIQUE (interview_id) plus ON CONFLICT stores exactly one row even when two requests
// arrive at once. No returned row means the interview already has its assessment.
export async function insertAssessment(assessment, db = pool) {
  const { rows } = await db.query(
    `INSERT INTO assessments (id, interview_id, interviewer_id, notes, recommendation)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (interview_id) DO NOTHING
     RETURNING id, interview_id AS "interviewId", interviewer_id AS "interviewerId",
               notes, recommendation, ${local('submitted_at')} AS "submittedAt"`,
    [
      assessment.id,
      assessment.interviewId,
      assessment.interviewerId,
      assessment.notes,
      assessment.recommendation,
    ],
  );
  return rows[0] ?? null;
}
