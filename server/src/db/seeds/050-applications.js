import { copyFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const sampleCv = fileURLToPath(new URL('../../../../mock/data/sample-cv.pdf', import.meta.url));
const applications = [
  {
    id: 'A01',
    applicant: 'ap-minhanh',
    position: 'pos-content',
    submitted: '2026-11-17T09:10:00+07:00',
    email: 'minh.anh@demo.example',
    faculty: 'Information Technology',
    sop: 'I want to create clear and useful content for new club members.',
    slots: ['slot-0900', 'slot-1000'],
    note: 'Internal screening note: strong writing sample; ask about weekly availability.',
  },
  {
    id: 'A02',
    applicant: 'ap-minhanh',
    position: 'pos-comms',
    submitted: '2026-11-17T09:12:00+07:00',
    email: 'minh.anh@demo.example',
    faculty: 'Information Technology',
    sop: 'I can help keep recruitment communications clear and welcoming.',
    slots: ['slot-0900', 'slot-1000'],
  },
  {
    id: 'A03',
    applicant: 'ap-quocbao',
    position: 'pos-comms',
    submitted: '2026-11-17T09:14:00+07:00',
    email: 'quoc.bao@demo.example',
    faculty: 'Design',
    sop: 'I enjoy coordinating messages and making information easy to follow.',
    slots: ['slot-1000'],
  },
];

export default async function seed(client, { uploadDir }) {
  const sizeBytes = (await stat(sampleCv)).size;
  for (const application of applications) {
    const storageName = `seed-${application.id.toLowerCase()}.pdf`;
    await copyFile(sampleCv, path.join(uploadDir, storageName));
    await client.query(
      `INSERT INTO applications (
         id, campaign_id, applicant_id, position_id, submitted_at, email, faculty, sop,
         student_name, student_id, year, cv_storage_name, cv_file_name, cv_size_bytes, private_note
       ) VALUES ($1, 'cmp-2026-hk1', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'cv.pdf', $12, $13)`,
      [
        application.id,
        application.applicant,
        application.position,
        application.submitted,
        application.email,
        application.faculty,
        application.sop,
        application.applicant === 'ap-minhanh' ? 'Nguyen Minh Anh' : 'Pham Quoc Bao',
        application.applicant === 'ap-minhanh' ? '26DEMO0142' : '26DEMO0177',
        application.applicant === 'ap-minhanh' ? 'Year 2' : 'Year 3',
        storageName,
        sizeBytes,
        application.note ?? '',
      ],
    );
    for (const slotId of application.slots) {
      await client.query(
        'INSERT INTO application_slots (application_id, slot_id) VALUES ($1, $2)',
        [application.id, slotId],
      );
    }
  }
}
