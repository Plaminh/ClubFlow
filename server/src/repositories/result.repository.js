import pool from '../db/pool.js';

// docs/api/06-results-notifications.md (C11, migration 090). Instants come back in UTC+7, the
// contract's format (docs/api/README.md).

const LOCAL_TIME = `'YYYY-MM-DD"T"HH24:MI:SS"+07:00"'`;
const local = (column) => `to_char(${column} AT TIME ZONE 'Asia/Ho_Chi_Minh', ${LOCAL_TIME})`;

export async function findRejectedIds(campaignId, db = pool) {
  const { rows } = await db.query(
    `SELECT id FROM applications
     WHERE campaign_id = $1 AND screening_status = 'rejected'
     ORDER BY id`,
    [campaignId],
  );
  return rows.map((row) => row.id);
}

// One row per interview of the campaign, in application order, with the state of its assessment
// and Final Result.
export async function findWorkspaceRows(campaignId, db = pool) {
  const { rows } = await db.query(
    `SELECT a.id AS "applicationId", a.student_name AS "applicantName",
            a.position_id AS "positionId", p.name AS "positionName", i.id AS "interviewId",
            (s.id IS NOT NULL) AS "assessmentSubmitted", f.decision,
            ${local('f.recorded_at')} AS "recordedAt", ${local('f.published_at')} AS "publishedAt"
     FROM interviews i
     JOIN applications a ON a.id = i.application_id
     JOIN positions p ON p.id = a.position_id
     LEFT JOIN assessments s ON s.interview_id = i.id
     LEFT JOIN final_results f ON f.application_id = a.id
     WHERE i.campaign_id = $1
     ORDER BY a.submitted_at, a.id`,
    [campaignId],
  );
  return rows;
}

// The assessment of the application's interview, or null when it has none.
export async function findAssessment(campaignId, applicationId, db = pool) {
  const { rows } = await db.query(
    `SELECT s.id, s.interview_id AS "interviewId", s.interviewer_id AS "interviewerId",
            s.notes, s.recommendation, ${local('s.submitted_at')} AS "submittedAt"
     FROM assessments s
     JOIN interviews i ON i.id = s.interview_id
     WHERE i.application_id = $1 AND i.campaign_id = $2`,
    [applicationId, campaignId],
  );
  return rows[0] ?? null;
}

// Creates or replaces the decision, but never one that is already published. Returns null when
// the row is published, so a published result stays immutable even for two concurrent requests.
export async function upsertUnpublished(applicationId, decision, db = pool) {
  const { rows } = await db.query(
    `INSERT INTO final_results (application_id, decision) VALUES ($1, $2)
     ON CONFLICT (application_id) DO UPDATE
       SET decision = EXCLUDED.decision, recorded_at = NOW()
       WHERE final_results.published_at IS NULL
     RETURNING application_id AS "applicationId", decision,
               ${local('recorded_at')} AS "recordedAt", ${local('published_at')} AS "publishedAt"`,
    [applicationId, decision],
  );
  return rows[0] ?? null;
}

export async function campaignHasRecordedResult(campaignId, db = pool) {
  const { rowCount } = await db.query(
    `SELECT 1 FROM final_results f JOIN applications a ON a.id = f.application_id
     WHERE a.campaign_id = $1 LIMIT 1`,
    [campaignId],
  );
  return rowCount > 0;
}

// Publishes every recorded, unpublished result of the campaign in one statement. A second
// statement running at the same time waits for the row lock, then finds published_at set and
// matches nothing, so each result is returned (and notified) exactly once.
export async function publishRecorded(campaignId, db) {
  const { rows } = await db.query(
    `UPDATE final_results f SET published_at = NOW()
     FROM applications a
     WHERE a.id = f.application_id AND a.campaign_id = $1 AND f.published_at IS NULL
     RETURNING f.application_id AS "applicationId", f.decision, a.applicant_id AS "accountId",
               f.published_at AS "publishedAt"`,
    [campaignId],
  );
  return rows.sort((a, b) => (a.applicationId < b.applicationId ? -1 : 1));
}
