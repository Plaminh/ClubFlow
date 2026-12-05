-- The one immutable assessment of a confirmed interview (docs/api/05-interviewer.md, C10,
-- rule R8). One row per interview; notes are stored trimmed, 1-2000 characters, and a missing
-- recommendation is NULL. Submitting an assessment does not create a final result.

CREATE TABLE assessments (
  id VARCHAR(64) PRIMARY KEY,
  interview_id VARCHAR(64) NOT NULL UNIQUE REFERENCES interviews (id) ON DELETE CASCADE,
  interviewer_id TEXT NOT NULL REFERENCES users (id),
  notes TEXT NOT NULL CHECK (char_length(notes) BETWEEN 1 AND 2000),
  recommendation VARCHAR(8) CHECK (recommendation IN ('pass', 'fail')),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX assessments_interviewer_id_idx ON assessments (interviewer_id);
