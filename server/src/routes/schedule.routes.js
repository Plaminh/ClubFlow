import { Router } from 'express';
import * as controller from '../controllers/schedule.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  campaignParams,
  generateBody,
  rowEditBody,
  rowParams,
} from '../validators/schedule.validators.js';

// docs/api/04-scheduling.md (C8, C9), mounted at /campaigns. Executive only.
const executive = [authenticate, requireRole('executive')];

const router = Router();

router.get(
  '/:campaignId/schedule',
  executive,
  validate({ params: campaignParams }),
  asyncHandler(controller.getSchedule),
);
router.get(
  '/:campaignId/schedule.csv',
  executive,
  validate({ params: campaignParams }),
  asyncHandler(controller.exportScheduleCsv),
);
router.post(
  '/:campaignId/schedule/draft/generate',
  executive,
  validate({ params: campaignParams, body: generateBody }),
  asyncHandler(controller.generateDraft),
);
router.patch(
  '/:campaignId/schedule/draft/rows/:applicationId',
  executive,
  validate({ params: rowParams, body: rowEditBody }),
  asyncHandler(controller.editRow),
);
router.post(
  '/:campaignId/schedule/draft/save',
  executive,
  validate({ params: campaignParams }),
  asyncHandler(controller.saveDraft),
);
router.post(
  '/:campaignId/schedule/confirm',
  executive,
  validate({ params: campaignParams }),
  asyncHandler(controller.confirmSchedule),
);

export default router;
