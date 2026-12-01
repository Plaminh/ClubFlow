import { Router } from 'express';
import * as controller from '../controllers/review.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  applicationParams,
  campaignParams,
  privateNoteBody,
  reviewCsvQuery,
  reviewListQuery,
  screeningDecisionBody,
} from '../validators/review.validators.js';

// docs/api/03-review-files.md (C7), mounted at /campaigns. Executive only.
const executive = [authenticate, requireRole('executive')];

const router = Router();

router.get(
  '/:campaignId/applications',
  executive,
  validate({ params: campaignParams, query: reviewListQuery }),
  asyncHandler(controller.listApplications),
);
router.get(
  '/:campaignId/applications.csv',
  executive,
  validate({ params: campaignParams, query: reviewCsvQuery }),
  asyncHandler(controller.exportApplicationsCsv),
);
router.get(
  '/:campaignId/applications/:applicationId',
  executive,
  validate({ params: applicationParams }),
  asyncHandler(controller.getApplication),
);
router.patch(
  '/:campaignId/applications/:applicationId/private-note',
  executive,
  validate({ params: applicationParams, body: privateNoteBody }),
  asyncHandler(controller.savePrivateNote),
);
router.post(
  '/:campaignId/applications/:applicationId/screening-decision',
  executive,
  validate({ params: applicationParams, body: screeningDecisionBody }),
  asyncHandler(controller.recordScreeningDecision),
);

export default router;
