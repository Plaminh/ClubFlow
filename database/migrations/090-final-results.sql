-- The Executive's Pass/Fail Final Result of an assessed application (docs/api/06-results-notifications.md,
-- C11, T056). One row per application: recording again replaces it until publication sets
-- published_at, after which the row is immutable. Interviewer recommendations are advisory and
-- never copied here.

CREATE TABLE final_results (
  application_id VARCHAR(64) PRIMARY KEY REFERENCES applications (id) ON DELETE CASCADE,
  decision VARCHAR(4) NOT NULL CHECK (decision IN ('pass', 'fail')),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  published_at TIMESTAMPTZ
);
