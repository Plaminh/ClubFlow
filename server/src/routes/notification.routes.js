import { Router } from 'express';
import * as controller from '../controllers/notification.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { notificationListQuery } from '../validators/notification.validators.js';

// docs/api/06-results-notifications.md, T049. Mounted at /me next to the profile and applicant
// routers. T056's publication creates the rows; these are the Applicant's read and mark-all-read.
const router = Router();

router.get(
  '/notifications',
  authenticate,
  requireRole('applicant'),
  validate({ query: notificationListQuery }),
  asyncHandler(controller.listMine),
);

router.patch(
  '/notifications',
  authenticate,
  requireRole('applicant'),
  asyncHandler(controller.markAllRead),
);

export default router;
