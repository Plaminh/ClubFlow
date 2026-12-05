import pool from '../db/pool.js';

// docs/api/03-review-files.md (C7). Columns are aliased to the contract's field names.

const LOCAL_TIME = `'YYYY-MM-DD"T"HH24:MI:SS"+07:00"'`;

const SUMMARY_COLUMNS = `
  a.id, a.applicant_id AS "applicantId", a.student_name AS "applicantName",
  a.position_id AS "positionId", p.name AS "positionName",
  to_char(a.submitted_at AT TIME ZONE 'Asia/Ho_Chi_Minh', ${LOCAL_TIME}) AS "submittedAt",
  a.screening_status AS "screeningStatus"`;

const FROM_APPLICATIONS = `
  FROM applications a
  JOIN positions p ON p.id = a.position_id AND p.campaign_id = a.campaign_id`;

// $1 campaign, $2 search pattern, $3 position, $4 status; a missing filter is NULL.
const FILTER = `
  WHERE a.campaign_id = $1
    AND ($2::text IS NULL OR a.id ILIKE $2 OR a.student_name ILIKE $2)
    AND ($3::varchar IS NULL OR a.position_id = $3)
    AND ($4::varchar IS NULL OR a.screening_status = $4)`;

// S1: the sort value only selects one of these fixed clauses; it never reaches the SQL text.
const ORDER_BY = Object.freeze({
  newest: 'ORDER BY a.submitted_at DESC, a.id DESC',
  oldest: 'ORDER BY a.submitted_at, a.id',
});

// The search is matched as literal text: LIKE wildcards in it are escaped.
const escapeLike = (text) => text.replace(/[\\%_]/g, '\\$&');

function filterValues(campaignId, { search, positionId, status }) {
  return [
    campaignId,
    search ? `%${escapeLike(search)}%` : null,
    positionId ?? null,
    status ?? null,
  ];
}

function orderBy(sort) {
  const clause = ORDER_BY[sort];
  if (!clause) throw new Error(`Unknown sort ${sort}`);
  return clause;
}

export async function countApplications(campaignId, filter = {}, db = pool) {
  const { rows } = await db.query(
    `SELECT count(*)::integer AS applications,
            count(DISTINCT a.applicant_id)::integer AS applicants,
            count(*) FILTER (WHERE a.screening_status = 'pendingReview')::integer AS "pendingReview",
            count(*) FILTER (WHERE a.screening_status = 'shortlisted')::integer AS shortlisted,
            count(*) FILTER (WHERE a.screening_status = 'rejected')::integer AS rejected
     FROM applications a ${FILTER}`,
    filterValues(campaignId, filter),
  );
  return rows[0];
}

// A NULL limit returns every row (the CSV).
export async function findSummaries(
  campaignId,
  filter,
  { sort, limit = null, offset = 0 },
  db = pool,
) {
  const { rows } = await db.query(
    `SELECT ${SUMMARY_COLUMNS} ${FROM_APPLICATIONS} ${FILTER} ${orderBy(sort)} LIMIT $5 OFFSET $6`,
    [...filterValues(campaignId, filter), limit, offset],
  );
  return rows;
}

// The CSV columns: no CV content and no private note.
export async function findCsvRows(campaignId, filter, { sort }, db = pool) {
  const { rows } = await db.query(
    `SELECT ${SUMMARY_COLUMNS}, a.student_id AS "studentId", a.email
     ${FROM_APPLICATIONS} ${FILTER} ${orderBy(sort)}`,
    filterValues(campaignId, filter),
  );
  return rows;
}

// S4: the application is found only inside the campaign named in the path.
export async function findDetail(campaignId, applicationId, db = pool) {
  const { rows } = await db.query(
    `SELECT ${SUMMARY_COLUMNS},
            a.student_id AS "studentId", a.email, a.faculty, a.year, a.sop,
            a.cv_file_name AS "cvFileName", a.cv_size_bytes AS "cvSizeBytes",
            to_char(a.reviewed_at AT TIME ZONE 'Asia/Ho_Chi_Minh', ${LOCAL_TIME}) AS "reviewedAt",
            a.private_note AS "privateNote",
            ARRAY(SELECT s.slot_id FROM application_slots s
                  WHERE s.application_id = a.id ORDER BY s.slot_id) AS "slotIds",
            ARRAY(SELECT o.id FROM applications o
                  WHERE o.campaign_id = a.campaign_id AND o.applicant_id = a.applicant_id
                    AND o.id <> a.id
                  ORDER BY o.submitted_at, o.id) AS "siblingIds"
     ${FROM_APPLICATIONS}
     WHERE a.id = $1 AND a.campaign_id = $2`,
    [applicationId, campaignId],
  );
  return rows[0] ?? null;
}

export async function applicationExists(campaignId, applicationId, db = pool) {
  const { rowCount } = await db.query(
    'SELECT 1 FROM applications WHERE id = $1 AND campaign_id = $2',
    [applicationId, campaignId],
  );
  return rowCount > 0;
}

export async function updatePrivateNote(campaignId, applicationId, note, db = pool) {
  const { rows } = await db.query(
    `UPDATE applications SET private_note = $3
     WHERE id = $1 AND campaign_id = $2
     RETURNING id, private_note AS "privateNote", screening_status AS "screeningStatus"`,
    [applicationId, campaignId, note],
  );
  return rows[0] ?? null;
}

// R4: one row, and only while it is still pending review, so a decision is never replaced.
// Returns null when no row matched (unknown, other campaign, or already decided).
export async function recordDecision(campaignId, applicationId, decision, db = pool) {
  const { rows } = await db.query(
    `UPDATE applications SET screening_status = $3, reviewed_at = NOW()
     WHERE id = $1 AND campaign_id = $2 AND screening_status = 'pendingReview'
     RETURNING id, screening_status AS "screeningStatus",
       to_char(reviewed_at AT TIME ZONE 'Asia/Ho_Chi_Minh', ${LOCAL_TIME}) AS "reviewedAt"`,
    [applicationId, campaignId, decision],
  );
  return rows[0] ?? null;
}
