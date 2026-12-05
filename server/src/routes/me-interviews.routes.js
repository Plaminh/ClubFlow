import { Router } from 'express';
import * as controller from '../controllers/interview.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { interviewListQuery } from '../validators/interview.validators.js';

// docs/api/05-interviewer.md, C10. Mounted at /me next to the profile and applicant routers; the
// interview detail and assessment stay in interviewer.routes.js (mounted at /interviews).
const router = Router();

router.get(
  '/interviews',
  authenticate,
  requireRole('interviewer'),
  validate({ query: interviewListQuery }),
  asyncHandler(controller.listMyInterviews),
);

export default router;
