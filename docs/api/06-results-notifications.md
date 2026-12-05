# Final Results and Applicant Notifications

These endpoints cover C11. Interviewer recommendations are advisory; only the Executive records a Pass/Fail Final Result. Applicants see only published own results.

**Starting state (PA#4).** Runs alone on a fresh seed. Results need a confirmed schedule and submitted assessments, so the file must start with requests that, through the API, close applications, shortlist A01–A03, generate, resolve, save and confirm the schedule, and submit the assessments of A01 and A02. Those opening requests are written by the owners of this file before the server code (tasks.md T013, T049, T056).

**Opening requests.** Run from top to bottom on the fresh seed, the requests under **Opening Requests** close applications, shortlist A01, A02 and A03, generate the draft (A01 09:00, A02 09:30 and A03 10:00, all in A-201), move A02 and A03 to `room-b105`, save and confirm, which gives the confirmed timetable of [04-scheduling.md](04-scheduling.md) (A01 09:00 in A-201, A02 09:30 and A03 10:00 in B-105); then `int-content` submits the assessment of A01 and `int-comms` that of A02, as in [05-interviewer.md](05-interviewer.md). A03 keeps no assessment. The results examples follow: the workspace, A01's assessment, the Pass for A01 and the Fail for A02, and their publication.

## Opening Requests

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

## GET /api/campaigns/{campaignId}/results

**Purpose**: Return the Executive result workspace for reviewed Applications after Schedule confirmation.

**Allowed roles**: Executive.

**Success**: `200` with schedule context, rejected Application IDs, and result rows. Empty mode returns `rejectedIds: []` and `rows: []`.

**Errors**: `401 INVALID_TOKEN`; `403 ROLE_FORBIDDEN`; `404 CAMPAIGN_NOT_FOUND`.

```http
GET /api/campaigns/cmp-2026-hk1/results HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "scheduleConfirmed": true,
  "interviewDate": "2026-12-02",
  "rejectedIds": [],
  "rows": [
    {
      "applicationId": "A01",
      "applicantName": "Nguyen Minh Anh",
      "positionId": "pos-content",
      "positionName": "Content",
      "interviewId": "int-A01",
      "assessmentSubmitted": true,
      "decision": null,
      "recordedAt": null,
      "publishedAt": null
    },
    {
      "applicationId": "A02",
      "applicantName": "Nguyen Minh Anh",
      "positionId": "pos-comms",
      "positionName": "Communications",
      "interviewId": "int-A02",
      "assessmentSubmitted": true,
      "decision": null,
      "recordedAt": null,
      "publishedAt": null
    },
    {
      "applicationId": "A03",
      "applicantName": "Pham Quoc Bao",
      "positionId": "pos-comms",
      "positionName": "Communications",
      "interviewId": "int-A03",
      "assessmentSubmitted": false,
      "decision": null,
      "recordedAt": null,
      "publishedAt": null
    }
  ]
}
```

## GET /api/campaigns/{campaignId}/applications/{applicationId}/assessment

**Purpose**: Return the submitted Assessment used by the Executive when considering a Final Result.

**Allowed roles**: Executive.

**Success**: `200` Assessment or `200` with `null` when the assigned Interview has no Assessment yet.

**Errors**: `401`; `403`; `404 APPLICATION_NOT_FOUND`.

```http
GET /api/campaigns/cmp-2026-hk1/applications/A01/assessment HTTP/1.1
Authorization: Bearer {{token:exec}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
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

## PUT /api/campaigns/{campaignId}/applications/{applicationId}/final-result

**Purpose**: Create or replace the unpublished Executive Pass/Fail decision for one assessed Application. Published decisions are immutable.

**Allowed roles**: Executive.

| Request field | Type | Rules |
| --- | --- | --- |
| `decision` | string | Required `pass` or `fail`. |

**Success**: `200` Final Result. Errors: `400 VALIDATION_ERROR`; `401`; `403`; `404 APPLICATION_NOT_FOUND`; `409 SCHEDULE_NOT_CONFIRMED`; `409 ASSESSMENT_REQUIRED`; `409 RESULT_ALREADY_PUBLISHED`.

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

## POST /api/campaigns/{campaignId}/results/publish

**Purpose**: Publish every recorded, unpublished Final Result for the Campaign and atomically create one in-app Notification per published Application.

**Allowed roles**: Executive.

**Request body**: None.

**Idempotency**: Repeating the call does not duplicate Notifications. If no unpublished recorded result remains, `publishedIds` is `[]`.

**Success**: `200` with `publishedIds`. Errors: `401`; `403`; `404 CAMPAIGN_NOT_FOUND`; `409 NO_RECORDED_RESULTS` only when the Campaign has never had a recorded result.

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

## GET /api/me/notifications

**Purpose**: List only the authenticated Applicant's in-app Notifications, newest first.

**Allowed roles**: Applicant.

**Query fields**: Optional `unreadOnly=true|false` (default `false`).

**Success**: `200` with `items` and `unreadCount`; empty returns `items: []`, `unreadCount: 0`. Errors: `400 INVALID_QUERY`; `401`; `403 ROLE_FORBIDDEN`.

```http
GET /api/me/notifications HTTP/1.1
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
      "createdAt": "…",
      "readAt": null
    },
    {
      "id": "nt-A01",
      "accountId": "ap-minhanh",
      "applicationId": "A01",
      "message": "The result for application A01 has been published: Pass.",
      "createdAt": "…",
      "readAt": null
    }
  ],
  "unreadCount": 2
}
```

Applicant Application visibility after publication:

```http
GET /api/me/applications?campaignId=cmp-2026-hk1 HTTP/1.1
Authorization: Bearer {{token:studentA}}
Accept: application/json
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "items": [
    {
      "id": "A01",
      "positionId": "pos-content",
      "positionName": "Content",
      "screeningStatus": "shortlisted",
      "confirmedInterview": { "interviewId": "int-A01", "start": "2026-12-02T09:00:00+07:00", "end": "2026-12-02T09:30:00+07:00", "roomName": "A-201" },
      "result": { "decision": "pass", "publishedAt": "…" },
      …
    },
    {
      "id": "A02",
      "positionId": "pos-comms",
      "positionName": "Communications",
      "screeningStatus": "shortlisted",
      "confirmedInterview": { "interviewId": "int-A02", "start": "2026-12-02T09:30:00+07:00", "end": "2026-12-02T10:00:00+07:00", "roomName": "B-105" },
      "result": { "decision": "fail", "publishedAt": "…" },
      …
    }
  ]
}
```

## PATCH /api/me/notifications

**Purpose**: Mark every unread Notification owned by the authenticated Applicant as read.

**Allowed roles**: Applicant.

**Request body**: None.

**Success**: `204 No Content`, including when none are unread. Errors: `401`; `403 ROLE_FORBIDDEN`.

```http
PATCH /api/me/notifications HTTP/1.1
Authorization: Bearer {{token:studentA}}
Accept: application/json
```

```http
HTTP/1.1 204 No Content
```

## Changes

- 2026-12-04 (PA#4): Results part, made precise for the server (T056). Before the schedule is confirmed `GET …/results` answers `scheduleConfirmed: false`, the `interviewDate` of the schedule (of the campaign when no schedule exists), the rejected IDs and `rows: []`; result rows exist only after confirmation. `PUT …/final-result` checks in this order: the body (`400`), the application of that campaign (`404`), the confirmed schedule (`409 SCHEDULE_NOT_CONFIRMED`), the assessment (`409 ASSESSMENT_REQUIRED`), then publication (`409 RESULT_ALREADY_PUBLISHED`). Publishing creates the notification `nt-{applicationId}` with `createdAt` equal to the result's `publishedAt`; both are server times, so the notification and Applicant examples show `"…"` instead of the fixed 13:20 (a fresh-seed run cannot reproduce a fixed time). No endpoint, field, status or error code changed. Why: PA#4 runs each contract file alone on a fresh seed (tasks.md T013, T056).
- 2026-11-30 (PA#4): Results part: added the opening requests. Through the API they close applications, shortlist A01–A03, generate the draft, move A02 and A03 to `room-b105`, save and confirm (the confirmed timetable of `04-scheduling.md`, which `05-interviewer.md` and the notifications examples here show), then submit the assessments of A01 as `int-content` and of A02 as `int-comms` (as in `05-interviewer.md`). The assessment's `submittedAt` and the final results' `recordedAt` are server times, shown as `"…"` (were fixed times of 2026-12-02). The notifications part (`GET`/`PATCH /api/me/notifications` and the Applicant view after publication) is unchanged. No endpoint, field, status or error code changed. Why: PA#4 runs each contract file alone on a fresh seed (tasks.md T013, T056).
- 2026-11-21 (PA#4): Added the PA#4 starting state (confirmed schedule and assessments of A01 and A02 created through the API first; opening requests still to be written by the file's owners, tasks.md T013). Notifications are in-app only (product-owner answer Q-05). Why: PA#4 runs each contract file on a fresh seed.
- 2026-11-19: The `GET /api/me/applications` example now ends each item with `…`; the mock also returns `campaignId`, `campaignName` and `submittedAt`, which the example did not show.
- 2026-11-18: Defined Executive result workspace, nullable assessment read, assessed-only decisions, idempotent atomic publication, published-only Applicant visibility, notification ownership, and mark-all-read semantics.
