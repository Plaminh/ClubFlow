-- Interview setup of a campaign (docs/api/07-campaign-management.md, C4): the rooms it uses, the
-- positions each interviewer may interview for, and when each interviewer is available.

-- Pre-existing selectable rooms; there is no room-management endpoint.
CREATE TABLE rooms (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE
);

CREATE TABLE campaign_rooms (
  campaign_id VARCHAR(64) NOT NULL REFERENCES campaigns (id) ON DELETE CASCADE,
  room_id VARCHAR(64) NOT NULL REFERENCES rooms (id),
  PRIMARY KEY (campaign_id, room_id)
);

-- Interviewer-position assignments; the campaign is the position's.
CREATE TABLE interviewer_positions (
  interviewer_id TEXT NOT NULL REFERENCES users (id),
  position_id VARCHAR(64) NOT NULL REFERENCES positions (id) ON DELETE CASCADE,
  PRIMARY KEY (interviewer_id, position_id)
);

-- When an interviewer is available on the campaign's interview date.
CREATE TABLE interviewer_slots (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  campaign_id VARCHAR(64) NOT NULL REFERENCES campaigns (id) ON DELETE CASCADE,
  interviewer_id TEXT NOT NULL REFERENCES users (id),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  CHECK (starts_at < ends_at)
);

CREATE INDEX interviewer_positions_position_id_idx ON interviewer_positions (position_id);
CREATE INDEX interviewer_slots_campaign_id_idx ON interviewer_slots (campaign_id);
