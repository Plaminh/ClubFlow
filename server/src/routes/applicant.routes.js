import { Router } from 'express';
import * as controller from '../controllers/application.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { applicationListQuery } from '../validators/application.validators.js';

// docs/api/02-public-applicant.md, C6. Mounted at /me next to the profile router.
const router = Router();

router.get(
  '/applications',
  authenticate,
  requireRole('applicant'),
  validate({ query: applicationListQuery }),
  asyncHandler(controller.listMyApplications),
);

export default router;
