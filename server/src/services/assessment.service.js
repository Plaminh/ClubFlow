import { HTTP_STATUS } from '../constants/httpStatus.js';
import { withTransaction } from '../db/transaction.js';
import AppError from '../errors/AppError.js';
import * as assessments from '../repositories/assessment.repository.js';

// docs/api/05-interviewer.md (C10, rule R8): only the assigned interviewer submits, only after
// the schedule is confirmed, and only once. The interview time is never compared with APP_TODAY.

const interviewNotFound = () =>
  new AppError(HTTP_STATUS.NOT_FOUND, 'INTERVIEW_NOT_FOUND', 'Interview not found.');

export function submitAssessment(interviewId, interviewerId, input) {
  return withTransaction(async (db) => {
    const interview = await assessments.findAssignedInterview(interviewId, interviewerId, db);
    if (!interview) throw interviewNotFound();

    if (interview.scheduleStatus !== 'confirmed') {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        'SCHEDULE_NOT_CONFIRMED',
        'Schedule is not confirmed.',
      );
    }

    const assessment = await assessments.insertAssessment(
      {
        id: `as-${interview.applicationId}`,
        interviewId: interview.interviewId,
        interviewerId,
        notes: input.notes,
        recommendation: input.recommendation ?? null,
      },
      db,
    );
    if (!assessment) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        'ASSESSMENT_ALREADY_SUBMITTED',
        'An assessment was already submitted.',
      );
    }
    return assessment;
  });
}
