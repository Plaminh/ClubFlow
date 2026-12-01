-- The interview schedule of a campaign (docs/api/04-scheduling.md, C8 and C9): one draft or
-- confirmed schedule per campaign, on the date, window and duration chosen at Generate, and one
-- interview row per shortlisted application. Row status, reasons and conflicts are computed on
-- read; only the reason a row could not be placed is stored.

CREATE TABLE schedules (
  campaign_id VARCHAR(64) PRIMARY KEY REFERENCES campaigns (id) ON DELETE CASCADE,
  status VARCHAR(16) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'confirmed')),
  interview_date DATE NOT NULL,
  interview_window_start TIME NOT NULL,
  interview_window_end TIME NOT NULL,
  slot_minutes SMALLINT NOT NULL CHECK (slot_minutes IN (15, 20, 30)),
  dirty BOOLEAN NOT NULL DEFAULT TRUE,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  saved_at TIMESTAMPTZ,
  confirmed_at TIMESTAMPTZ,
  CHECK (interview_window_start < interview_window_end),
  CHECK ((status = 'confirmed') = (confirmed_at IS NOT NULL))
);

-- An interview is either placed (start, end, interviewer and room) or unassigned with a reason.
CREATE TABLE interviews (
  id VARCHAR(64) PRIMARY KEY,
  campaign_id VARCHAR(64) NOT NULL REFERENCES schedules (campaign_id) ON DELETE CASCADE,
  application_id VARCHAR(64) NOT NULL UNIQUE REFERENCES applications (id) ON DELETE CASCADE,
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  interviewer_id TEXT REFERENCES users (id),
  room_id VARCHAR(64) REFERENCES rooms (id),
  unassigned_reason TEXT,
  CHECK (
    (
      starts_at IS NOT NULL AND ends_at > starts_at AND interviewer_id IS NOT NULL
      AND room_id IS NOT NULL AND unassigned_reason IS NULL
    )
    OR (
      starts_at IS NULL AND ends_at IS NULL AND interviewer_id IS NULL
      AND room_id IS NULL AND unassigned_reason IS NOT NULL
    )
  )
);

CREATE INDEX interviews_campaign_id_idx ON interviews (campaign_id);
CREATE INDEX interviews_interviewer_id_idx ON interviews (interviewer_id);
