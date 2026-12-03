import { Router } from 'express';
import * as controller from '../controllers/application.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import { receiveApplicationCv } from '../middleware/applicationUpload.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  applicationIdParams,
  validateApplicationInput,
} from '../validators/application.validators.js';

const router = Router();

router.post(
  '/',
  authenticate,
  requireRole('applicant'),
  receiveApplicationCv,
  validateApplicationInput,
  asyncHandler(controller.createApplication),
);

// T046: every role may ask, and the service answers 404 unless the token owner is the applicant,
// the Executive, or the assigned interviewer of a confirmed schedule.
router.get(
  '/:applicationId/cv',
  authenticate,
  validate({ params: applicationIdParams }),
  asyncHandler(controller.downloadApplicationCv),
);

export default router;
