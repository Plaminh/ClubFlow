import { HTTP_STATUS } from '../constants/httpStatus.js';
import * as assessmentService from '../services/assessment.service.js';

export async function submitAssessment(req, res) {
  res.status(HTTP_STATUS.CREATED).json(
    await assessmentService.submitAssessment(
      req.validated.params.interviewId,
      // The interviewer is the verified token's user, never a request field.
      req.user.id,
      req.validated.body,
    ),
  );
}
