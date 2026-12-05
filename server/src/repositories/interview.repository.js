import pool from '../db/pool.js';

// docs/api/05-interviewer.md (C10, T047). Every query is scoped to the token's interviewer and
// requires the campaign's confirmed schedule, so a draft interview and another interviewer's
// interview both return no row (docs/api/README.md, Access Rule). Instants come back in UTC+7,
// the contract's format.

const LOCAL_TIME = `'YYYY-MM-DD"T"HH24:MI:SS"+07:00"'`;
const local = (column) => `to_char(${column} AT TIME ZONE 'Asia/Ho_Chi_Minh', ${LOCAL_TIME})`;

// The confirmed list: placed interviews assigned to this interviewer, in start order.
export async function listConfirmedAssigned(campaignId, interviewerId, db = pool) {
  const { rows } = await db.query(
    `SELECT i.id AS "interviewId", i.application_id AS "applicationId",
            a.student_name AS "applicantName", a.position_id AS "positionId",
            p.name AS "positionName",
            ${local('i.starts_at')} AS start, ${local('i.ends_at')} AS end,
            i.room_id AS "roomId", r.name AS "roomName",
            EXISTS (SELECT 1 FROM assessments x WHERE x.interview_id = i.id)
              AS "assessmentSubmitted"
     FROM interviews i
     JOIN applications a ON a.id = i.application_id
     JOIN positions p ON p.id = a.position_id
     JOIN schedules s ON s.campaign_id = i.campaign_id AND s.status = 'confirmed'
     LEFT JOIN rooms r ON r.id = i.room_id
     WHERE i.campaign_id = $1 AND i.interviewer_id = $2 AND i.starts_at IS NOT NULL
     ORDER BY i.starts_at, i.id`,
    [campaignId, interviewerId],
  );
  return rows;
}

// The assigned interview with the permitted Application fields plus its one Assessment. A
// different interviewer, an unknown id and a draft schedule all return no row; the private note
// and sibling Applications are not selected at all.
export async function findAssignedDetail(interviewId, interviewerId, db = pool) {
  const { rows } = await db.query(
    `SELECT i.id AS "interviewId", i.application_id AS "applicationId",
            i.campaign_id AS "campaignId",
            a.student_name AS "applicantName", a.position_id AS "positionId",
            p.name AS "positionName",
            ${local('i.starts_at')} AS start, ${local('i.ends_at')} AS end,
            i.room_id AS "roomId", r.name AS "roomName",
            a.student_name AS "studentName", a.student_id AS "studentId",
            a.email, a.faculty, a.year, a.sop,
            a.cv_file_name AS "cvFileName", a.cv_size_bytes AS "cvSizeBytes",
            ARRAY(SELECT sl.slot_id FROM application_slots sl
                  WHERE sl.application_id = a.id ORDER BY sl.slot_id) AS "slotIds",
            x.id AS "assessmentId", x.interviewer_id AS "assessmentInterviewerId",
            x.notes AS "assessmentNotes", x.recommendation AS "assessmentRecommendation",
            ${local('x.submitted_at')} AS "assessmentSubmittedAt"
     FROM interviews i
     JOIN applications a ON a.id = i.application_id
     JOIN positions p ON p.id = a.position_id
     JOIN schedules s ON s.campaign_id = i.campaign_id AND s.status = 'confirmed'
     LEFT JOIN rooms r ON r.id = i.room_id
     LEFT JOIN assessments x ON x.interview_id = i.id
     WHERE i.id = $1 AND i.interviewer_id = $2`,
    [interviewId, interviewerId],
  );
  return rows[0] ?? null;
}
