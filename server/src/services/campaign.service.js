import { env } from '../config/env.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { withTransaction } from '../db/transaction.js';
import AppError from '../errors/AppError.js';
import * as applications from '../repositories/application.repository.js';
import * as campaigns from '../repositories/campaign.repository.js';
import * as setups from '../repositories/interview-setup.repository.js';
import * as schedules from '../repositories/schedule.repository.js';

// docs/api/07-campaign-management.md (C3). "Today" is env.appToday, never the machine clock.

const REQUIRED_TO_PUBLISH = [
  'name',
  'hostClub',
  'description',
  'instructions',
  'opensOn',
  'closesOn',
];
const INTERVIEW_FIELDS = ['interviewDate', 'interviewWindow', 'slotMinutes'];

const campaignNotFound = () =>
  new AppError(HTTP_STATUS.NOT_FOUND, 'CAMPAIGN_NOT_FOUND', 'Campaign not found.');

function refuseFields(fieldErrors, message = 'Some fields are invalid.') {
  if (Object.keys(fieldErrors).length > 0) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, 'VALIDATION_ERROR', message, { fieldErrors });
  }
}

export function phaseOf(campaign) {
  if (campaign.status === 'draft') return 'draft';
  if (campaign.applicationsClosedAt || campaign.closesOn < env.appToday) return 'closed';
  if (campaign.opensOn > env.appToday) return 'before-open';
  return 'open';
}

// One slot per whole hour of the interview window, as the PA#3 mock made them.
export function slotsOf({ interviewDate, interviewWindow }) {
  const slots = [];
  const endHour = Number(interviewWindow.end.slice(0, 2));
  for (let hour = Number(interviewWindow.start.slice(0, 2)); hour < endHour; hour += 1) {
    const start = String(hour).padStart(2, '0');
    const end = String(hour + 1).padStart(2, '0');
    slots.push({
      id: `slot-${start}00`,
      start: `${interviewDate}T${start}:00:00+07:00`,
      end: `${interviewDate}T${end}:00:00+07:00`,
    });
  }
  return slots;
}

// At least one interview of slotMinutes fits in the interview window.
function fitsWindow({ interviewWindow, slotMinutes }) {
  const minutes = (time) => {
    const [hours, rest] = time.split(':').map(Number);
    return hours * 60 + rest;
  };
  return minutes(interviewWindow.end) - minutes(interviewWindow.start) >= slotMinutes;
}

// The interviewer has availability, and all of it is on the interview date (UTC+7).
function availableOn(availability, interviewDate) {
  const dayStart = Date.parse(`${interviewDate}T00:00:00+07:00`);
  const dayEnd = dayStart + 24 * 60 * 60 * 1000;
  return (
    availability.length > 0 &&
    availability.every(
      ({ start, end }) => Date.parse(start) >= dayStart && Date.parse(end) <= dayEnd,
    )
  );
}

const duplicateAt = (values, index) => values.indexOf(values[index]) < index;

// The composite interview setup read model (C4); an assignment per interviewer who has positions
// or availability in this campaign.
export async function setupOf(campaignId, db) {
  // One query at a time: a transaction's client runs queries one after another.
  const interviewers = await setups.findInterviewers(db);
  const rooms = await setups.findRooms(db);
  const roomIds = await setups.findRoomIds(campaignId, db);
  const interviewerPositions = await setups.findInterviewerPositions(campaignId, db);
  const slots = await setups.findInterviewerSlots(campaignId, db);
  const hasApplications = await applications.campaignHasApplications(campaignId, db);
  const confirmed = await schedules.isConfirmed(campaignId, db);
  const assignments = interviewers
    .map(({ id, name }) => {
      const own = interviewerPositions.filter((row) => row.interviewerId === id);
      const availability = slots
        .filter((slot) => slot.interviewerId === id)
        .map(({ start, end }) => ({ start, end }));
      return {
        interviewerId: id,
        interviewerName: name,
        positionIds: own.map((row) => row.positionId),
        positionNames: own.map((row) => row.positionName),
        availability,
        availabilityText: availability
          .map(({ start, end }) => `${start.slice(11, 16)}-${end.slice(11, 16)}`)
          .join(', '),
      };
    })
    .filter((assignment) => assignment.positionIds.length || assignment.availability.length);
  return {
    interviewers,
    rooms,
    assignments,
    roomIds,
    // The first valid application locks the campaign's interview configuration (R3); the
    // confirmed schedule locks the whole campaign (R7) and is the reason that is shown.
    locked: hasApplications || confirmed,
    lockReason: confirmed ? 'scheduleConfirmed' : hasApplications ? 'applicationExists' : null,
  };
}

async function viewOf(campaign, db) {
  const confirmed = await schedules.isConfirmed(campaign.id, db);
  const positions = await campaigns.findPositions(campaign.id, db);
  const applicationCounts = await applications.countByPosition(campaign.id, db);
  return {
    campaign,
    phase: phaseOf(campaign),
    positions: positions.map((position) => ({
      ...position,
      applicationCount: applicationCounts.get(position.id) ?? 0,
    })),
    slots: slotsOf(campaign),
    interviewSetup: await setupOf(campaign.id, db),
    locked: confirmed,
    lockReason: confirmed ? 'scheduleConfirmed' : null,
  };
}

export async function getCurrentPublicCampaign() {
  const campaign = await campaigns.findCurrentPublishedCampaign();
  if (!campaign) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      'NO_PUBLIC_CAMPAIGN',
      'No public campaign is currently available.',
    );
  }

  const phase = phaseOf(campaign);
  return {
    campaign,
    phase,
    acceptingApplications: phase === 'open',
    positions: await campaigns.findPositions(campaign.id),
    slots: slotsOf(campaign),
  };
}

// Campaign fields a published campaign must have, in order (R1).
function campaignErrors(campaign) {
  const errors = {};
  for (const field of REQUIRED_TO_PUBLISH) {
    if (!campaign[field]) errors[field] = 'Required to publish.';
  }
  if (campaign.opensOn && campaign.closesOn && campaign.closesOn < campaign.opensOn) {
    errors.closesOn = 'The closing date must not be before the opening date.';
  }
  if (campaign.closesOn && campaign.closesOn >= campaign.interviewDate) {
    errors.interviewDate = 'The interview date must be after the closing date.';
  }
  if (!fitsWindow(campaign)) {
    errors.slotMinutes = 'At least one interview must fit in the interview window.';
  }
  return errors;
}

// R1: every position needs an interviewer who is available on the interview date.
function coverageErrors(positions, assignments, interviewDate) {
  const covered = new Set(
    assignments
      .filter((assignment) => availableOn(assignment.availability, interviewDate))
      .flatMap((assignment) => assignment.positionIds),
  );
  return positions.every((position) => covered.has(position.id))
    ? {}
    : { assignments: 'Every position needs an eligible interviewer.' };
}

// C4 checks that need the campaign or the database, keyed by the request's field paths.
function setupErrors(campaign, setup, { rooms, interviewers, positions }) {
  const errors = {};
  if (campaign.closesOn && setup.interviewDate <= campaign.closesOn) {
    errors.interviewDate = 'The interview date must be after the closing date.';
  }
  if (!fitsWindow(setup)) {
    errors.slotMinutes = 'At least one interview must fit in the interview window.';
  }

  const roomIds = new Set(rooms.map((room) => room.id));
  setup.roomIds.forEach((roomId, index) => {
    if (!roomIds.has(roomId)) errors[`roomIds.${index}`] = 'No such room.';
    else if (duplicateAt(setup.roomIds, index)) errors[`roomIds.${index}`] = 'Selected twice.';
  });

  const interviewerIds = new Set(interviewers.map((interviewer) => interviewer.id));
  const positionIds = new Set(positions.map((position) => position.id));
  const assigned = setup.assignments.map((assignment) => assignment.interviewerId);
  setup.assignments.forEach((assignment, index) => {
    const path = `assignments.${index}`;
    if (!interviewerIds.has(assignment.interviewerId)) {
      errors[`${path}.interviewerId`] = 'No such interviewer.';
    } else if (duplicateAt(assigned, index)) {
      errors[`${path}.interviewerId`] = 'This interviewer is assigned twice.';
    }
    assignment.positionIds.forEach((positionId, positionIndex) => {
      const key = `${path}.positionIds.${positionIndex}`;
      if (!positionIds.has(positionId)) errors[key] = 'This campaign has no such position.';
      else if (duplicateAt(assignment.positionIds, positionIndex)) errors[key] = 'Selected twice.';
    });
    if (!availableOn(assignment.availability, setup.interviewDate)) {
      errors[`${path}.availability`] = 'Availability must be on the interview date.';
    }
  });
  return errors;
}

// Position fields a published campaign must have, keyed positions.<index>.<field> (R1).
function positionErrors(positions) {
  const errors = {};
  positions.forEach((position, index) => {
    if (!Number.isInteger(position.quota) || position.quota < 1) {
      errors[`positions.${index}.quota`] = 'Quota must be at least 1.';
    }
    if (!position.description) errors[`positions.${index}.description`] = 'Required to publish.';
    if (!position.requirements) errors[`positions.${index}.requirements`] = 'Required to publish.';
  });
  return errors;
}

// A published campaign is active from opensOn through interviewDate (contract, POST /campaigns).
async function refuseActiveConflict(campaign, db) {
  if (!campaign.opensOn) return;
  const others = await campaigns.findPublishedPeriods(db);
  const overlaps = others.some(
    (other) =>
      other.id !== campaign.id &&
      other.opensOn <= campaign.interviewDate &&
      campaign.opensOn <= other.interviewDate,
  );
  if (overlaps) {
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      'ACTIVE_CAMPAIGN_CONFLICT',
      'Another published campaign is active on these dates.',
    );
  }
}

function slug(value, fallback) {
  const slugged = value
    .toLowerCase()
    .replaceAll('đ', 'd')
    .normalize('NFD')
    .replace(/[̀-ͯ]/gu, '')
    .replace(/[^a-z0-9]+/gu, '-')
    .replace(/(^-|-$)/gu, '');
  return slugged || fallback;
}

// base, or base-2, base-3, … when taken.
async function freeId(table, base, db) {
  const taken = new Set(await campaigns.findIdsStartingWith(table, base, db));
  let id = base;
  for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;
  return id;
}

// cmp-<year>-hk1, or hk2, hk3, … when the year already has a campaign.
async function newCampaignId(year, db) {
  const taken = new Set(await campaigns.findIdsStartingWith('campaigns', `cmp-${year}-hk`, db));
  let n = 1;
  while (taken.has(`cmp-${year}-hk${n}`)) n += 1;
  return `cmp-${year}-hk${n}`;
}

// The department with that name, created when it does not exist yet.
async function departmentIdFor(name, db) {
  const existing = await campaigns.findDepartmentByName(name, db);
  if (existing) return existing;
  const id = await freeId('departments', `dep-${slug(name, 'department')}`, db);
  await campaigns.insertDepartment({ id, name }, db);
  return id;
}

// Positions with an id are updated, the others added (ids pos-<campaign year>-<name>).
async function savePositions(campaignId, positions, db) {
  const year = campaignId.split('-')[1];
  for (const position of positions) {
    const departmentId = await departmentIdFor(position.departmentName, db);
    if (position.id) {
      await campaigns.updatePosition({ ...position, departmentId }, db);
    } else {
      const id = await freeId('positions', `pos-${year}-${slug(position.name, 'position')}`, db);
      await campaigns.insertPosition({ ...position, id, campaignId, departmentId }, db);
    }
  }
}

async function lockedCampaign(id, db) {
  if (!(await campaigns.lockCampaign(id, db))) throw campaignNotFound();
  return campaigns.findCampaign(id, db);
}

// R7: the three Executive edits are refused once the schedule is confirmed, before any other lock.
async function editableCampaign(id, db) {
  const campaign = await lockedCampaign(id, db);
  if (await schedules.isConfirmed(id, db)) {
    throw new AppError(HTTP_STATUS.CONFLICT, 'CAMPAIGN_CONFIRMED', 'Campaign is confirmed.');
  }
  return campaign;
}

export async function getCampaign(id) {
  const campaign = await campaigns.findCampaign(id);
  if (!campaign) throw campaignNotFound();
  return viewOf(campaign);
}

// A draft is saved with whatever it has; publish checks completeness and date order.
export function createCampaign({ positions = [], ...fields }) {
  return withTransaction(async (db) => {
    const id = await newCampaignId((fields.opensOn ?? fields.interviewDate).slice(0, 4), db);
    await campaigns.insertCampaign({ ...fields, id }, db);
    await savePositions(id, positions, db);
    return viewOf(await campaigns.findCampaign(id, db), db);
  });
}

export function updateCampaign(id, { positions: positionInputs = [], ...fields }) {
  return withTransaction(async (db) => {
    const current = await editableCampaign(id, db);
    const published = current.status === 'published';
    const existing = await campaigns.findPositions(id, db);
    const errors = {};

    if (published) {
      for (const field of INTERVIEW_FIELDS) {
        if (field in fields) errors[field] = 'Change interview settings in the interview setup.';
      }
    }

    const positions = positionInputs.map((input, index) => {
      if (!input.id) return input;
      const stored = existing.find((position) => position.id === input.id);
      if (!stored) {
        errors[`positions.${index}.id`] = 'This campaign has no such position.';
        return input;
      }
      // Published: applications may link to the position, so its name and department stay.
      if (published && input.name !== stored.name) {
        errors[`positions.${index}.name`] = 'A published position keeps its name.';
      }
      if (published && input.departmentName !== stored.departmentName) {
        errors[`positions.${index}.departmentName`] = 'A published position keeps its department.';
      }
      return { ...stored, ...input };
    });

    const campaign = { ...current, ...fields };
    if (published) Object.assign(errors, campaignErrors(campaign), positionErrors(positions));
    refuseFields(errors);

    if (published) {
      await campaigns.lockPublishing(db);
      await refuseActiveConflict(campaign, db);
    }
    await campaigns.updateCampaign(campaign, db);
    await savePositions(id, positions, db);
    return viewOf(await campaigns.findCampaign(id, db), db);
  });
}

export function deletePosition(campaignId, positionId) {
  return withTransaction(async (db) => {
    const campaign = await editableCampaign(campaignId, db);
    if (await applications.positionHasApplications(campaignId, positionId, db)) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        'POSITION_HAS_APPLICATIONS',
        'This position has applications and cannot be deleted.',
      );
    }
    if (!(await campaigns.deletePosition(campaignId, positionId, db))) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, 'POSITION_NOT_FOUND', 'Position not found.');
    }
    return viewOf(campaign, db);
  });
}

// C4: saves the interview date, window and slot length with the rooms, assignments and availability.
export function updateInterviewSetup(id, setup) {
  return withTransaction(async (db) => {
    const current = await editableCampaign(id, db);
    // R3: the first valid application locks the interview configuration. The campaign row is
    // already locked FOR UPDATE, so this check cannot race with a submission.
    if (await applications.campaignHasApplications(id, db)) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        'INTERVIEW_SETUP_LOCKED',
        'The interview setup is locked after the first application.',
      );
    }
    const positions = await campaigns.findPositions(id, db);
    const rooms = await setups.findRooms(db);
    const interviewers = await setups.findInterviewers(db);
    refuseFields(setupErrors(current, setup, { rooms, interviewers, positions }));

    const campaign = {
      ...current,
      interviewDate: setup.interviewDate,
      interviewWindow: setup.interviewWindow,
      slotMinutes: setup.slotMinutes,
    };
    if (current.status === 'published') {
      await campaigns.lockPublishing(db);
      await refuseActiveConflict(campaign, db);
    }
    await campaigns.updateCampaign(campaign, db);
    await setups.replaceSetup(id, setup, db);
    return viewOf(await campaigns.findCampaign(id, db), db);
  });
}

// R1: a campaign publishes only when it is complete; otherwise it stays a draft.
export function publishCampaign(id) {
  return withTransaction(async (db) => {
    await campaigns.lockPublishing(db);
    const campaign = await lockedCampaign(id, db);
    if (campaign.status === 'published') {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        'CAMPAIGN_ALREADY_PUBLISHED',
        'Campaign is already published.',
      );
    }
    await refuseActiveConflict(campaign, db);

    const positions = await campaigns.findPositions(id, db);
    const errors = { ...campaignErrors(campaign), ...positionErrors(positions) };
    if (positions.length === 0) errors.positions = 'Add at least one position.';
    const setup = await setupOf(id, db);
    if (setup.roomIds.length === 0) errors.roomIds = 'Select at least one room.';
    Object.assign(errors, coverageErrors(positions, setup.assignments, campaign.interviewDate));
    refuseFields(errors, 'The campaign is not complete.');

    await campaigns.markPublished(id, db);
    return viewOf(await campaigns.findCampaign(id, db), db);
  });
}

// docs/api/02-public-applicant.md (Q-03 early close). applicationsClosedAt is the real time of the
// action; every check only asks whether it is null, never compares it with env.appToday.
export function closeApplications(id) {
  return withTransaction(async (db) => {
    const campaign = await lockedCampaign(id, db);
    if (await schedules.isConfirmed(id, db)) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        'CAMPAIGN_LOCKED',
        'The confirmed campaign is locked.',
      );
    }
    if (phaseOf(campaign) !== 'open') {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        'CAMPAIGN_NOT_ACCEPTING',
        'Campaign is not accepting applications.',
      );
    }
    await campaigns.markApplicationsClosed(id, db);
    const closed = await campaigns.findCampaign(id, db);
    const phase = phaseOf(closed);
    return {
      campaign: {
        id: closed.id,
        name: closed.name,
        status: closed.status,
        applicationsClosedAt: closed.applicationsClosedAt,
      },
      phase,
      acceptingApplications: phase === 'open',
    };
  });
}
