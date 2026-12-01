# ClubFlow Back End (PA#4)

The Express server in `server/` implements the contract in `docs/api/`. The sections follow the PA#4 rubric ("What BACKEND.md must contain"). Each owner writes the rows of their own screens (`specs/003-pa4-express-server/tasks.md`, T061); a section with no rows yet is still to be written.

## 1. Team

To be written (T061).

## 2. How to run it

To be written (T061).

## 3. Demo accounts

To be written (T061).

## 4. Data model

| Table | Main fields | Links | Migration |
| --- | --- | --- | --- |
| `departments` | `id`, `name` (unique) | Positions belong to one department; a new position reuses the department with the same name. | `020-campaigns.sql` |
| `campaigns` | `id`, `name`, `host_club`, `description`, `instructions`, `opens_on`, `closes_on`, `applications_closed_at`, `interview_date`, `interview_window_start`, `interview_window_end`, `slot_minutes` (15, 20 or 30), `status` (`draft`/`published`), `published_at` | Has many positions. A draft may miss its text fields and dates; a check constraint keeps a published row complete and in date order. | `020-campaigns.sql` |
| `positions` | `id`, `campaign_id`, `department_id`, `name`, `quota`, `description`, `requirements`, `sort_order` | Belongs to a campaign (deleted with it) and a department. `quota`, `description` and `requirements` may be missing in a draft. | `030-positions.sql` |
| `rooms` | `id`, `name` (unique) | Pre-existing rooms every campaign may select; no endpoint manages them. | `040-interview-setup.sql` |
| `campaign_rooms` | `campaign_id`, `room_id` (together the key) | The rooms a campaign's interviews use (`roomIds`). Deleted with the campaign. | `040-interview-setup.sql` |
| `interviewer_positions` | `interviewer_id`, `position_id` (together the key) | The positions an interviewer (a `users` row) may interview for. The campaign is the position's; deleted with the position. | `040-interview-setup.sql` |
| `interviewer_slots` | `id`, `campaign_id`, `interviewer_id`, `starts_at`, `ends_at` (`starts_at < ends_at`) | When an interviewer is available on the campaign's interview date (`availability`). Deleted with the campaign. | `040-interview-setup.sql` |
| `applications` | `id`, `campaign_id`, `applicant_id`, `position_id`, `submitted_at`, student name/ID/year and applicant email/faculty/SOP snapshots, CV storage metadata, `screening_status`, `private_note` | Unique per campaign, applicant and position. Position references are preserved; interview setup locks when one exists. | `050-applications.sql` |
| `application_slots` | `application_id`, `slot_id` | Availability slots selected at application time; one row per selected campaign slot. | `050-applications.sql` |

The seed gives A01 the Executive-only private note `Internal screening note: strong writing sample; ask about weekly availability.`

## 5. Rules and checks

| Rule | Where the server enforces it | Test that proves it |
| --- | --- | --- |
| R1 A campaign publishes only when it is complete | `server/src/services/campaign.service.js` (`publishCampaign`, `campaignErrors`, `positionErrors`, and `coverageErrors` on the setup saved by `PATCH …/interview-setup`); a published row is also kept complete by the check constraint in `server/migrations/020-campaigns.sql` | `server/test/integration/api/campaigns.test.js`: `R1 publishing a campaign with a required field missing returns 400 and it stays a draft`, `R1 publishing a campaign whose closing date is before its opening date returns 400 and it stays a draft`, `R1 publishing a campaign with a position with no quota returns 400 and it stays a draft`, `R1 publishing an already published campaign returns 409 CAMPAIGN_ALREADY_PUBLISHED`, `R1 publishing a campaign whose dates overlap the active one returns 409 ACTIVE_CAMPAIGN_CONFLICT`, `R1 publishing a campaign with no rooms or interviewers returns 400 and it stays a draft`, `R1 publishing a campaign with a position no interviewer is available for returns 400 and it stays a draft`, `R1 publishing a complete campaign returns 200 and status published` |
| R2 Submission needs a published campaign that is accepting applications | `server/src/services/application.service.js` (`campaignIsAccepting`) | `server/test/integration/api/applications.test.js`: `R2 accepts an active published campaign and returns the Applicant-safe application DTO`, `R2 refuses an early-closed campaign`, `R2 refuses a draft campaign` |
| R3 Applicant/campaign/position is unique | Application service check under a campaign row lock and the unique constraint in `050-applications.sql` | `server/test/integration/api/applications.test.js`: `R3 refuses a second application for the same applicant, campaign, and position`, `creates independent applications for two positions of the same applicant`; `server/test/db/applications-seed.test.js`: `R3 the database rejects a direct duplicate applicant, campaign and position` |
| S4 An Applicant sees only their own applications; private notes and submission details stay hidden | `server/src/routes/applicant.routes.js`, `server/src/services/application.service.js`, and `server/src/repositories/application.repository.js` (`listByApplicant`, `toMyApplicationDto`) | `server/test/integration/api/my-applications.test.js`: `S4 lists only the authenticated applicant applications in contract order`, `S4 hides another applicant's applications`, `S4 never exposes the seeded private screening note or private snapshot fields` |
| S5 CV must be a PDF of at most 5 MiB and use a server-made storage name | `server/src/middleware/applicationUpload.middleware.js`, `server/src/validators/application.validators.js`, and `server/src/services/application.service.js` | `server/test/integration/api/applications.test.js`: `S5 rejects bytes without the PDF signature even when the MIME type claims PDF`, `S5 enforces the 5 MiB upload limit`, `S5 requires exactly one CV file` |

### R1 check

On a fresh seed. The first request creates the state the seed does not have: a draft with a required field missing (`instructions`), its closing date before its opening date, and a position with no quota. A draft may hold incomplete values (`docs/api/07-campaign-management.md`).

```http
POST /api/campaigns HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{
  "name": "ClubFlow 2027 Recruitment",
  "hostClub": "Technology and Innovation Club",
  "description": "Recruit the next club cohort.",
  "opensOn": "2027-01-25",
  "closesOn": "2027-01-10",
  "interviewDate": "2027-02-01",
  "interviewWindow": { "start": "09:00", "end": "12:00" },
  "slotMinutes": 30,
  "positions": [
    {
      "departmentName": "Communications",
      "name": "Content",
      "description": "Create useful club content.",
      "requirements": "Clear writing."
    }
  ]
}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{
  "campaign": { "id": "cmp-2027-hk1", "instructions": null, "opensOn": "2027-01-25", "closesOn": "2027-01-10", "status": "draft", "publishedAt": null, … },
  "phase": "draft",
  "positions": [
    { "id": "pos-2027-content", "name": "Content", "quota": null, "applicationCount": 0, … }
  ],
  …
}
```

Publishing it is refused with a message for each field, all at once:

```http
POST /api/campaigns/cmp-2027-hk1/publish HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{
  "error": "The campaign is not complete.",
  "code": "VALIDATION_ERROR",
  "fieldErrors": {
    "instructions": "Required to publish.",
    "closesOn": "The closing date must not be before the opening date.",
    "positions.0.quota": "Quota must be at least 1.",
    "roomIds": "Select at least one room.",
    "assignments": "Every position needs an eligible interviewer."
  }
}
```

The campaign stays a draft:

```http
GET /api/campaigns/cmp-2027-hk1 HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "campaign": { "id": "cmp-2027-hk1", "status": "draft", "publishedAt": null, … },
  "phase": "draft",
  …
}
```

The seeded campaign is already published:

```http
POST /api/campaigns/cmp-2026-hk1/publish HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{
  "error": "Campaign is already published.",
  "code": "CAMPAIGN_ALREADY_PUBLISHED"
}
```

A complete campaign publishes. On a fresh seed, after `POST /api/campaigns` with the contract's example body (which has `instructions`, dates in order and a quota), the interview setup is saved:

```http
PATCH /api/campaigns/cmp-2027-hk1/interview-setup HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{
  "interviewDate": "2027-02-01",
  "interviewWindow": { "start": "09:00", "end": "12:00" },
  "slotMinutes": 30,
  "roomIds": ["room-a201", "room-b105"],
  "assignments": [
    {
      "interviewerId": "iv-giahuy",
      "positionIds": ["pos-2027-content"],
      "availability": [{ "start": "2027-02-01T09:00:00+07:00", "end": "2027-02-01T12:00:00+07:00" }]
    }
  ]
}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "campaign": { "id": "cmp-2027-hk1", "status": "draft", … },
  "interviewSetup": {
    "assignments": [
      { "interviewerId": "iv-giahuy", "interviewerName": "Gia Huy", "positionIds": ["pos-2027-content"], "positionNames": ["Content"], "availability": [{ "start": "2027-02-01T09:00:00+07:00", "end": "2027-02-01T12:00:00+07:00" }], "availabilityText": "09:00-12:00" }
    ],
    "roomIds": ["room-a201", "room-b105"],
    "locked": false,
    "lockReason": null,
    …
  },
  …
}
```

```http
POST /api/campaigns/cmp-2027-hk1/publish HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "campaign": { "id": "cmp-2027-hk1", "status": "published", "publishedAt": "2026-11-30T17:55:43+07:00", … },
  "phase": "before-open",
  …
}
```

## 6. Uploads

`POST /api/applications` accepts one `cv` part. Multer enforces a 5 MiB limit, then the request validator checks the actual first five bytes are `%PDF-` (the browser MIME type is not trusted). The server writes the bytes under a UUID-generated `.pdf` name in `UPLOAD_DIR`; the original display filename is kept separately in the application record. The applicant response contains only the display filename and byte count, not the storage path.

## 7. Sign-in

To be written (T061).

## 8. Product owner decisions

To be written (T061).

## 9. Not done

| What | Why | Done by |
| --- | --- | --- |
| `409 CAMPAIGN_CONFIRMED` is never answered by `PATCH`/`DELETE` on a campaign. | The schedule and its confirmation do not exist yet. | T055 |
| `POST /api/campaigns/{campaignId}/close-applications` never answers `409 CAMPAIGN_LOCKED`. | The schedule and its confirmation do not exist yet. | T055 |
| `GET /api/me/applications` always returns `confirmedInterview: null` and `result: null`. | Schedule confirmation (T055) and final results (T056) are not stored yet, so there is nothing to join. | T055, T056 |
