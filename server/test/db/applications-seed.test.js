import { readFile } from 'node:fs/promises';
import { pool, resetDatabase } from '../helpers/db.js';

beforeAll(async () => resetDatabase());
afterAll(async () => {
  await resetDatabase();
  await pool.end();
});

describe('Applications migration and seed (T044)', () => {
  it('creates the application and availability tables and seeds A01-A03 but not studentC', async () => {
    const { rows } = await pool.query(
      `SELECT a.id, a.applicant_id, a.position_id, a.student_name, a.student_id, a.year,
              a.sop, a.cv_file_name,
              array_agg(s.slot_id ORDER BY s.slot_id) AS slot_ids
       FROM applications a JOIN application_slots s ON s.application_id = a.id
       GROUP BY a.id ORDER BY a.id`,
    );
    expect(rows.map(({ id }) => id)).toEqual(['A01', 'A02', 'A03']);
    expect(rows[0]).toMatchObject({
      applicant_id: 'ap-minhanh',
      position_id: 'pos-content',
      student_name: 'Nguyen Minh Anh',
      student_id: '26DEMO0142',
      year: 'Year 2',
    });
    expect(rows[0].slot_ids).toEqual(['slot-0900', 'slot-1000']);
    expect(rows[1]).toMatchObject({ applicant_id: 'ap-minhanh', position_id: 'pos-comms' });
    expect(rows[2]).toMatchObject({ applicant_id: 'ap-quocbao', position_id: 'pos-comms' });
    const studentC = await pool.query(
      "SELECT count(*)::int AS count FROM applications WHERE applicant_id = 'ap-lanchi'",
    );
    expect(studentC.rows[0].count).toBe(0);

    const migration = await readFile(
      new URL('../../../database/migrations/050-applications.sql', import.meta.url),
      'utf8',
    );
    expect(migration).toContain('UNIQUE (campaign_id, applicant_id, position_id)');
    const lockCampaign = await pool.query(
      "SELECT count(*)::int AS count FROM applications WHERE campaign_id = 'cmp-2026-hk1'",
    );
    expect(lockCampaign.rows[0].count).toBe(3);
  });

  it('R3 the database rejects a direct duplicate applicant, campaign and position', async () => {
    const insertDuplicate = () =>
      pool.query(
        `INSERT INTO applications (
           id, campaign_id, applicant_id, position_id, student_name, student_id, email, faculty,
           year, sop, cv_storage_name, cv_file_name, cv_size_bytes
         ) VALUES ('A99', 'cmp-2026-hk1', 'ap-minhanh', 'pos-content', 'Nguyen Minh Anh',
                   '26DEMO0142', 'minh.anh@demo.example', 'Information Technology', 'Year 2',
                   'Duplicate application.', 'duplicate.pdf', 'cv.pdf', 1024)`,
      );

    await expect(insertDuplicate()).rejects.toMatchObject({ code: '23505' });
    const { rows } = await pool.query(
      "SELECT count(*)::int AS count FROM applications WHERE id = 'A99'",
    );
    expect(rows[0].count).toBe(0);
  });
});
