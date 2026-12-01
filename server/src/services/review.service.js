import { HTTP_STATUS } from '../constants/httpStatus.js';
import AppError from '../errors/AppError.js';
import * as campaigns from '../repositories/campaign.repository.js';
import * as reviews from '../repositories/review.repository.js';

// docs/api/03-review-files.md (C7): the Executive review of one campaign's applications.

// shortcut: schedule confirmation (T055) is not stored yet, so nothing is locked and
// 409 SCHEDULE_CONFIRMED cannot happen; check the confirmation here once T055 stores it.
const LOCKED = false;

const CSV_HEADER = 'Application ID,Applicant,Student ID,Email,Position,Submitted At,Status';

const applicationNotFound = () =>
  new AppError(HTTP_STATUS.NOT_FOUND, 'APPLICATION_NOT_FOUND', 'Application not found.');

async function requireCampaign(campaignId) {
  if (!(await campaigns.findCampaign(campaignId))) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, 'CAMPAIGN_NOT_FOUND', 'Campaign not found.');
  }
}

// Slot ids are whole hours (slot-0900), as campaign.service.js makes them: 09:00-10:00.
function slotText(slotId) {
  const hour = Number(slotId.slice(5, 7));
  const time = (h) => `${String(h).padStart(2, '0')}:00`;
  return `${time(hour)}-${time(hour + 1)}`;
}

export function csvField(value) {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export async function listApplications(campaignId, query) {
  await requireCampaign(campaignId);
  const { search, positionId, status, sort, page, pageSize } = query;
  const filter = { search, positionId, status };

  const campaignStats = await reviews.countApplications(campaignId);
  const filteredStats = await reviews.countApplications(campaignId, filter);
  const items = await reviews.findSummaries(campaignId, filter, {
    sort,
    limit: pageSize,
    offset: (page - 1) * pageSize,
  });
  const positions = await campaigns.findPositions(campaignId);

  const total = filteredStats.applications;
  return {
    items,
    total,
    page,
    pageSize,
    pageCount: Math.ceil(total / pageSize),
    stats: {
      campaign: campaignStats,
      filtered: filteredStats,
      isFiltered: Boolean(search || positionId || status),
    },
    positions: positions.map(({ id, name }) => ({ id, name })),
  };
}

export async function getApplication(campaignId, applicationId) {
  const row = await reviews.findDetail(campaignId, applicationId);
  if (!row) throw applicationNotFound();
  return {
    id: row.id,
    applicantId: row.applicantId,
    applicantName: row.applicantName,
    positionId: row.positionId,
    positionName: row.positionName,
    submittedAt: row.submittedAt,
    screeningStatus: row.screeningStatus,
    student: {
      name: row.applicantName,
      studentId: row.studentId,
      email: row.email,
      faculty: row.faculty,
      year: row.year,
    },
    availabilityText: row.slotIds.map(slotText).join(', '),
    sop: row.sop,
    cv: {
      fileName: row.cvFileName,
      sizeBytes: row.cvSizeBytes,
      downloadPath: `/api/applications/${row.id}/cv`,
    },
    reviewedAt: row.reviewedAt,
    privateNote: row.privateNote,
    siblingIds: row.siblingIds,
    locked: LOCKED,
  };
}

export async function savePrivateNote(campaignId, applicationId, note) {
  const saved = await reviews.updatePrivateNote(campaignId, applicationId, note);
  if (!saved) throw applicationNotFound();
  return { ...saved, locked: LOCKED };
}

// R4: the decision changes only this application, once.
export async function recordScreeningDecision(campaignId, applicationId, decision) {
  const decided = await reviews.recordDecision(campaignId, applicationId, decision);
  if (decided) return decided;
  if (!(await reviews.applicationExists(campaignId, applicationId))) throw applicationNotFound();
  throw new AppError(
    HTTP_STATUS.CONFLICT,
    'SCREENING_ALREADY_DECIDED',
    'Screening has already been decided.',
  );
}

export async function exportApplicationsCsv(campaignId, query) {
  await requireCampaign(campaignId);
  const { search, positionId, status, sort } = query;
  const rows = await reviews.findCsvRows(campaignId, { search, positionId, status }, { sort });
  const lines = rows.map((row) =>
    [
      row.id,
      row.applicantName,
      row.studentId,
      row.email,
      row.positionName,
      row.submittedAt,
      row.screeningStatus,
    ]
      .map(csvField)
      .join(','),
  );
  return [CSV_HEADER, ...lines].map((line) => `${line}\n`).join('');
}
