import { HTTP_STATUS } from '../constants/httpStatus.js';
import AppError from '../errors/AppError.js';
import * as campaigns from '../repositories/campaign.repository.js';
import * as interviews from '../repositories/interview.repository.js';
import * as schedules from '../repositories/schedule.repository.js';
import { slotsOf } from './campaign.service.js';

// docs/api/05-interviewer.md (C10, T047): the Interviewer workspace. Both endpoints are scoped to
// the verified token's interviewer id; another interviewer's interview and an unknown id look the
// same (404 INTERVIEW_NOT_FOUND), so the answer never reveals that the item exists.

const invalidQuery = () =>
  new AppError(HTTP_STATUS.BAD_REQUEST, 'INVALID_QUERY', 'Unknown campaignId.');
const interviewNotFound = () =>
  new AppError(HTTP_STATUS.NOT_FOUND, 'INTERVIEW_NOT_FOUND', 'Interview not found.');

// The optional campaignId selects the context; without it the current published campaign is used,
// as the contract's optional query implies. An unknown campaignId is an invalid query (C6 pattern).
async function campaignFor(campaignId) {
  const campaign = campaignId
    ? await campaigns.findCampaign(campaignId)
    : await campaigns.findCurrentPublishedCampaign();
  if (!campaign) throw invalidQuery();
  return campaign;
}

// The applicant's chosen slots of the campaign, in slot order, as "09:00-10:00, 10:00-11:00".
function availabilityTextOf(campaign, slotIds) {
  return slotsOf(campaign)
    .filter((slot) => slotIds.includes(slot.id))
    .map(({ start, end }) => `${start.slice(11, 16)}-${end.slice(11, 16)}`)
    .join(', ');
}

export async function listMyInterviews(interviewerId, { campaignId } = {}) {
  const campaign = await campaignFor(campaignId);
  const schedule = await schedules.findSchedule(campaign.id);
  const rows = await interviews.listConfirmedAssigned(campaign.id, interviewerId);

  return {
    scheduleConfirmed: schedule?.status === 'confirmed',
    campaignId: campaign.id,
    campaignName: campaign.name,
    interviewDate: schedule?.interviewDate ?? campaign.interviewDate,
    interviews: rows.map((row) => ({
      interviewId: row.interviewId,
      applicationId: row.applicationId,
      applicantName: row.applicantName,
      positionId: row.positionId,
      positionName: row.positionName,
      start: row.start,
      end: row.end,
      roomId: row.roomId,
      roomName: row.roomName,
      // R8 (docs/api/05-interviewer.md "Changes"): once the schedule is confirmed an assigned
      // interview is assessable, so the client's `completed` gate no longer depends on the clock.
      completed: true,
      assessmentSubmitted: row.assessmentSubmitted,
    })),
  };
}

export async function getInterview(interviewId, interviewerId) {
  const row = await interviews.findAssignedDetail(interviewId, interviewerId);
  if (!row) throw interviewNotFound();

  const campaign = await campaigns.findCampaign(row.campaignId);
  return {
    interviewId: row.interviewId,
    applicationId: row.applicationId,
    applicantName: row.applicantName,
    positionId: row.positionId,
    positionName: row.positionName,
    start: row.start,
    end: row.end,
    roomId: row.roomId,
    roomName: row.roomName,
    // The same R8 definition as the list: a confirmed, assigned interview is assessable.
    completed: true,
    student: {
      name: row.studentName,
      studentId: row.studentId,
      email: row.email,
      faculty: row.faculty,
      year: row.year,
    },
    availabilityText: availabilityTextOf(campaign, row.slotIds),
    sop: row.sop,
    cv: {
      fileName: row.cvFileName,
      sizeBytes: row.cvSizeBytes,
      downloadPath: `/api/applications/${row.applicationId}/cv`,
    },
    assessment: row.assessmentId
      ? {
          id: row.assessmentId,
          interviewId: row.interviewId,
          interviewerId: row.assessmentInterviewerId,
          notes: row.assessmentNotes,
          recommendation: row.assessmentRecommendation,
          submittedAt: row.assessmentSubmittedAt,
        }
      : null,
  };
}
