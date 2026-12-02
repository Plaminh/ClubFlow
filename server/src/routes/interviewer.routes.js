import { Router } from 'express';
import * as controller from '../controllers/assessment.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { assessmentBody, interviewParams } from '../validators/assessment.validators.js';

// docs/api/05-interviewer.md, C10. Mounted at /interviews. T047 adds the two GET routes to this
// file; the /me/interviews list belongs in its own router, not this one.
const interviewer = [authenticate, requireRole('interviewer')];

const router = Router();

router.post(
  '/:interviewId/assessment',
  interviewer,
  validate({ params: interviewParams, body: assessmentBody }),
  asyncHandler(controller.submitAssessment),
);

export default router;
