import pool from '../db/pool.js';

const APPLICATION_SELECT = `
  SELECT a.id, a.campaign_id, a.applicant_id, a.position_id, p.name AS position_name,
         to_char(a.submitted_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD"T"HH24:MI:SS"+07:00"') AS submitted_at,
         a.email, a.faculty, a.sop, a.cv_file_name, a.cv_size_bytes, a.screening_status,
         array_agg(s.slot_id ORDER BY s.slot_id) AS slot_ids
  FROM applications a
  JOIN positions p ON p.id = a.position_id AND p.campaign_id = a.campaign_id
  JOIN application_slots s ON s.application_id = a.id`;

export async function lockCampaign(id, db) {
  const { rows } = await db.query(
    `SELECT id, status, applications_closed_at,
            to_char(opens_on, 'YYYY-MM-DD') AS opens_on,
            to_char(closes_on, 'YYYY-MM-DD') AS closes_on,
            to_char(interview_date, 'YYYY-MM-DD') AS interview_date,
            to_char(interview_window_start, 'HH24:MI') AS window_start,
            to_char(interview_window_end, 'HH24:MI') AS window_end
     FROM campaigns WHERE id = $1 FOR UPDATE`,
    [id],
  );
  return rows[0] ?? null;
}

export async function findPosition(campaignId, positionId, db) {
  const { rows } = await db.query(
    'SELECT id, name FROM positions WHERE campaign_id = $1 AND id = $2',
    [campaignId, positionId],
  );
  return rows[0] ?? null;
}

export async function findApplicantProfile(applicantId, db) {
  const { rows } = await db.query(
    `SELECT display_name, student_id, year FROM users
     WHERE id = $1 AND role = 'applicant'`,
    [applicantId],
  );
  return rows[0] ?? null;
}

export async function findDuplicate(campaignId, applicantId, positionId, db) {
  const { rows } = await db.query(
    'SELECT id FROM applications WHERE campaign_id = $1 AND applicant_id = $2 AND position_id = $3',
    [campaignId, applicantId, positionId],
  );
  return rows[0]?.id ?? null;
}

export async function nextApplicationId(db) {
  await db.query("SELECT pg_advisory_xact_lock(hashtext('application-id'))");
  const { rows } = await db.query(
    `SELECT COALESCE(MAX(substring(id FROM 2)::integer), 0) + 1 AS next_id
     FROM applications WHERE id ~ '^A[0-9]+$'`,
  );
  return `A${String(rows[0].next_id).padStart(2, '0')}`;
}

export async function insertApplication(application, db) {
  await db.query(
    `INSERT INTO applications (
       id, campaign_id, applicant_id, position_id, student_name, student_id, email, faculty, year, sop,
       cv_storage_name, cv_file_name, cv_size_bytes
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
    [
      application.id,
      application.campaignId,
      application.applicantId,
      application.positionId,
      application.studentName,
      application.studentId,
      application.email,
      application.faculty,
      application.year,
      application.sop,
      application.cvStorageName,
      application.cvFileName,
      application.cvSizeBytes,
    ],
  );
  for (const slotId of application.slotIds) {
    await db.query('INSERT INTO application_slots (application_id, slot_id) VALUES ($1, $2)', [
      application.id,
      slotId,
    ]);
  }
}

export async function findById(id, db) {
  const { rows } = await db.query(
    `${APPLICATION_SELECT}
     WHERE a.id = $1
     GROUP BY a.id, p.name`,
    [id],
  );
  return rows[0] ?? null;
}

// T046 (docs/api/03-review-files.md): the CV of one application, only when the token owner may
// read it. The interview branch also needs the campaign's confirmed schedule (C9/T055); every
// other case returns no row, so the service answers the same 404 without revealing the record.
export async function findCvForDownload(applicationId, { id: userId, role }, db = pool) {
  if (role === 'executive') {
    const { rows } = await db.query(
      'SELECT cv_storage_name, cv_file_name FROM applications WHERE id = $1',
      [applicationId],
    );
    return rows[0] ?? null;
  }

  if (role === 'applicant') {
    const { rows } = await db.query(
      `SELECT cv_storage_name, cv_file_name FROM applications
       WHERE id = $1 AND applicant_id = $2`,
      [applicationId, userId],
    );
    return rows[0] ?? null;
  }

  if (role === 'interviewer') {
    const { rows } = await db.query(
      `SELECT a.cv_storage_name, a.cv_file_name
       FROM applications a
       JOIN interviews i ON i.application_id = a.id AND i.interviewer_id = $2
       JOIN schedules s ON s.campaign_id = i.campaign_id AND s.status = 'confirmed'
       WHERE a.id = $1`,
      [applicationId, userId],
    );
    return rows[0] ?? null;
  }

  return null;
}

// C6 (docs/api/02-public-applicant.md): only the Applicant's own summary fields. The full C5
// selection above is not used here, so private notes, CV metadata and the student snapshot
// cannot reach an Applicant through this query. The interview joins only once the schedule is
// confirmed and the result only once it is published (T056).
const LOCAL_TIME = `'YYYY-MM-DD"T"HH24:MI:SS"+07:00"'`;
const local = (column) => `to_char(${column} AT TIME ZONE 'Asia/Ho_Chi_Minh', ${LOCAL_TIME})`;
const MY_APPLICATION_SELECT = `
  SELECT a.id, a.campaign_id, c.name AS campaign_name, a.position_id, p.name AS position_name,
         to_char(a.submitted_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD"T"HH24:MI:SS"+07:00"') AS submitted_at,
         a.screening_status,
         i.id AS interview_id, ${local('i.starts_at')} AS interview_start,
         ${local('i.ends_at')} AS interview_end, r.name AS room_name,
         f.decision, ${local('f.published_at')} AS result_published_at
  FROM applications a
  JOIN campaigns c ON c.id = a.campaign_id
  JOIN positions p ON p.id = a.position_id AND p.campaign_id = a.campaign_id
  LEFT JOIN schedules sc ON sc.campaign_id = a.campaign_id AND sc.status = 'confirmed'
  LEFT JOIN interviews i ON i.application_id = a.id AND sc.campaign_id IS NOT NULL
  LEFT JOIN rooms r ON r.id = i.room_id
  LEFT JOIN final_results f ON f.application_id = a.id AND f.published_at IS NOT NULL`;

export async function listByApplicant(applicantId, campaignId, db = pool) {
  const { rows } = await db.query(
    `${MY_APPLICATION_SELECT}
     WHERE a.applicant_id = $1 AND ($2::varchar IS NULL OR a.campaign_id = $2)
     ORDER BY a.submitted_at, a.id`,
    [applicantId, campaignId],
  );
  return rows;
}

export async function countByPosition(campaignId, db = pool) {
  const { rows } = await db.query(
    `SELECT position_id, count(*)::integer AS application_count
     FROM applications WHERE campaign_id = $1 GROUP BY position_id`,
    [campaignId],
  );
  return new Map(rows.map((row) => [row.position_id, row.application_count]));
}

export async function campaignHasApplications(campaignId, db = pool) {
  const { rows } = await db.query('SELECT 1 FROM applications WHERE campaign_id = $1 LIMIT 1', [
    campaignId,
  ]);
  return rows.length > 0;
}

export async function positionHasApplications(campaignId, positionId, db) {
  const { rows } = await db.query(
    'SELECT 1 FROM applications WHERE campaign_id = $1 AND position_id = $2 LIMIT 1',
    [campaignId, positionId],
  );
  return rows.length > 0;
}

export function toMyApplicationDto(row) {
  return {
    id: row.id,
    campaignId: row.campaign_id,
    campaignName: row.campaign_name,
    positionId: row.position_id,
    positionName: row.position_name,
    submittedAt: row.submitted_at,
    screeningStatus: row.screening_status,
    confirmedInterview: row.interview_id
      ? {
          interviewId: row.interview_id,
          start: row.interview_start,
          end: row.interview_end,
          roomName: row.room_name,
        }
      : null,
    result: row.decision ? { decision: row.decision, publishedAt: row.result_published_at } : null,
  };
}

export function toApplicantDto(row) {
  return {
    id: row.id,
    campaignId: row.campaign_id,
    applicantId: row.applicant_id,
    positionId: row.position_id,
    positionName: row.position_name,
    submittedAt: row.submitted_at,
    slotIds: row.slot_ids,
    sop: row.sop,
    cv: { fileName: row.cv_file_name, sizeBytes: row.cv_size_bytes },
    screeningStatus: row.screening_status,
    confirmedInterview: null,
    result: null,
  };
}
