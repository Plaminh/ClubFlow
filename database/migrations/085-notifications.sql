-- In-app result notifications (docs/api/06-results-notifications.md, T049).
-- Publication (T056) creates exactly one row per published application; T049 only lists the
-- owner's rows and marks them read. The UNIQUE application_id makes a repeated publication
-- unable to create a second notice for the same result.

CREATE TABLE notifications (
  id VARCHAR(64) PRIMARY KEY,
  application_id VARCHAR(64) NOT NULL UNIQUE REFERENCES applications (id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES users (id),
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ
);

CREATE INDEX notifications_account_created_idx
  ON notifications (account_id, created_at DESC, id DESC);
