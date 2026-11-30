import { Router } from 'express';
import * as controller from '../controllers/application.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import { receiveApplicationCv } from '../middleware/applicationUpload.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validateApplicationInput } from '../validators/application.validators.js';

const router = Router();

router.post(
  '/',
  authenticate,
  requireRole('applicant'),
  receiveApplicationCv,
  validateApplicationInput,
  asyncHandler(controller.createApplication),
);

export default router;
