import { Router } from 'express';
import * as controller from '../controllers/assessment.controller.js';
import * as interviewController from '../controllers/interview.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { assessmentBody, interviewParams } from '../validators/assessment.validators.js';

// docs/api/05-interviewer.md, C10. Mounted at /interviews; the /me/interviews list lives in
// me-interviews.routes.js. The detail and the assessment are both assignment-scoped.
const interviewer = [authenticate, requireRole('interviewer')];

const router = Router();

router.get(
  '/:interviewId',
  interviewer,
  validate({ params: interviewParams }),
  asyncHandler(interviewController.getInterview),
);

router.post(
  '/:interviewId/assessment',
  interviewer,
  validate({ params: interviewParams, body: assessmentBody }),
  asyncHandler(controller.submitAssessment),
);

export default router;
