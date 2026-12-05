# ClubFlow Back End (PA#4)

The Express server in `server/` implements the contract in `docs/api/`. The sections follow the PA#4 rubric ("What BACKEND.md must contain"). Each check below runs on a fresh seed (`npm run seed`, then `npm start`); where it needs a state the seed does not have, it starts with the requests that create it through the API.

## 1. Team

| Full name | Student ID |
| --- | --- |
| Phan Lê Anh Minh | 24127082 |
| Huỳnh Thái Hoàng | 24127171 |
| Hồ Phan Như Nguyệt | 24127211 |

## 2. How to run it

Database: PostgreSQL 17 (`docker compose up -d postgres` starts one on `localhost:5433`; any empty PostgreSQL 17 database works). Node.js 22. In `server/`:

```sh
npm ci --ignore-scripts
cp .env.example .env      # then set DATABASE_URL and a long random JWT_SECRET
npm run seed              # drops the schema, runs database/migrations/*.sql, loads database/seeds/: the same state every run
npm start                 # http://localhost:3001/api
npm test                  # offline, against the empty database in DATABASE_URL; the tests create what they need
```

Front end: `npm ci` at the root, `NODE_ENV=production npm run build` in `client/`, then `npx vite preview` in `client/` (port 4173, proxies `/api` to port 3001).

| Variable in `.env.example` | Meaning |
| --- | --- |
| `PORT` | Port the API listens on, on every interface (3001; the Vite proxy forwards `/api` there). |
| `DATABASE_URL` | PostgreSQL connection string; the only setting used to find the database. |
| `JWT_SECRET` | Secret that signs sign-in tokens. Without it the server stops with a message. |
| `JWT_EXPIRES_IN` | Token lifetime in minutes or hours, at most `24h` (example `8h`). |
| `UPLOAD_DIR` | Folder for uploaded CVs, relative to `server/` (`./uploads`), outside `src/` and ignored by Git. |
| `APP_TODAY` | The business date "today" (`2026-11-18`, inside the seeded campaign's application period). |

## 3. Demo accounts

Every account has the password `ClubFlowDemo!`, stored only as a bcryptjs hash. Sign in with the user name: `POST /api/auth/login` with `username` and `password`.

| Name in examples | Role | User name | E-mail | Password |
| --- | --- | --- | --- | --- |
| `exec` | Executive | `exec` | `executive@clubflow.demo.example` | `ClubFlowDemo!` |
| `studentA` | Applicant (A01 Content, A02 Communications) | `studentA` | `minh.anh@demo.example` | `ClubFlowDemo!` |
| `studentB` | Applicant (A03, an application of their own) | `studentB` | `quoc.bao@demo.example` | `ClubFlowDemo!` |
| `int-content` | Interviewer, Content | `int-content` | `gia.huy@clubflow.demo.example` | `ClubFlowDemo!` |
| `int-comms` | Interviewer, Communications | `int-comms` | `linh.tran@clubflow.demo.example` | `ClubFlowDemo!` |
| `studentC` | Applicant with no application (new applications in the examples) | `studentC` | `lan.chi@demo.example` | `ClubFlowDemo!` |

No person is both an applicant and an interviewer. The seed's internal screening note on A01 reads `Internal screening note: strong writing sample; ask about weekly availability.`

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
| `schedules` | `campaign_id` (key), `status` (`draft`/`confirmed`), `interview_date`, `interview_window_start`, `interview_window_end`, `slot_minutes` (15, 20 or 30), `dirty`, `generated_at`, `saved_at`, `confirmed_at` | One schedule per campaign, on the settings chosen at Generate (the campaign's own setup is not changed). Generate replaces it. Deleted with the campaign. | `070-schedule.sql` |
| `interviews` | `id` (`int-<application id>`), `campaign_id`, `application_id` (unique), `starts_at`, `ends_at`, `interviewer_id`, `room_id`, `unassigned_reason` | One row per shortlisted application of the schedule (deleted with it). A check constraint keeps a row either placed (start, end, interviewer, room) or unassigned with a reason. Row status, reasons and conflicts are computed on every read. | `070-schedule.sql` |
| `assessments` | `id` (`as-<application id>`), `interview_id` (unique), `interviewer_id`, `notes` (1-2000 characters), `recommendation` (`pass`, `fail` or NULL), `submitted_at` | One immutable assessment per confirmed interview. The unique `interview_id` and `ON CONFLICT … DO NOTHING` keep it to one row even when two submissions arrive at once. It never creates a final result. | `080-assessments.sql` |
| `final_results` | `application_id` (key), `decision` (`pass`/`fail`), `recorded_at`, `published_at` (NULL until published) | One row per assessed application, deleted with it. Recording again replaces an unpublished row; a published row never changes. Interviewer recommendations are not copied here. | `090-final-results.sql` |

The seed gives A01 the Executive-only private note `Internal screening note: strong writing sample; ask about weekly availability.`

## 5. Rules and checks

| Rule | Where the server enforces it | Test that proves it |
| --- | --- | --- |
| R1 A campaign publishes only when it is complete | `server/src/services/campaign.service.js` (`publishCampaign`, `campaignErrors`, `positionErrors`, and `coverageErrors` on the setup saved by `PATCH …/interview-setup`); a published row is also kept complete by the check constraint in `database/migrations/020-campaigns.sql` | `server/test/integration/api/campaigns.test.js`: `R1 publishing a campaign with a required field missing returns 400 and it stays a draft`, `R1 publishing a campaign whose closing date is before its opening date returns 400 and it stays a draft`, `R1 publishing a campaign with a position with no quota returns 400 and it stays a draft`, `R1 publishing an already published campaign returns 409 CAMPAIGN_ALREADY_PUBLISHED`, `R1 publishing a campaign whose dates overlap the active one returns 409 ACTIVE_CAMPAIGN_CONFLICT`, `R1 publishing a campaign with no rooms or interviewers returns 400 and it stays a draft`, `R1 publishing a campaign with a position no interviewer is available for returns 400 and it stays a draft`, `R1 publishing a complete campaign returns 200 and status published` |
| R2 Submission needs a published campaign that is accepting applications | `server/src/services/application.service.js` (`campaignIsAccepting`) | `server/test/integration/api/applications.test.js`: `R2 accepts an active published campaign and returns the Applicant-safe application DTO`, `R2 refuses an early-closed campaign`, `R2 refuses a draft campaign` |
| R3 Applicant/campaign/position is unique | Application service check under a campaign row lock and the unique constraint in `050-applications.sql` | `server/test/integration/api/applications.test.js`: `R3 refuses a second application for the same applicant, campaign, and position`, `creates independent applications for two positions of the same applicant`; `server/test/db/applications-seed.test.js`: `R3 the database rejects a direct duplicate applicant, campaign and position` |
| R4 A decision changes one application, once | `server/src/repositories/review.repository.js` (`recordDecision`: one `UPDATE … WHERE id = $1 AND campaign_id = $2 AND screening_status = 'pendingReview'`, so a decision is never replaced, even by two requests at once) and `server/src/services/review.service.js` (`recordScreeningDecision`: `409 SCREENING_ALREADY_DECIDED`); the note is a column of its own application row | `server/test/integration/api/review.test.js`: `R4 shortlisting A01 changes only A01 and leaves A02 pending review`, `R4 rejecting A02 leaves A01 as it was`, `R4 a second decision on A01 returns 409 SCREENING_ALREADY_DECIDED and A01 stays shortlisted`, `R4 the internal note stays with the application it was written on`, `R4 a decision other than shortlisted or rejected returns 400 and A01 stays pending` |
| R5 The draft schedule follows the brief | `server/src/services/schedule.service.js` (`generateDraft`: `409` unless applications are closed, every application reviewed and one shortlisted; `firstFit`: only shortlisted applications, by `submittedAt` then ID, earliest start first, then interviewers assigned to the position and rooms by ID, all three free and available, no backtracking; an application that fits nowhere is stored Unassigned with its reason and stays shortlisted; `editRow`: the time must be inside the draft window and the applicant's availability, the interviewer assigned to the position and available, the room one of the campaign's) | `server/test/integration/api/schedule.test.js`: `R5 generation is first-fit in submittedAt then ID order, earliest time, interviewers then rooms by ID`, `R5 the same input generates the same draft`, `R5 only shortlisted applications are scheduled, on the chosen settings`, `R5 an application that fits nowhere is Unassigned with its reason, not rejected`, `R5 an application whose applicant is never available in the window is Unassigned with that reason` |
| R6 Every edit is checked again | `server/src/services/schedule.service.js` (`rowsOf`: on every read, each pair of placed rows that overlap and share the applicant, the interviewer or the room becomes `conflict`, each naming the other; adjacent interviews do not overlap; `editRow` refuses an interviewer of another position, a time outside the window or the applicant's availability, and a room outside the campaign with `400`, and changes nothing) | `server/test/integration/api/schedule.test.js`: `R6 moving A02 onto A01 makes both Conflict, naming each other (applicant)`, `R6 giving one interviewer two interviews at once makes both Conflict`, `R6 giving one room two interviews at once makes both Conflict`, `R6 an edit is checked again: wrong interviewer, time or room is refused and nothing changes` |
| R7 Confirmation is atomic and locks the schedule | `server/src/services/schedule.service.js` (`confirmSchedule`: one transaction under the campaign row lock; `409 SCHEDULE_ALREADY_CONFIRMED` first, then `409 SCHEDULE_NOT_READY` with `details.conditions` unless `APPLICATIONS_CLOSED`, `ALL_REVIEWED`, `DRAFT_SAVED`, `ALL_ASSIGNED` and `NO_CONFLICTS` all hold; then one `UPDATE schedules` in `schedule.repository.js` (`markConfirmed`), so every row is confirmed together or none is). The lock: `schedule.service.js` (`refuseConfirmed`: generate, row edit and save answer `409 SCHEDULE_CONFIRMED`), `server/src/services/review.service.js` (`refuseConfirmed`: note and decision answer `409 SCHEDULE_CONFIRMED`, detail `locked: true`), `server/src/services/campaign.service.js` (`editableCampaign`: campaign edit, position removal and interview setup answer `409 CAMPAIGN_CONFIRMED`; `closeApplications` answers `409 CAMPAIGN_LOCKED`; the view shows `locked: true`, `lockReason: scheduleConfirmed`) | `server/test/integration/api/schedule-confirm.test.js`: `R7 confirm with an unsaved or unassigned draft returns 409 SCHEDULE_NOT_READY`, `R7 confirm with a conflict names the applications that block it`, `R7 confirm before applications are closed and reviewed, or before any draft, returns 409 SCHEDULE_NOT_READY`, `R7 confirm on a saved draft with every application assigned and no conflict returns 200 and every row is confirmed`, `R7 a second confirm returns 409 SCHEDULE_ALREADY_CONFIRMED`, `R7 two confirmations sent at once: one is confirmed, the other is refused`, `R7 only the executive confirms, and an unknown campaign is 404`, `R7 generating after confirmation returns 409 SCHEDULE_CONFIRMED`, `R7 a screening decision or private note after confirmation returns 409 SCHEDULE_CONFIRMED`, `R7 editing the campaign, removing a position, changing the interview setup or closing applications after confirmation returns 409`, `R7 the campaign view shows the confirmed lock` |
| R8 An assessment belongs to the assigned Interviewer, only after the schedule is confirmed, and only once | `server/src/routes/interviewer.routes.js` (`authenticate`, `requireRole('interviewer')`), `server/src/services/assessment.service.js` (the interviewer id comes from the token; an unknown or unassigned interview is `404 INTERVIEW_NOT_FOUND`, then `409 SCHEDULE_NOT_CONFIRMED`, then `409 ASSESSMENT_ALREADY_SUBMITTED`), `server/src/repositories/assessment.repository.js` (`findAssignedInterview` filters on `interviewer_id`; `insertAssessment` uses `ON CONFLICT (interview_id) DO NOTHING`), and `database/migrations/080-assessments.sql` (`UNIQUE (interview_id)`, `notes` 1-2000 characters) | `server/test/integration/api/assessments.test.js`: `R8 the assigned interviewer submits one assessment after confirmation`, `R8 an assessment before confirmation returns 409 SCHEDULE_NOT_CONFIRMED`, `R8 a second assessment for the same interview returns 409 ASSESSMENT_ALREADY_SUBMITTED`, `R8 two assessments sent at once: one is accepted and the other refused`, `R8 an interviewer not assigned to the interview gets 404 INTERVIEW_NOT_FOUND`, `R8 only an interviewer may submit and a token is required`, `R8 notes are required, trimmed, and at most 2000 characters`, `R8 recommendation is optional pass, fail, or null`, `R8 the interviewer id comes from the token, not the request body`, `R8 a refused duplicate leaves the stored assessment unchanged` |
| R8 (results) Only the Executive records a Pass/Fail Final Result, only for an assessed application on a confirmed schedule, and a published result never changes | `server/src/routes/result.routes.js` (`authenticate`, `requireRole('executive')`; `finalResultBody` accepts only `pass` or `fail`), `server/src/services/result.service.js` (`recordResult`: `404 APPLICATION_NOT_FOUND`, then `409 SCHEDULE_NOT_CONFIRMED`, then `409 ASSESSMENT_REQUIRED`, then `409 RESULT_ALREADY_PUBLISHED`; `publishResults`: one transaction, `409 NO_RECORDED_RESULTS` only when no result was ever recorded), `server/src/repositories/result.repository.js` (`upsertUnpublished` has `WHERE published_at IS NULL`; `publishRecorded` is one `UPDATE … WHERE published_at IS NULL RETURNING`, so two publications at once publish each result once), `server/src/services/notification.service.js` (`createResultNotices`, same transaction client; `UNIQUE (application_id)` on `notifications`), and `database/migrations/090-final-results.sql` | `server/test/integration/api/results.test.js`: `R8 the workspace lists every interviewed application with its assessment state`, `R8 before confirmation the workspace has no rows and lists the rejected ids`, `R8 the Executive records Pass and Fail for assessed applications`, `R8 an unpublished decision can be replaced`, `R8 a decision other than pass or fail returns 400 VALIDATION_ERROR`, `R8 a decision before the schedule is confirmed returns 409 SCHEDULE_NOT_CONFIRMED`, `R8 a decision without an assessment returns 409 ASSESSMENT_REQUIRED`, `R8 a published decision is immutable: 409 RESULT_ALREADY_PUBLISHED`, `R8 publishing creates one notification per applicant that GET /api/me/notifications returns`, `R8 publishing twice creates no second notification and returns an empty list`, `R8 two publications sent at once publish every result exactly once`, `R8 publishing a campaign that never had a recorded result returns 409 NO_RECORDED_RESULTS`, `R8 the applicant sees a result only after it is published`, `R8 an applicant or an interviewer gets 403 ROLE_FORBIDDEN, no token gets 401, the Executive succeeds` |
| S1 Search, filter and sort never build SQL from request text (C7 review; C6/C10 `campaignId`; T049 `unreadOnly`) | `server/src/validators/review.validators.js` (`sort` and `status` are closed lists: anything else is `400 INVALID_QUERY`) and `server/src/repositories/review.repository.js` (values only in `$1`–`$6` placeholders; `sort` only picks one of two fixed `ORDER BY` clauses; LIKE wildcards in `search` are escaped); `server/src/validators/application.validators.js` and `server/src/validators/interview.validators.js` (`campaignId` is a bounded string checked against an existing campaign; an unknown value is `400 INVALID_QUERY`); `server/src/validators/notification.validators.js` (`unreadOnly` is `true|false`); their repositories keep the value in a `$n` placeholder | `server/test/integration/api/review.test.js`: `S1 sort by an unknown field returns 400`, `S1 an injection string in search returns no extra rows`, `S1 an injection string in a filter returns no extra rows`, `S1 positionId injection returns no extra rows and keeps campaign statistics`, `S1 injection in search or positionId cannot change campaign statistics or stored data`; `server/test/integration/api/my-applications.test.js`: `S1 campaignId injection cannot broaden the list or reveal another applicant`; `server/test/integration/api/interviews.test.js`: `S1 campaignId injection cannot broaden the interviewer list`; `server/test/integration/api/notifications.test.js`: `S1 unreadOnly injection is refused and GET never mutates readAt`, `S1 unreadOnly filter stays inside the authenticated applicant` |
| S4 An Applicant sees only their own applications; private notes and submission details stay hidden. Executive review endpoints answer only for the campaign in the path, and only to the Executive | `server/src/routes/applicant.routes.js`, `server/src/services/application.service.js`, and `server/src/repositories/application.repository.js` (`listByApplicant`, `toMyApplicationDto`, `findCvForDownload`); `server/src/routes/application.routes.js` and `server/src/services/application.service.js` (`getApplicationCv`: unknown, unauthorized and missing-file are the same `404`, and the stored name must resolve inside `UPLOAD_DIR`); `server/src/routes/review.routes.js` (`requireRole('executive')`) and `server/src/repositories/review.repository.js` (every query has `campaign_id = $n`); `server/src/routes/me-interviews.routes.js` and `server/src/routes/interviewer.routes.js` (`authenticate`, `requireRole('interviewer')`), `server/src/services/interview.service.js` and `server/src/repositories/interview.repository.js` (both queries filter on `i.interviewer_id = $2` and require `s.status = 'confirmed'`, and the detail never selects `private_note`) | `server/test/integration/api/my-applications.test.js`: `S4 lists only the authenticated applicant applications in contract order`, `S4 hides another applicant's applications`, `S4 never exposes the seeded private screening note or private snapshot fields`; `server/test/integration/api/review.test.js`: `S4 an application of another campaign returns 404 and nothing changes`, `S4 an unknown application returns 404 APPLICATION_NOT_FOUND`, `S4 applicants and interviewers get 403 and never the note on A01`, `S4 without a token every review endpoint returns 401`; `server/test/integration/api/application-cv.test.js`: `S4 the owning applicant downloads the seeded PDF`, `S4 another applicant's CV answers 404 APPLICATION_NOT_FOUND`, `S4 an unknown application answers 404 APPLICATION_NOT_FOUND`, `S4 a request with no token answers 401 INVALID_TOKEN`, `S4 a request with an invalid token answers 401 INVALID_TOKEN`, `S4 an executive downloads any existing application`; `server/test/integration/api/interviews.test.js`: `S4 list is interviewer-only and needs a token`, `S4 detail is interviewer-only and needs a token`, `S4 returns the permitted interview, student, statement and CV metadata`, `S4 the detail of the other assigned interviewer is its own row`, `S4 never exposes the Executive private note`, `S4 an interview assigned to someone else is 404 INTERVIEW_NOT_FOUND`, `S4 an unknown interview is 404 INTERVIEW_NOT_FOUND` |
| S5 CV must be a PDF of at most 5 MiB and use a server-made storage name | `server/src/middleware/applicationUpload.middleware.js`, `server/src/validators/application.validators.js`, `server/src/services/application.service.js`, `server/src/routes/application.routes.js` (`GET /:applicationId/cv`, `authenticate` only), and `server/src/controllers/application.controller.js` (`downloadApplicationCv`: explicit `application/pdf`, `nosniff`, `Cache-Control: private, no-store`, sanitized inline `Content-Disposition`) | `server/test/integration/api/applications.test.js`: `S5 rejects bytes without the PDF signature even when the MIME type claims PDF`, `S5 enforces the 5 MiB upload limit`, `S5 requires exactly one CV file`; `server/test/integration/api/application-cv.test.js`: `S5 an assigned interviewer gets 404 before the schedule is confirmed`, `S5 an assigned interviewer gets 404 on a saved but unconfirmed schedule`, `S5 an assigned interviewer downloads after confirmation`, `S5 an interviewer assigned to another application gets 404 after confirmation`, `S5 a missing stored file answers 404 APPLICATION_NOT_FOUND`, `S5 a storage name outside UPLOAD_DIR answers 404 and serves no file`, `S5 an unsafe stored file name cannot inject a header` |
| S4 Applicant notifications are owner-only | `server/src/routes/notification.routes.js` (`authenticate`, `requireRole('applicant')`), `server/src/services/notification.service.js`, and `server/src/repositories/notification.repository.js` (`listByAccount`, `countUnread`, `markAllRead`; every query filters on `account_id = $1`) | `server/test/integration/api/notifications.test.js`: `S4 hides another applicant notifications`, `S4 never marks another applicant notifications read` |
| S2 No secret in the code or the history | `server/src/config/env.js` is the only module that reads `process.env`; every variable is required, with no fallback, and a missing `JWT_SECRET` stops the server with a message. `server/.env` is ignored by Git; `server/.env.example` has placeholders only. `DB_PASSWORD: ci-only-not-a-secret` in the history of `.github/workflows/ci.yml` is a throwaway value for a database that exists only inside the CI run. | `server/test/security/S2-secrets.test.js`: `S2 the server stops with a message when JWT_SECRET is missing, and starts when it is set`, `S2 only config/env.js reads process.env, so no other module can fall back to a default secret`, `S2 config/env.js has no fallback value for JWT_SECRET or DATABASE_URL` |
| S3 No CORS for any origin | `server/src/app.js` has no CORS middleware: the front end calls relative `/api` paths through the Vite proxy, so no `Access-Control-Allow-Origin` header is ever sent. | `server/test/security/S3-cors.test.js`: `S3 a request from another origin gets no Access-Control-Allow-Origin header`, `S3 a preflight from another origin is not allowed` |

Every protected endpoint answers `401 INVALID_TOKEN` with no token, a token signed with another secret, `alg: none`, an expired token or an edited payload (`server/src/middleware/auth.middleware.js`, `server/test/security/auth-401.test.js`).

### R2 check

On a fresh seed, as `studentC` (no application yet). A statement over 300 words, or an availability slot the club does not offer, is refused with a message for the field and nothing is stored (the PDF and size checks are under S5):

```sh
curl -i -X POST http://localhost:3001/api/applications \
  -H "Authorization: Bearer {{token:studentC}}" \
  -F "campaignId=cmp-2026-hk1" -F "positionId=pos-content" \
  -F "email=lan.chi@demo.example" -F "faculty=Business Administration" \
  -F "sop=Hello" -F "slotIds=slot-2300" \
  -F "cv=@{{file:cv.pdf:200KB}};type=application/pdf"
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{ "error": "…", "code": "VALIDATION_ERROR", "fieldErrors": { "slotIds": "Choose only availability slots offered by this campaign." } }
```

```http
GET /api/me/applications HTTP/1.1
Authorization: Bearer {{token:studentC}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{ "items": [], … }
```

After `POST /api/campaigns/cmp-2026-hk1/close-applications` as `exec`, the same request with valid fields answers `409 APPLICATIONS_CLOSED`.

### R3 check

On a fresh seed. Student A applying for Content again gets `409` with the id of A01:

```sh
curl -i -X POST http://localhost:3001/api/applications \
  -H "Authorization: Bearer {{token:studentA}}" \
  -F "campaignId=cmp-2026-hk1" -F "positionId=pos-content" \
  -F "email=minh.anh@demo.example" -F "faculty=Information Technology" \
  -F "sop=I want to write for the club." -F "slotIds=slot-0900" \
  -F "cv=@{{file:cv.pdf:200KB}};type=application/pdf"
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{ "error": "…", "code": "DUPLICATE_APPLICATION", "details": { "existingApplicationId": "A01" } }
```

Applying for another position of the same campaign is allowed: `studentC` applying for `pos-content` and then `pos-comms` gets `201` twice (`A04`, `A05`), as in `docs/api/02-public-applicant.md`.

### S2 check

```sh
# every commit on every branch: no .env file, no connection string with a password
git log --all --name-only --format= | grep -E '(^|/)\.env$'
git log --all -p | grep -E 'postgres(ql)?://[^:/@ ]+:[^@ ]+@'
git log --all -p | grep -E '^\+.*JWT_SECRET\s*=' | sort -u   # placeholders and the CI's random value only

# start the server without JWT_SECRET (in server/, with JWT_SECRET removed from .env)
npm start
# Configuration error: missing required environment variable JWT_SECRET.
# Copy server/.env.example to server/.env and set every variable.
# (exit code 1; the server does not listen)
```

### S3 check

```http
GET /api/health HTTP/1.1
Origin: http://attacker.example
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{ "status": "ok" }
```

The answer has no `Access-Control-Allow-Origin` header (`curl -i` shows none), and a preflight `OPTIONS` from that origin gets none either.

### S4 check

On a fresh seed. `studentB` cannot open A01 or its CV, nor list the campaign's applications:

```http
GET /api/applications/A01/cv HTTP/1.1
Authorization: Bearer {{token:studentB}}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{ "error": "…", "code": "APPLICATION_NOT_FOUND" }
```

```http
GET /api/campaigns/cmp-2026-hk1/applications HTTP/1.1
Authorization: Bearer {{token:studentB}}
Accept: application/json
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{ "error": "…", "code": "ROLE_FORBIDDEN" }
```

`studentA` cannot shortlist (the same `403` for reject, schedule edits, confirmation and results):

```http
POST /api/campaigns/cmp-2026-hk1/applications/A01/screening-decision HTTP/1.1
Authorization: Bearer {{token:studentA}}
Content-Type: application/json

{ "decision": "shortlisted" }
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{ "error": "…", "code": "ROLE_FORBIDDEN" }
```

`int-comms` cannot read A01's interview (assigned to `int-content`), before or after confirmation:

```http
GET /api/interviews/int-A01 HTTP/1.1
Authorization: Bearer {{token:int-comms}}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{ "error": "…", "code": "INTERVIEW_NOT_FOUND" }
```

Without a token, a CV answers `401`:

```http
GET /api/applications/A01/cv HTTP/1.1
```

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json

{ "error": "…", "code": "INVALID_TOKEN" }
```

The note on A01 is in no answer to an applicant or an interviewer (`S4 never exposes the seeded private screening note …`, `S4 applicants and interviewers get 403 and never the note on A01`).

### S5 check

On a fresh seed, as `studentC`. A PDF of 5 MB plus one byte:

```sh
curl -i -X POST http://localhost:3001/api/applications \
  -H "Authorization: Bearer {{token:studentC}}" \
  -F "campaignId=cmp-2026-hk1" -F "positionId=pos-content" \
  -F "email=lan.chi@demo.example" -F "faculty=Business Administration" \
  -F "sop=I would like to write clear posts." -F "slotIds=slot-0900" \
  -F "cv=@{{file:cv.pdf:5242881B}};type=application/pdf"
```

```http
HTTP/1.1 413 Payload Too Large
Content-Type: application/json

{ "error": "The request is too large.", "code": "PAYLOAD_TOO_LARGE", "fieldErrors": { "cv": "The file is larger than allowed." } }
```

An HTML file named `cv.pdf` sent as `application/pdf` (`printf '<html><script>alert(1)</script></html>' > cv.pdf` first, then the same `curl` with `-F "cv=@cv.pdf;type=application/pdf"`) answers `400 VALIDATION_ERROR` with `"cv": "The file must begin with the PDF signature."`. Neither leaves a file in `UPLOAD_DIR`. A real PDF sent with `filename=../../index.js` answers `201` and is stored as `<uuid>.pdf` inside `UPLOAD_DIR`; `GET /api/applications/{id}/cv` serves it as `application/pdf` with `X-Content-Type-Options: nosniff`.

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

A complete campaign publishes. The draft above is completed through the API (instructions, dates in order, a quota):

```http
PATCH /api/campaigns/cmp-2027-hk1 HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{
  "instructions": "Upload a PDF CV and choose your available slots.",
  "opensOn": "2027-01-10",
  "closesOn": "2027-01-25",
  "positions": [
    {
      "id": "pos-2027-content",
      "departmentName": "Communications",
      "name": "Content",
      "quota": 2,
      "description": "Create useful club content.",
      "requirements": "Clear writing."
    }
  ]
}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "campaign": { "id": "cmp-2027-hk1", "status": "draft", … },
  …
}
```

Then its interview setup is saved:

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

### R4 check

On a fresh seed, where A01, A02 and A03 are pending review and A01 has the seeded note. Shortlisting A01 changes only A01:

```http
POST /api/campaigns/cmp-2026-hk1/applications/A01/screening-decision HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "decision": "shortlisted" }
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{ "id": "A01", "screeningStatus": "shortlisted", "reviewedAt": "…" }
```

A02 is still as it was, without A01's note:

```http
GET /api/campaigns/cmp-2026-hk1/applications/A02 HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{ "id": "A02", "screeningStatus": "pendingReview", "reviewedAt": null, "privateNote": "", … }
```

A second decision on A01 is refused and A01 stays shortlisted:

```http
POST /api/campaigns/cmp-2026-hk1/applications/A01/screening-decision HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "decision": "rejected" }
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{ "error": "Screening has already been decided.", "code": "SCREENING_ALREADY_DECIDED" }
```

### R5 check

Opening requests on a fresh seed (close applications, shortlist A01, A02 and A03):

```http
POST /api/campaigns/cmp-2026-hk1/close-applications HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "campaign": {
    "id": "cmp-2026-hk1",
    "name": "ClubFlow 2026 Recruitment",
    "status": "published",
    "applicationsClosedAt": "…"
  },
  "phase": "closed",
  "acceptingApplications": false
}
```

```http
POST /api/campaigns/cmp-2026-hk1/applications/A01/screening-decision HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "decision": "shortlisted" }
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "id": "A01",
  "screeningStatus": "shortlisted",
  "reviewedAt": "…"
}
```

```http
POST /api/campaigns/cmp-2026-hk1/applications/A02/screening-decision HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "decision": "shortlisted" }
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "id": "A02",
  "screeningStatus": "shortlisted",
  "reviewedAt": "…"
}
```

```http
POST /api/campaigns/cmp-2026-hk1/applications/A03/screening-decision HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "decision": "shortlisted" }
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "id": "A03",
  "screeningStatus": "shortlisted",
  "reviewedAt": "…"
}
```

On a fresh seed, after the opening requests of `docs/api/04-scheduling.md` (close applications, shortlist A01, A02 and A03), generating on the campaign's settings places A01 at 09:00 with Gia Huy, A02 at 09:30 (Student A already has 09:00) and A03 at 10:00 (its only slot), with Linh Tran, all in A-201:

```http
POST /api/campaigns/cmp-2026-hk1/schedule/draft/generate HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{"interviewDate": "2026-12-02", "interviewWindow": {"start": "09:00", "end": "12:00"}, "slotMinutes": 30}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{ "rows": [ { "applicationId": "A01", "start": "2026-12-02T09:00:00+07:00", "interviewerId": "iv-giahuy", "roomId": "room-a201", "status": "proposed", … }, … ], "summary": { "total": 3, "proposed": 3, "conflict": 0, "unassigned": 0 }, … }
```

With a window of one start time only (`10:00`-`10:30`), A01 takes 10:00, A03 takes the next room, and A02 is Unassigned with its reason and stays shortlisted:

```http
POST /api/campaigns/cmp-2026-hk1/schedule/draft/generate HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{"interviewDate": "2026-12-02", "interviewWindow": {"start": "10:00", "end": "10:30"}, "slotMinutes": 30}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{ "rows": [ …, { "applicationId": "A02", "start": null, "status": "unassigned", "reasons": ["The applicant, an eligible interviewer and a room are never free at the same time."], … }, … ], … }
```

Giving A02 (Communications) the Content interviewer is refused:

```http
PATCH /api/campaigns/cmp-2026-hk1/schedule/draft/rows/A02 HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "start": "2026-12-02T10:00:00+07:00", "interviewerId": "iv-giahuy", "roomId": "room-a201" }
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{ "error": "Schedule row is invalid.", "code": "VALIDATION_ERROR", "fieldErrors": { "interviewerId": "Choose an interviewer assigned to this position and available then." } }
```

### R6 check

Opening requests on a fresh seed (close applications, shortlist A01–A03, generate the draft, move A02 and A03 to `room-b105`):

```http
POST /api/campaigns/cmp-2026-hk1/close-applications HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "campaign": {
    "id": "cmp-2026-hk1",
    "name": "ClubFlow 2026 Recruitment",
    "status": "published",
    "applicationsClosedAt": "…"
  },
  "phase": "closed",
  "acceptingApplications": false
}
```

```http
POST /api/campaigns/cmp-2026-hk1/applications/A01/screening-decision HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "decision": "shortlisted" }
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "id": "A01",
  "screeningStatus": "shortlisted",
  "reviewedAt": "…"
}
```

```http
POST /api/campaigns/cmp-2026-hk1/applications/A02/screening-decision HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "decision": "shortlisted" }
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "id": "A02",
  "screeningStatus": "shortlisted",
  "reviewedAt": "…"
}
```

```http
POST /api/campaigns/cmp-2026-hk1/applications/A03/screening-decision HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "decision": "shortlisted" }
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "id": "A03",
  "screeningStatus": "shortlisted",
  "reviewedAt": "…"
}
```

```http
POST /api/campaigns/cmp-2026-hk1/schedule/draft/generate HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{"interviewDate": "2026-12-02", "interviewWindow": {"start": "09:00", "end": "12:00"}, "slotMinutes": 30}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "summary": { "total": 3, "proposed": 3, "conflict": 0, "unassigned": 0 },
  "status": "draft",
  "dirty": true,
  …
}
```

```http
PATCH /api/campaigns/cmp-2026-hk1/schedule/draft/rows/A02 HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{
  "start": "2026-12-02T09:30:00+07:00",
  "interviewerId": "iv-comms",
  "roomId": "room-b105"
}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "summary": { "total": 3, "proposed": 3, "conflict": 0, "unassigned": 0 },
  "status": "draft",
  "dirty": true,
  …
}
```

```http
PATCH /api/campaigns/cmp-2026-hk1/schedule/draft/rows/A03 HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{
  "start": "2026-12-02T10:00:00+07:00",
  "interviewerId": "iv-comms",
  "roomId": "room-b105"
}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "summary": { "total": 3, "proposed": 3, "conflict": 0, "unassigned": 0 },
  "status": "draft",
  "dirty": true,
  …
}
```

On the first draft above, moving A02 to 09:00, the time of A01, is kept in the draft and makes both Conflict, each naming the other (the request and answer are in `docs/api/04-scheduling.md`). Giving A01 the room of A03 at 10:00 does the same for the room:

```http
PATCH /api/campaigns/cmp-2026-hk1/schedule/draft/rows/A01 HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "start": "2026-12-02T10:00:00+07:00", "interviewerId": "iv-giahuy", "roomId": "room-a201" }
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{ "rows": [ { "applicationId": "A01", "status": "conflict", "reasons": ["Room A-201 overlaps with application A03."], "conflictWith": ["A03"], … }, …, { "applicationId": "A03", "status": "conflict", "reasons": ["Room A-201 overlaps with application A01."], "conflictWith": ["A01"], … } ], "canConfirm": false, … }
```

### R7 check

Opening requests on a fresh seed (close applications, shortlist A01–A03, generate the draft, move A02 and A03 to `room-b105`, so no conflict remains and the draft is not saved):

```http
POST /api/campaigns/cmp-2026-hk1/close-applications HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "campaign": {
    "id": "cmp-2026-hk1",
    "name": "ClubFlow 2026 Recruitment",
    "status": "published",
    "applicationsClosedAt": "…"
  },
  "phase": "closed",
  "acceptingApplications": false
}
```

```http
POST /api/campaigns/cmp-2026-hk1/applications/A01/screening-decision HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "decision": "shortlisted" }
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "id": "A01",
  "screeningStatus": "shortlisted",
  "reviewedAt": "…"
}
```

```http
POST /api/campaigns/cmp-2026-hk1/applications/A02/screening-decision HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "decision": "shortlisted" }
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "id": "A02",
  "screeningStatus": "shortlisted",
  "reviewedAt": "…"
}
```

```http
POST /api/campaigns/cmp-2026-hk1/applications/A03/screening-decision HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "decision": "shortlisted" }
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "id": "A03",
  "screeningStatus": "shortlisted",
  "reviewedAt": "…"
}
```

```http
POST /api/campaigns/cmp-2026-hk1/schedule/draft/generate HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{"interviewDate": "2026-12-02", "interviewWindow": {"start": "09:00", "end": "12:00"}, "slotMinutes": 30}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "summary": { "total": 3, "proposed": 3, "conflict": 0, "unassigned": 0 },
  "status": "draft",
  "dirty": true,
  …
}
```

```http
PATCH /api/campaigns/cmp-2026-hk1/schedule/draft/rows/A02 HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{
  "start": "2026-12-02T09:30:00+07:00",
  "interviewerId": "iv-comms",
  "roomId": "room-b105"
}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "summary": { "total": 3, "proposed": 3, "conflict": 0, "unassigned": 0 },
  "status": "draft",
  "dirty": true,
  …
}
```

```http
PATCH /api/campaigns/cmp-2026-hk1/schedule/draft/rows/A03 HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{
  "start": "2026-12-02T10:00:00+07:00",
  "interviewerId": "iv-comms",
  "roomId": "room-b105"
}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "summary": { "total": 3, "proposed": 3, "conflict": 0, "unassigned": 0 },
  "status": "draft",
  "dirty": true,
  …
}
```

On the draft of the R6 check, after the conflict is resolved, a confirmation sent before the draft is saved is refused and names the condition (`DRAFT_SAVED`), and nothing changes:

```http
POST /api/campaigns/cmp-2026-hk1/schedule/confirm HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{ "error": "Schedule cannot be confirmed.", "code": "SCHEDULE_NOT_READY", "details": { "conditions": [ …, { "code": "DRAFT_SAVED", "label": "Draft changes are saved", "met": false, "detail": "Unsaved generated draft." }, … ] } }
```

Saving the draft, the same request confirms the schedule (`200`, `status: "confirmed"`, every row `confirmed`):

```http
POST /api/campaigns/cmp-2026-hk1/schedule/draft/save HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "status": "draft",
  "dirty": false,
  "savedAt": "…",
  "canConfirm": true,
  …
}
```

```http
POST /api/campaigns/cmp-2026-hk1/schedule/confirm HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "status": "confirmed",
  "dirty": false,
  "confirmedAt": "…",
  "rows": [
    { "interviewId": "int-A01", "applicationId": "A01", "start": "2026-12-02T09:00:00+07:00", "end": "2026-12-02T09:30:00+07:00", "interviewerId": "iv-giahuy", "roomId": "room-a201", "status": "confirmed", … },
    { "interviewId": "int-A02", "applicationId": "A02", "start": "2026-12-02T09:30:00+07:00", "end": "2026-12-02T10:00:00+07:00", "interviewerId": "iv-comms", "roomId": "room-b105", "status": "confirmed", … },
    { "interviewId": "int-A03", "applicationId": "A03", "start": "2026-12-02T10:00:00+07:00", "end": "2026-12-02T10:30:00+07:00", "interviewerId": "iv-comms", "roomId": "room-b105", "status": "confirmed", … }
  ],
  …
}
```

Then a second confirmation, a generate, a screening decision, a campaign edit and a close are all `409` (`SCHEDULE_ALREADY_CONFIRMED`, `SCHEDULE_CONFIRMED`, `SCHEDULE_CONFIRMED`, `CAMPAIGN_CONFIRMED`, `CAMPAIGN_LOCKED`):

```http
POST /api/campaigns/cmp-2026-hk1/schedule/confirm HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{ "error": "Schedule is already confirmed.", "code": "SCHEDULE_ALREADY_CONFIRMED" }
```

### R8 check

Opening requests on a fresh seed (close applications, shortlist A01–A03, generate, move A02 and A03 to `room-b105`, save and confirm, as in `docs/api/05-interviewer.md`):

```http
POST /api/campaigns/cmp-2026-hk1/close-applications HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "campaign": {
    "id": "cmp-2026-hk1",
    "name": "ClubFlow 2026 Recruitment",
    "status": "published",
    "applicationsClosedAt": "…"
  },
  "phase": "closed",
  "acceptingApplications": false
}
```

```http
POST /api/campaigns/cmp-2026-hk1/applications/A01/screening-decision HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "decision": "shortlisted" }
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "id": "A01",
  "screeningStatus": "shortlisted",
  "reviewedAt": "…"
}
```

```http
POST /api/campaigns/cmp-2026-hk1/applications/A02/screening-decision HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "decision": "shortlisted" }
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "id": "A02",
  "screeningStatus": "shortlisted",
  "reviewedAt": "…"
}
```

```http
POST /api/campaigns/cmp-2026-hk1/applications/A03/screening-decision HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "decision": "shortlisted" }
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "id": "A03",
  "screeningStatus": "shortlisted",
  "reviewedAt": "…"
}
```

```http
POST /api/campaigns/cmp-2026-hk1/schedule/draft/generate HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{"interviewDate": "2026-12-02", "interviewWindow": {"start": "09:00", "end": "12:00"}, "slotMinutes": 30}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "summary": { "total": 3, "proposed": 3, "conflict": 0, "unassigned": 0 },
  "status": "draft",
  "dirty": true,
  …
}
```

```http
PATCH /api/campaigns/cmp-2026-hk1/schedule/draft/rows/A02 HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{
  "start": "2026-12-02T09:30:00+07:00",
  "interviewerId": "iv-comms",
  "roomId": "room-b105"
}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "summary": { "total": 3, "proposed": 3, "conflict": 0, "unassigned": 0 },
  "status": "draft",
  "dirty": true,
  …
}
```

```http
PATCH /api/campaigns/cmp-2026-hk1/schedule/draft/rows/A03 HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{
  "start": "2026-12-02T10:00:00+07:00",
  "interviewerId": "iv-comms",
  "roomId": "room-b105"
}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "summary": { "total": 3, "proposed": 3, "conflict": 0, "unassigned": 0 },
  "status": "draft",
  "dirty": true,
  …
}
```

```http
POST /api/campaigns/cmp-2026-hk1/schedule/draft/save HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "status": "draft",
  "dirty": false,
  "savedAt": "…",
  "canConfirm": true,
  …
}
```

```http
POST /api/campaigns/cmp-2026-hk1/schedule/confirm HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "status": "confirmed",
  "dirty": false,
  "confirmedAt": "…",
  "rows": [
    { "interviewId": "int-A01", "applicationId": "A01", "start": "2026-12-02T09:00:00+07:00", "end": "2026-12-02T09:30:00+07:00", "interviewerId": "iv-giahuy", "roomId": "room-a201", "status": "confirmed", … },
    { "interviewId": "int-A02", "applicationId": "A02", "start": "2026-12-02T09:30:00+07:00", "end": "2026-12-02T10:00:00+07:00", "interviewerId": "iv-comms", "roomId": "room-b105", "status": "confirmed", … },
    { "interviewId": "int-A03", "applicationId": "A03", "start": "2026-12-02T10:00:00+07:00", "end": "2026-12-02T10:30:00+07:00", "interviewerId": "iv-comms", "roomId": "room-b105", "status": "confirmed", … }
  ],
  …
}
```

On a fresh seed, the opening requests of `docs/api/05-interviewer.md` close applications, shortlist A01-A03, generate, save and confirm the schedule. `int-content` then submits A01's assessment (`201`); the same request again is refused, and before the confirmation the same request is refused with `SCHEDULE_NOT_CONFIRMED`. The interview date is never compared with `APP_TODAY` (FR-13):

```http
POST /api/interviews/int-A01/assessment HTTP/1.1
Authorization: Bearer {{token:int-content}}
Content-Type: application/json
Accept: application/json

{ "notes": "Clear examples and good collaboration across teams.", "recommendation": "pass" }
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{ "id": "as-A01", "interviewId": "int-A01", "interviewerId": "iv-giahuy", "notes": "Clear examples and good collaboration across teams.", "recommendation": "pass", "submittedAt": "…" }
```

```http
POST /api/interviews/int-A01/assessment HTTP/1.1
Authorization: Bearer {{token:int-content}}
Content-Type: application/json
Accept: application/json

{ "notes": "A second assessment.", "recommendation": "fail" }
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{ "error": "An assessment was already submitted.", "code": "ASSESSMENT_ALREADY_SUBMITTED" }
```

`int-comms` asking for `int-A01` gets `404 INTERVIEW_NOT_FOUND`; `int-content` asking for `int-A03` gets the same. Before `POST …/schedule/confirm`, the assigned interviewer gets `409 SCHEDULE_NOT_CONFIRMED`.

### C10 check (Interviewer workspace)

Opening requests on a fresh seed (the confirmed schedule of the R8 check):

```http
POST /api/campaigns/cmp-2026-hk1/close-applications HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "campaign": {
    "id": "cmp-2026-hk1",
    "name": "ClubFlow 2026 Recruitment",
    "status": "published",
    "applicationsClosedAt": "…"
  },
  "phase": "closed",
  "acceptingApplications": false
}
```

```http
POST /api/campaigns/cmp-2026-hk1/applications/A01/screening-decision HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "decision": "shortlisted" }
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "id": "A01",
  "screeningStatus": "shortlisted",
  "reviewedAt": "…"
}
```

```http
POST /api/campaigns/cmp-2026-hk1/applications/A02/screening-decision HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "decision": "shortlisted" }
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "id": "A02",
  "screeningStatus": "shortlisted",
  "reviewedAt": "…"
}
```

```http
POST /api/campaigns/cmp-2026-hk1/applications/A03/screening-decision HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "decision": "shortlisted" }
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "id": "A03",
  "screeningStatus": "shortlisted",
  "reviewedAt": "…"
}
```

```http
POST /api/campaigns/cmp-2026-hk1/schedule/draft/generate HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{"interviewDate": "2026-12-02", "interviewWindow": {"start": "09:00", "end": "12:00"}, "slotMinutes": 30}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "summary": { "total": 3, "proposed": 3, "conflict": 0, "unassigned": 0 },
  "status": "draft",
  "dirty": true,
  …
}
```

```http
PATCH /api/campaigns/cmp-2026-hk1/schedule/draft/rows/A02 HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{
  "start": "2026-12-02T09:30:00+07:00",
  "interviewerId": "iv-comms",
  "roomId": "room-b105"
}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "summary": { "total": 3, "proposed": 3, "conflict": 0, "unassigned": 0 },
  "status": "draft",
  "dirty": true,
  …
}
```

```http
PATCH /api/campaigns/cmp-2026-hk1/schedule/draft/rows/A03 HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{
  "start": "2026-12-02T10:00:00+07:00",
  "interviewerId": "iv-comms",
  "roomId": "room-b105"
}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "summary": { "total": 3, "proposed": 3, "conflict": 0, "unassigned": 0 },
  "status": "draft",
  "dirty": true,
  …
}
```

```http
POST /api/campaigns/cmp-2026-hk1/schedule/draft/save HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "status": "draft",
  "dirty": false,
  "savedAt": "…",
  "canConfirm": true,
  …
}
```

```http
POST /api/campaigns/cmp-2026-hk1/schedule/confirm HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "status": "confirmed",
  "dirty": false,
  "confirmedAt": "…",
  "rows": [
    { "interviewId": "int-A01", "applicationId": "A01", "start": "2026-12-02T09:00:00+07:00", "end": "2026-12-02T09:30:00+07:00", "interviewerId": "iv-giahuy", "roomId": "room-a201", "status": "confirmed", … },
    { "interviewId": "int-A02", "applicationId": "A02", "start": "2026-12-02T09:30:00+07:00", "end": "2026-12-02T10:00:00+07:00", "interviewerId": "iv-comms", "roomId": "room-b105", "status": "confirmed", … },
    { "interviewId": "int-A03", "applicationId": "A03", "start": "2026-12-02T10:00:00+07:00", "end": "2026-12-02T10:30:00+07:00", "interviewerId": "iv-comms", "roomId": "room-b105", "status": "confirmed", … }
  ],
  …
}
```

On the same confirmed schedule as R8, `int-content` lists and opens only the interview assigned to them; `int-comms` lists A02 and A03 and never A01. `completed` is `true` for every returned interview: R8 allows an assessment as soon as the schedule is confirmed, so the field is the client's assessable gate and is never compared with `APP_TODAY`. The optional `campaignId` defaults to the current published campaign; an unknown id is `400 INVALID_QUERY`. Before confirmation the list answers `interviews: []` with `scheduleConfirmed: false`, and the detail answers `404 INTERVIEW_NOT_FOUND`.

```http
GET /api/me/interviews?campaignId=cmp-2026-hk1 HTTP/1.1
Authorization: Bearer {{token:int-content}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "scheduleConfirmed": true,
  "campaignId": "cmp-2026-hk1",
  "campaignName": "ClubFlow 2026 Recruitment",
  "interviewDate": "2026-12-02",
  "interviews": [
    {
      "interviewId": "int-A01",
      "applicationId": "A01",
      "applicantName": "Nguyen Minh Anh",
      "positionId": "pos-content",
      "positionName": "Content",
      "start": "2026-12-02T09:00:00+07:00",
      "end": "2026-12-02T09:30:00+07:00",
      "roomId": "room-a201",
      "roomName": "A-201",
      "completed": true,
      "assessmentSubmitted": false
    }
  ]
}
```

```http
GET /api/interviews/int-A01 HTTP/1.1
Authorization: Bearer {{token:int-content}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "interviewId": "int-A01",
  "applicationId": "A01",
  "applicantName": "Nguyen Minh Anh",
  "positionId": "pos-content",
  "positionName": "Content",
  "start": "2026-12-02T09:00:00+07:00",
  "end": "2026-12-02T09:30:00+07:00",
  "roomId": "room-a201",
  "roomName": "A-201",
  "completed": true,
  "student": {
    "name": "Nguyen Minh Anh",
    "studentId": "26DEMO0142",
    "email": "minh.anh@demo.example",
    "faculty": "Information Technology",
    "year": "Year 2"
  },
  "availabilityText": "09:00-10:00, 10:00-11:00",
  "sop": "I want to create clear and useful content for new club members.",
  "cv": { "fileName": "cv.pdf", "sizeBytes": 84, "downloadPath": "/api/applications/A01/cv" },
  "assessment": null
}
```

`int-comms` asking for `int-A01`, and `int-content` asking for `int-A02`, both get `404 INTERVIEW_NOT_FOUND`, as does an unknown id. The detail never contains the seed's Executive private note.

### S1 check (Executive review)

An unknown sort field is refused; an injection string in the search matches nothing:

```http
GET /api/campaigns/cmp-2026-hk1/applications?sort=student_name HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{ "error": "Some fields are invalid.", "code": "INVALID_QUERY", "fieldErrors": { "sort": "…" } }
```

```http
GET /api/campaigns/cmp-2026-hk1/applications?search=%27%20OR%20%271%27%3D%271 HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{ "items": [], "total": 0, "pageCount": 0, … }
```

### T049 check (Applicant notifications)

Opening requests on a fresh seed (confirmed schedule, assessments, results recorded and published):

```http
POST /api/campaigns/cmp-2026-hk1/close-applications HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "campaign": {
    "id": "cmp-2026-hk1",
    "name": "ClubFlow 2026 Recruitment",
    "status": "published",
    "applicationsClosedAt": "…"
  },
  "phase": "closed",
  "acceptingApplications": false
}
```

```http
POST /api/campaigns/cmp-2026-hk1/applications/A01/screening-decision HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "decision": "shortlisted" }
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "id": "A01",
  "screeningStatus": "shortlisted",
  "reviewedAt": "…"
}
```

```http
POST /api/campaigns/cmp-2026-hk1/applications/A02/screening-decision HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "decision": "shortlisted" }
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "id": "A02",
  "screeningStatus": "shortlisted",
  "reviewedAt": "…"
}
```

```http
POST /api/campaigns/cmp-2026-hk1/applications/A03/screening-decision HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "decision": "shortlisted" }
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "id": "A03",
  "screeningStatus": "shortlisted",
  "reviewedAt": "…"
}
```

```http
POST /api/campaigns/cmp-2026-hk1/schedule/draft/generate HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{"interviewDate": "2026-12-02", "interviewWindow": {"start": "09:00", "end": "12:00"}, "slotMinutes": 30}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "summary": { "total": 3, "proposed": 3, "conflict": 0, "unassigned": 0 },
  "status": "draft",
  "dirty": true,
  …
}
```

```http
PATCH /api/campaigns/cmp-2026-hk1/schedule/draft/rows/A02 HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{
  "start": "2026-12-02T09:30:00+07:00",
  "interviewerId": "iv-comms",
  "roomId": "room-b105"
}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "summary": { "total": 3, "proposed": 3, "conflict": 0, "unassigned": 0 },
  "status": "draft",
  "dirty": true,
  …
}
```

```http
PATCH /api/campaigns/cmp-2026-hk1/schedule/draft/rows/A03 HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{
  "start": "2026-12-02T10:00:00+07:00",
  "interviewerId": "iv-comms",
  "roomId": "room-b105"
}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "summary": { "total": 3, "proposed": 3, "conflict": 0, "unassigned": 0 },
  "status": "draft",
  "dirty": true,
  …
}
```

```http
POST /api/campaigns/cmp-2026-hk1/schedule/draft/save HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "status": "draft",
  "dirty": false,
  "savedAt": "…",
  "canConfirm": true,
  …
}
```

```http
POST /api/campaigns/cmp-2026-hk1/schedule/confirm HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "status": "confirmed",
  "dirty": false,
  "confirmedAt": "…",
  "rows": [
    { "interviewId": "int-A01", "applicationId": "A01", "start": "2026-12-02T09:00:00+07:00", "end": "2026-12-02T09:30:00+07:00", "interviewerId": "iv-giahuy", "roomId": "room-a201", "status": "confirmed", … },
    { "interviewId": "int-A02", "applicationId": "A02", "start": "2026-12-02T09:30:00+07:00", "end": "2026-12-02T10:00:00+07:00", "interviewerId": "iv-comms", "roomId": "room-b105", "status": "confirmed", … },
    { "interviewId": "int-A03", "applicationId": "A03", "start": "2026-12-02T10:00:00+07:00", "end": "2026-12-02T10:30:00+07:00", "interviewerId": "iv-comms", "roomId": "room-b105", "status": "confirmed", … }
  ],
  …
}
```

```http
POST /api/interviews/int-A01/assessment HTTP/1.1
Authorization: Bearer {{token:int-content}}
Content-Type: application/json
Accept: application/json

{
  "notes": "Clear examples and good collaboration across teams.",
  "recommendation": "pass"
}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{
  "id": "as-A01",
  "interviewId": "int-A01",
  "interviewerId": "iv-giahuy",
  "notes": "Clear examples and good collaboration across teams.",
  "recommendation": "pass",
  "submittedAt": "…"
}
```

```http
POST /api/interviews/int-A02/assessment HTTP/1.1
Authorization: Bearer {{token:int-comms}}
Content-Type: application/json
Accept: application/json

{
  "notes": "Strong coordination examples; final decision remains with the Executive.",
  "recommendation": "fail"
}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{
  "id": "as-A02",
  "interviewId": "int-A02",
  "interviewerId": "iv-comms",
  "notes": "Strong coordination examples; final decision remains with the Executive.",
  "recommendation": "fail",
  "submittedAt": "…"
}
```

```http
PUT /api/campaigns/cmp-2026-hk1/applications/A01/final-result HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "decision": "pass" }
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "applicationId": "A01",
  "decision": "pass",
  "recordedAt": "…",
  "publishedAt": null
}
```

```http
PUT /api/campaigns/cmp-2026-hk1/applications/A02/final-result HTTP/1.1
Authorization: Bearer {{token:exec}}
Content-Type: application/json
Accept: application/json

{ "decision": "fail" }
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "applicationId": "A02",
  "decision": "fail",
  "recordedAt": "…",
  "publishedAt": null
}
```

```http
POST /api/campaigns/cmp-2026-hk1/results/publish HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "publishedIds": ["A01", "A02"]
}
```

Publication (T056) is the only way a notification is created, so the opening requests confirm the schedule, submit the assessments of A01 and A02, record Pass for A01 and Fail for A02 and publish, as in `docs/api/06-results-notifications.md`. `studentA` sees only their own two, newest first (`nt-A02` then `nt-A01` because they share a `createdAt`); `unreadOnly=true` filters the list but `unreadCount` still counts every unread own row. A wrong role gets `403 ROLE_FORBIDDEN`, no token `401 INVALID_TOKEN`, and an invalid `unreadOnly` `400 INVALID_QUERY`. `PATCH` marks only the caller's unread rows, answers `204` even when none are unread, and never overwrites an existing `read_at`.

```http
GET /api/me/notifications?unreadOnly=true HTTP/1.1
Authorization: Bearer {{token:studentA}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "items": [
    {
      "id": "nt-A02",
      "accountId": "ap-minhanh",
      "applicationId": "A02",
      "message": "The result for application A02 has been published: Fail.",
      "createdAt": "2026-12-02T13:20:00+07:00",
      "readAt": null
    }
  ],
  "unreadCount": 1
}
```

```http
PATCH /api/me/notifications HTTP/1.1
Authorization: Bearer {{token:studentA}}
Accept: application/json
```

```http
HTTP/1.1 204 No Content
```

### T056 check (final results and publication)

After the opening requests of `docs/api/06-results-notifications.md` (confirmed schedule, assessments of A01 and A02), `GET …/results` lists A01, A02 and A03 with `assessmentSubmitted` true, true, false. `PUT …/applications/A01/final-result` with `{"decision":"pass"}` and `PUT …/A02/…` with `{"decision":"fail"}` answer `200`; the same call for A03 answers `409 ASSESSMENT_REQUIRED`. `POST …/results/publish` answers `{"publishedIds":["A01","A02"]}`, creates `nt-A01` and `nt-A02` for `ap-minhanh` in the same transaction, and a second call answers `{"publishedIds":[]}` with no new notification. After publication `GET /api/me/applications` shows `result` (and the confirmed `confirmedInterview`) for `studentA`; before it, `result` is `null`. Before the schedule is confirmed the workspace answers `scheduleConfirmed: false` and `rows: []`.

## 6. Uploads

`POST /api/applications` accepts one `cv` part. Multer enforces a 5 MiB limit, then the request validator checks the actual first five bytes are `%PDF-` (the browser MIME type is not trusted). The server writes the bytes under a UUID-generated `.pdf` name in `UPLOAD_DIR`; the original display filename is kept separately in the application record. The applicant response contains only the display filename and byte count, not the storage path.

`GET /api/applications/{applicationId}/cv` answers only the owning Applicant, an Executive, or the Interviewer assigned to the application once its campaign's schedule is confirmed. Every other caller gets `404 APPLICATION_NOT_FOUND`, so the answer does not reveal that the application exists; no token gets `401 INVALID_TOKEN`. The stored name is resolved inside `UPLOAD_DIR`: a name that escapes it, or a missing or unreadable file, is the same `404`, never a `500`. The response sets `application/pdf`, `X-Content-Type-Options: nosniff` and `Cache-Control: private, no-store` explicitly and sends `Content-Disposition: inline` with a sanitized ASCII filename fallback (plus the RFC 5987 form for a non-ASCII name), so CR/LF cannot inject a header.

## 7. Sign-in

`POST /api/auth/login` answers a JWT signed with `JWT_SECRET` (`exp` from `JWT_EXPIRES_IN`, at most 24 h). The role is read from the verified token, never from a request body. A wrong password and an unknown user name get the same `401 INVALID_CREDENTIALS`.

The front end keeps the token and the signed-in user in `sessionStorage` (`client/src/contexts/DemoSessionContext.jsx`) and sends it as `Authorization: Bearer …` from `client/src/services/apiClient.js`. Why: the session survives a reload of the tab, so direct routes keep working, but it ends when the tab closes and is not shared with other tabs, which suits shared lab computers. A bearer header instead of a cookie means no CSRF exposure and no CORS. The trade-off is that a script injected into the page could read it, so the app never renders HTML from data. Sign-out (`POST /api/auth/logout`) removes it, and any `401` (an expired token, or a server restarted with another `JWT_SECRET`) clears it and opens sign-in with a message.

## 8. Product owner decisions

Our questions Q-01–Q-07 were answered under "ClubFlow — questions for the product owners" in the course Facebook group: [PA#4 answers](https://www.facebook.com/share/p/1DHPpDkB2n/), recorded on 2026-11-21 in `docs/requirements/DECISIONS_AND_OPEN_QUESTIONS.md` (the earlier [PA#3 reply](https://www.facebook.com/share/p/1CVJXYupXP/)).

| Question | What it decided | Where the server follows it |
| --- | --- | --- |
| Q-01 Scheduling | Only Shortlisted applications; by submission time, then application ID; earliest slot first, then interviewers and rooms in a fixed order; if nothing fits, Unassigned with its reason; no global optimisation. | `schedule.service.js` (`firstFit`), R5 |
| Q-02 Time | Vietnam time (UTC+7); a closing date is accepted for the whole day and closed from 00:00 the next day. | A campaign is open when `opensOn <= APP_TODAY <= closesOn` |
| Q-03 Editing after publish | A published campaign may still be edited while applications are open; the interview date and slots lock at the first application; everything is read-only after confirmation. | `campaign.service.js` (`editableCampaign`), R7 |
| Q-04 Assessment | One assessment per interview; a comment is enough, a recommendation is optional; the Executive decides the result. | `assessment.service.js`, R8 |
| Q-05 Notifications | An in-app notification on publication; e-mail is out of scope. | `notification.service.js` |
| Q-06 Edits and overrides | Withdrawing or editing an application is optional (not built); a confirmed schedule is read-only. | R7 lock |
| Q-07 CV storage | A PDF of at most 5 MB; each role opens only the CVs it may see, also by direct URL; the storage is ours to choose. | `UPLOAD_DIR`, `GET /api/applications/{id}/cv`, S4, S5 |

## 9. Not done

| What | Why | Done by |
| --- | --- | --- |
| The CV endpoint behind `cv.downloadPath` (`GET /api/applications/{id}/cv`) was not in `feature/pa4` when T047 was written. | T046 has since been merged into `feature/pa4` (PR #36), so the endpoint is now available; the T047 detail still returns only the contract's `downloadPath` string, and the PDF bytes come from that endpoint. | T046 (merged) |
| `docs/api/05-interviewer.md` lacked the opening requests its starting state names. | Added on 2026-12-05 (the same requests that open `06-results-notifications.md`). | Done |
| Tests written first for R2, R3 and S5 (and part of S4 and R8). | Their tests arrived in the same commit as the code (`43fd65e`, `b8de116`, `b4be0aa`, `6159ec1`, `616b861`); the commit history cannot be changed afterwards. The rules hold and the tests pass. | Recorded in `SELF_ASSESSMENT_REPORT.md` |
| `npm test` time on one CPU. | Measured on 2026-12-05 in `node:22-slim` with `--cpus=1 --memory=1g` next to `postgres:17`, after `npm ci --ignore-scripts` and `cp .env.example .env`: 242 of 242 passed in 73 s (4.5 minutes on Windows is file-system overhead). | Done |
