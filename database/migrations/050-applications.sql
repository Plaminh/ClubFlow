-- Applicant submissions and the campaign availability slots selected with each submission.
CREATE UNIQUE INDEX positions_campaign_id_id_uidx ON positions (campaign_id, id);

CREATE TABLE applications (
  id VARCHAR(64) PRIMARY KEY,
  campaign_id VARCHAR(64) NOT NULL REFERENCES campaigns (id),
  applicant_id VARCHAR(64) NOT NULL REFERENCES users (id),
  position_id VARCHAR(64) NOT NULL REFERENCES positions (id),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  student_name TEXT NOT NULL,
  student_id TEXT NOT NULL,
  email VARCHAR(254) NOT NULL,
  faculty VARCHAR(120) NOT NULL,
  year TEXT NOT NULL,
  sop TEXT NOT NULL,
  cv_storage_name VARCHAR(128) NOT NULL,
  cv_file_name VARCHAR(255) NOT NULL,
  cv_size_bytes INTEGER NOT NULL CHECK (cv_size_bytes > 0 AND cv_size_bytes <= 5242880),
  screening_status VARCHAR(24) NOT NULL DEFAULT 'pendingReview'
    CHECK (screening_status IN ('pendingReview', 'shortlisted', 'rejected')),
  reviewed_at TIMESTAMPTZ,
  private_note TEXT NOT NULL DEFAULT '',
  UNIQUE (campaign_id, applicant_id, position_id),
  FOREIGN KEY (campaign_id, position_id) REFERENCES positions (campaign_id, id)
);

CREATE INDEX applications_campaign_id_idx ON applications (campaign_id);
CREATE INDEX applications_applicant_id_idx ON applications (applicant_id);
CREATE INDEX applications_position_id_idx ON applications (position_id);

CREATE TABLE application_slots (
  application_id VARCHAR(64) NOT NULL REFERENCES applications (id) ON DELETE CASCADE,
  slot_id VARCHAR(64) NOT NULL,
  PRIMARY KEY (application_id, slot_id)
);
