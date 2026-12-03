import { HTTP_STATUS } from '../constants/httpStatus.js';
import { withTransaction } from '../db/transaction.js';
import AppError from '../errors/AppError.js';
import * as campaigns from '../repositories/campaign.repository.js';
import * as results from '../repositories/result.repository.js';
import * as reviews from '../repositories/review.repository.js';
import * as schedules from '../repositories/schedule.repository.js';
import { createResultNotices } from './notification.service.js';

// docs/api/06-results-notifications.md (C11, rule R8): the Executive reads the result workspace
// and the assessments, records a Pass or Fail per assessed application, and publishes them.
// Interviewer recommendations are advisory; nothing here reads them.

const conflict = (code, message) => new AppError(HTTP_STATUS.CONFLICT, code, message);
const campaignNotFound = () =>
  new AppError(HTTP_STATUS.NOT_FOUND, 'CAMPAIGN_NOT_FOUND', 'Campaign not found.');
const applicationNotFound = () =>
  new AppError(HTTP_STATUS.NOT_FOUND, 'APPLICATION_NOT_FOUND', 'Application not found.');

async function requireCampaign(campaignId) {
  const campaign = await campaigns.findCampaign(campaignId);
  if (!campaign) throw campaignNotFound();
  return campaign;
}

async function requireApplication(campaignId, applicationId) {
  if (!(await reviews.applicationExists(campaignId, applicationId))) throw applicationNotFound();
}

export async function getWorkspace(campaignId) {
  const campaign = await requireCampaign(campaignId);
  const schedule = await schedules.findSchedule(campaignId);
  const scheduleConfirmed = schedule?.status === 'confirmed';
  return {
    scheduleConfirmed,
    interviewDate: schedule?.interviewDate ?? campaign.interviewDate,
    rejectedIds: await results.findRejectedIds(campaignId),
    rows: scheduleConfirmed ? await results.findWorkspaceRows(campaignId) : [],
  };
}

export async function getAssessment(campaignId, applicationId) {
  await requireApplication(campaignId, applicationId);
  return results.findAssessment(campaignId, applicationId);
}

export function recordResult(campaignId, applicationId, decision) {
  return withTransaction(async (db) => {
    await requireApplication(campaignId, applicationId);
    const schedule = await schedules.findSchedule(campaignId, db);
    if (schedule?.status !== 'confirmed') {
      throw conflict('SCHEDULE_NOT_CONFIRMED', 'Schedule is not confirmed.');
    }
    if (!(await results.findAssessment(campaignId, applicationId, db))) {
      throw conflict('ASSESSMENT_REQUIRED', 'An assessment is required before a decision.');
    }
    const result = await results.upsertUnpublished(applicationId, decision, db);
    if (!result) throw conflict('RESULT_ALREADY_PUBLISHED', 'A published result cannot change.');
    return result;
  });
}

export async function publishResults(campaignId) {
  await requireCampaign(campaignId);
  return withTransaction(async (db) => {
    const published = await results.publishRecorded(campaignId, db);
    // Only a campaign that never had a recorded result is refused; a repeat call is [].
    if (published.length === 0 && !(await results.campaignHasRecordedResult(campaignId, db))) {
      throw conflict('NO_RECORDED_RESULTS', 'No final results have been recorded.');
    }
    await createResultNotices(published, db);
    return { publishedIds: published.map(({ applicationId }) => applicationId) };
  });
}
