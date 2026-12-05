import { HTTP_STATUS } from '../constants/httpStatus.js';
import * as interviewService from '../services/interview.service.js';

// docs/api/05-interviewer.md (C10, T047): HTTP only; the service scopes and assembles the DTOs.
export async function listMyInterviews(req, res) {
  res
    .status(HTTP_STATUS.OK)
    .json(await interviewService.listMyInterviews(req.user.id, req.validated.query));
}

export async function getInterview(req, res) {
  res.status(HTTP_STATUS.OK).json(
    await interviewService.getInterview(
      req.validated.params.interviewId,
      // The interviewer is the verified token's user, never a request field.
      req.user.id,
    ),
  );
}
