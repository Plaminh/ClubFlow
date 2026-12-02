import { HTTP_STATUS } from '../constants/httpStatus.js';
import { withTransaction } from '../db/transaction.js';
import AppError from '../errors/AppError.js';
import * as campaigns from '../repositories/campaign.repository.js';
import * as reviews from '../repositories/review.repository.js';
import * as schedules from '../repositories/schedule.repository.js';
import { generateSettings } from '../validators/schedule.validators.js';
import { phaseOf, setupOf, slotsOf } from './campaign.service.js';
import { csvField } from './review.service.js';

// docs/api/04-scheduling.md (C8). Row status, reasons and conflicts are computed on every read
// from the stored interviews, so an edit is always checked again against every other row (R6).

const MINUTE = 60 * 1000;
const CSV_HEADER = 'Application ID,Applicant,Position,Start,End,Interviewer,Room,Status';

const conflict = (code, message) => new AppError(HTTP_STATUS.CONFLICT, code, message);
const campaignNotFound = () =>
  new AppError(HTTP_STATUS.NOT_FOUND, 'CAMPAIGN_NOT_FOUND', 'Campaign not found.');

function refuseFields(fieldErrors, message) {
  if (Object.keys(fieldErrors).length > 0) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, 'VALIDATION_ERROR', message, { fieldErrors });
  }
}

// An instant in UTC+7, written as the contract writes it.
const localInstant = (ms) => `${new Date(ms + 7 * 60 * MINUTE).toISOString().slice(0, 19)}+07:00`;
const onDate = (date, time) => Date.parse(`${date}T${time}:00+07:00`);
const toInterval = ({ start, end }) => ({ start: Date.parse(start), end: Date.parse(end) });
const overlaps = (a, b) => a.start < b.end && b.start < a.end;

// The interview [start, end) lies inside the availability; touching intervals join up.
function covers(intervals, start, end) {
  let reach = start;
  for (const interval of [...intervals].sort((a, b) => a.start - b.start)) {
    if (interval.start <= reach && interval.end > reach) reach = interval.end;
  }
  return reach >= end;
}

// The applicant's chosen slots of the campaign, in slot order.
const applicantSlots = (campaign, slotIds) =>
  slotsOf(campaign).filter((slot) => slotIds.includes(slot.id));

async function lockedCampaign(id, db) {
  if (!(await campaigns.lockCampaign(id, db))) throw campaignNotFound();
  return campaigns.findCampaign(id, db);
}

function refuseConfirmed(schedule) {
  if (schedule?.status === 'confirmed') {
    throw conflict('SCHEDULE_CONFIRMED', 'Schedule is already confirmed.');
  }
}

// R5: first-fit in the product owners' order (Q-01). Applications come in submittedAt, then ID
// order; for each, the earliest start in the window, then interviewers assigned to the position,
// then rooms, each by ID; the first combination where all three are free is taken. No
// backtracking: a placed interview never moves. One that fits nowhere keeps its reason.
function firstFit(applications, { campaign, settings, assignments, roomIds }) {
  const length = settings.slotMinutes * MINUTE;
  const windowEnd = onDate(settings.interviewDate, settings.interviewWindow.end);
  const starts = [];
  for (
    let start = onDate(settings.interviewDate, settings.interviewWindow.start);
    start + length <= windowEnd;
    start += length
  ) {
    starts.push(start);
  }
  const rooms = [...roomIds].sort();
  const placed = [];
  const free = (key, value, interval) =>
    !placed.some((other) => other[key] === value && overlaps(other, interval));

  return applications.map((application) => {
    const availability = applicantSlots(campaign, application.slotIds).map(toInterval);
    const interviewers = assignments
      .filter((assignment) => assignment.positionIds.includes(application.positionId))
      .map((assignment) => ({
        ...assignment,
        availability: assignment.availability.map(toInterval),
      }))
      .sort((a, b) => (a.interviewerId < b.interviewerId ? -1 : 1));
    const applicantStarts = starts.filter((start) => covers(availability, start, start + length));

    for (const start of applicantStarts) {
      const interval = { start, end: start + length };
      if (!free('applicantId', application.applicantId, interval)) continue;
      for (const { interviewerId, availability: open } of interviewers) {
        if (!covers(open, interval.start, interval.end)) continue;
        if (!free('interviewerId', interviewerId, interval)) continue;
        const roomId = rooms.find((room) => free('roomId', room, interval));
        if (!roomId) continue;
        placed.push({ ...interval, applicantId: application.applicantId, interviewerId, roomId });
        return {
          applicationId: application.id,
          start: localInstant(interval.start),
          end: localInstant(interval.end),
          interviewerId,
          roomId,
          unassignedReason: null,
        };
      }
    }

    let unassignedReason;
    if (applicantStarts.length === 0) {
      unassignedReason = 'The applicant is not available in the chosen window.';
    } else if (interviewers.length === 0) {
      unassignedReason = `No interviewer is assigned to ${application.positionName}.`;
    } else if (
      !applicantStarts.some((start) =>
        interviewers.some(({ availability: open }) => covers(open, start, start + length)),
      )
    ) {
      unassignedReason = 'No interviewer for this position is available when the applicant is.';
    } else {
      unassignedReason =
        'The applicant, an eligible interviewer and a room are never free at the same time.';
    }
    const empty = { start: null, end: null, interviewerId: null, roomId: null };
    return { applicationId: application.id, ...empty, unassignedReason };
  });
}

// The contract's rows: placed rows are proposed, or conflict when an applicant, interviewer or
// room has two overlapping interviews (adjacent ones do not overlap).
function rowsOf(campaign, interviews, confirmed) {
  const rows = interviews.map((interview) => ({
    interviewId: interview.interviewId,
    applicationId: interview.applicationId,
    applicantId: interview.applicantId,
    applicantName: interview.applicantName,
    positionId: interview.positionId,
    positionName: interview.positionName,
    availabilityText: applicantSlots(campaign, interview.slotIds)
      .map(({ start, end }) => `${start.slice(11, 16)}-${end.slice(11, 16)}`)
      .join(', '),
    start: interview.start,
    end: interview.end,
    interviewerId: interview.interviewerId,
    interviewerName: interview.interviewerName,
    roomId: interview.roomId,
    roomName: interview.roomName,
    status: interview.start ? 'proposed' : 'unassigned',
    reasons: interview.unassignedReason ? [interview.unassignedReason] : [],
    conflictWith: [],
  }));
  if (confirmed) return rows.map((row) => ({ ...row, status: 'confirmed' }));

  const placed = rows.filter((row) => row.start);
  placed.forEach((left, index) => {
    for (const right of placed.slice(index + 1)) {
      if (!overlaps(toInterval(left), toInterval(right))) continue;
      const clashes = [];
      if (left.applicantId === right.applicantId) clashes.push(`Applicant ${left.applicantName}`);
      if (left.interviewerId === right.interviewerId) {
        clashes.push(`Interviewer ${left.interviewerName}`);
      }
      if (left.roomId === right.roomId) clashes.push(`Room ${left.roomName}`);
      if (clashes.length === 0) continue;
      for (const [row, other] of [
        [left, right],
        [right, left],
      ]) {
        row.status = 'conflict';
        row.conflictWith.push(other.applicationId);
        row.reasons.push(
          ...clashes.map((clash) => `${clash} overlaps with application ${other.applicationId}.`),
        );
      }
    }
  });
  return rows;
}

// "A01", "A01 and A02", "A01, A02 and A03".
function idsOf(rows) {
  const ids = rows.map((row) => row.applicationId);
  return ids.length > 1 ? `${ids.slice(0, -1).join(', ')} and ${ids.at(-1)}` : (ids[0] ?? '');
}

// The confirmation conditions (C9), with texts as the PA#3 mock wrote them.
function conditionsOf(campaign, schedule, rows, counts) {
  const closed = phaseOf(campaign) === 'closed';
  const reviewed = counts.applications - counts.pendingReview;
  const saved = Boolean(schedule && !schedule.dirty && schedule.savedAt);
  const unassigned = rows.filter((row) => row.status === 'unassigned');
  const conflicts = rows.filter((row) => row.status === 'conflict');
  const assigned =
    counts.shortlisted > 0 && rows.length === counts.shortlisted && unassigned.length === 0;
  const conflictFree = rows.length > 0 && conflicts.length === 0;

  let assignedDetail = `${counts.shortlisted} shortlisted applications need assignments.`;
  if (assigned) assignedDetail = `${counts.shortlisted} of ${counts.shortlisted} assigned.`;
  else if (unassigned.length > 0) {
    assignedDetail = `${idsOf(unassigned)} ${unassigned.length > 1 ? 'are' : 'is'} unassigned.`;
  }
  let conflictDetail = 'Generate and review a draft.';
  if (conflictFree) conflictDetail = 'No conflicts.';
  else if (conflicts.length > 0) {
    conflictDetail = `${idsOf(conflicts)} ${conflicts.length > 1 ? 'conflict' : 'conflicts'}.`;
  }
  let savedDetail = 'Unsaved generated draft.';
  if (saved) savedDetail = 'Saved.';
  else if (!schedule) savedDetail = 'Generate and save a draft.';

  return [
    {
      code: 'APPLICATIONS_CLOSED',
      label: 'Applications are closed',
      met: closed,
      detail: closed ? 'Closed.' : 'Applications remain open.',
    },
    {
      code: 'ALL_REVIEWED',
      label: 'All applications are reviewed',
      met: counts.pendingReview === 0,
      detail: `${reviewed} of ${counts.applications} applications reviewed.`,
    },
    { code: 'DRAFT_SAVED', label: 'Draft changes are saved', met: saved, detail: savedDetail },
    {
      code: 'ALL_ASSIGNED',
      label: 'Every shortlisted application is assigned',
      met: assigned,
      detail: assignedDetail,
    },
    {
      code: 'NO_CONFLICTS',
      label: 'No conflicts remain',
      met: conflictFree,
      detail: conflictDetail,
    },
  ];
}

// The canonical schedule view. Before the first Generate, the settings are the campaign's.
async function viewOf(campaign, db) {
  const schedule = await schedules.findSchedule(campaign.id, db);
  const setup = await setupOf(campaign.id, db);
  const counts = await reviews.countApplications(campaign.id, {}, db);
  const interviews = schedule ? await schedules.findInterviews(campaign.id, db) : [];
  const status = schedule?.status ?? 'none';
  const rows = rowsOf(campaign, interviews, status === 'confirmed');
  const conditions = conditionsOf(campaign, schedule, rows, counts);
  const settings = schedule ?? campaign;
  const count = (value) => rows.filter((row) => row.status === value).length;

  return {
    settings: {
      interviewDate: settings.interviewDate,
      interviewWindow: settings.interviewWindow,
      slotMinutes: settings.slotMinutes,
      roomIds: setup.roomIds,
    },
    assignments: setup.assignments,
    rooms: setup.rooms,
    rows,
    summary: {
      total: rows.length,
      proposed: count('proposed'),
      conflict: count('conflict'),
      unassigned: count('unassigned'),
    },
    conditions,
    status,
    dirty: schedule?.dirty ?? false,
    generatedAt: schedule?.generatedAt ?? null,
    savedAt: schedule?.savedAt ?? null,
    confirmedAt: schedule?.confirmedAt ?? null,
    canConfirm: status === 'draft' && conditions.every((condition) => condition.met),
    zeroShortlisted: counts.shortlisted === 0,
  };
}

export async function getSchedule(campaignId) {
  const campaign = await campaigns.findCampaign(campaignId);
  if (!campaign) throw campaignNotFound();
  return viewOf(campaign);
}

// The contract runs the 409 checks before the body is checked, so the body is checked here.
function settingsFrom(body, campaign) {
  const parsed = generateSettings.safeParse(body);
  const errors = {};
  for (const issue of parsed.error?.issues ?? []) errors[issue.path[0]] ??= issue.message;
  if (!errors.interviewDate && body.interviewDate <= campaign.closesOn) {
    errors.interviewDate = 'Interview date must be after the campaign closes.';
  }
  refuseFields(errors, 'Schedule settings are invalid.');
  return parsed.data;
}

export function generateDraft(campaignId, body) {
  return withTransaction(async (db) => {
    const campaign = await lockedCampaign(campaignId, db);
    refuseConfirmed(await schedules.findSchedule(campaignId, db));
    if (phaseOf(campaign) !== 'closed') {
      throw conflict('APPLICATIONS_STILL_OPEN', 'Applications must close first.');
    }
    const counts = await reviews.countApplications(campaignId, {}, db);
    if (counts.pendingReview > 0) {
      throw conflict('UNREVIEWED_APPLICATIONS', 'Review every application first.');
    }
    if (counts.shortlisted === 0) {
      throw conflict('NO_SHORTLISTED_APPLICATIONS', 'There are no shortlisted applications.');
    }
    const settings = settingsFrom(body, campaign);

    const setup = await setupOf(campaignId, db);
    const shortlisted = await schedules.findShortlisted(campaignId, db);
    const interviews = firstFit(shortlisted, {
      campaign,
      settings,
      assignments: setup.assignments,
      roomIds: setup.roomIds,
    });
    await schedules.replaceDraft(campaignId, settings, interviews, db);
    return viewOf(campaign, db);
  });
}

// R5 and R6: the edit must fit the draft and the people's availability; overlaps with other rows
// are kept in the draft and shown as Conflict, so the Executive can resolve them.
export function editRow(campaignId, applicationId, change) {
  return withTransaction(async (db) => {
    const campaign = await lockedCampaign(campaignId, db);
    if (!(await schedules.findScreeningStatus(campaignId, applicationId, db))) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, 'APPLICATION_NOT_FOUND', 'Application not found.');
    }
    const schedule = await schedules.findSchedule(campaignId, db);
    if (!schedule) throw conflict('NO_DRAFT', 'Generate a draft first.');
    refuseConfirmed(schedule);
    const interviews = await schedules.findInterviews(campaignId, db);
    const interview = interviews.find((row) => row.applicationId === applicationId);
    if (!interview) {
      throw conflict(
        'APPLICATION_NOT_SHORTLISTED',
        'Application is not shortlisted in this draft.',
      );
    }

    const setup = await setupOf(campaignId, db);
    const start = Date.parse(change.start);
    const end = start + schedule.slotMinutes * MINUTE;
    const { interviewDate, interviewWindow } = schedule;
    const errors = {};
    if (
      start < onDate(interviewDate, interviewWindow.start) ||
      end > onDate(interviewDate, interviewWindow.end)
    ) {
      errors.start = 'The interview must be inside the draft date and window.';
    } else if (!covers(applicantSlots(campaign, interview.slotIds).map(toInterval), start, end)) {
      errors.start = 'The applicant is not available then.';
    }
    const interviewer = setup.assignments.find(
      (assignment) =>
        assignment.interviewerId === change.interviewerId &&
        assignment.positionIds.includes(interview.positionId),
    );
    if (!interviewer || !covers(interviewer.availability.map(toInterval), start, end)) {
      errors.interviewerId = 'Choose an interviewer assigned to this position and available then.';
    }
    if (!setup.roomIds.includes(change.roomId)) {
      errors.roomId = 'Choose a room of this campaign.';
    }
    refuseFields(errors, 'Schedule row is invalid.');

    await schedules.updateInterview(
      campaignId,
      applicationId,
      {
        start: localInstant(start),
        end: localInstant(end),
        interviewerId: change.interviewerId,
        roomId: change.roomId,
      },
      db,
    );
    return viewOf(campaign, db);
  });
}

export function saveDraft(campaignId) {
  return withTransaction(async (db) => {
    const campaign = await lockedCampaign(campaignId, db);
    const schedule = await schedules.findSchedule(campaignId, db);
    if (!schedule) throw conflict('NO_DRAFT', 'Generate a draft first.');
    refuseConfirmed(schedule);
    await schedules.markSaved(campaignId, db);
    return viewOf(campaign, db);
  });
}

// R7: confirmed only when every condition holds, checked under the campaign lock, so two
// confirmations at once cannot both pass and nothing changes when one is refused.
export function confirmSchedule(campaignId) {
  return withTransaction(async (db) => {
    const campaign = await lockedCampaign(campaignId, db);
    if (await schedules.isConfirmed(campaignId, db)) {
      throw conflict('SCHEDULE_ALREADY_CONFIRMED', 'Schedule is already confirmed.');
    }
    const view = await viewOf(campaign, db);
    if (!view.canConfirm) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        'SCHEDULE_NOT_READY',
        'Schedule cannot be confirmed.',
        {
          details: { conditions: view.conditions },
        },
      );
    }
    await schedules.markConfirmed(campaignId, db);
    return viewOf(campaign, db);
  });
}

// The timetable without private notes, CV content or assessments.
export async function exportScheduleCsv(campaignId) {
  const campaign = await campaigns.findCampaign(campaignId);
  if (!campaign) throw campaignNotFound();
  const schedule = await schedules.findSchedule(campaignId);
  if (!schedule) throw conflict('NO_SCHEDULE', 'No schedule exists.');
  const interviews = await schedules.findInterviews(campaignId);
  const lines = rowsOf(campaign, interviews, schedule.status === 'confirmed').map((row) =>
    [
      row.applicationId,
      row.applicantName,
      row.positionName,
      row.start ?? '',
      row.end ?? '',
      row.interviewerName ?? '',
      row.roomName ?? '',
      row.status,
    ]
      .map(csvField)
      .join(','),
  );
  return [CSV_HEADER, ...lines].map((line) => `${line}\n`).join('');
}
