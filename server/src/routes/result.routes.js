import { Router } from 'express';
import * as controller from '../controllers/result.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  applicationParams,
  campaignParams,
  finalResultBody,
} from '../validators/result.validators.js';

// docs/api/06-results-notifications.md (C11), mounted at /campaigns. Executive only.
const executive = [authenticate, requireRole('executive')];

const router = Router();

router.get(
  '/:campaignId/results',
  executive,
  validate({ params: campaignParams }),
  asyncHandler(controller.getWorkspace),
);
router.get(
  '/:campaignId/applications/:applicationId/assessment',
  executive,
  validate({ params: applicationParams }),
  asyncHandler(controller.getAssessment),
);
router.put(
  '/:campaignId/applications/:applicationId/final-result',
  executive,
  validate({ params: applicationParams, body: finalResultBody }),
  asyncHandler(controller.recordResult),
);
router.post(
  '/:campaignId/results/publish',
  executive,
  validate({ params: campaignParams }),
  asyncHandler(controller.publishResults),
);

export default router;
