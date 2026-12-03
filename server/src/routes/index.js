import { Router } from 'express';
import campaignRouter from './campaign.routes.js';
import healthRouter from './health.routes.js';
import authRouter from './auth.routes.js';
import profileRouter from './profile.routes.js';
import applicationRouter from './application.routes.js';
import applicantRouter from './applicant.routes.js';
import meInterviewsRouter from './me-interviews.routes.js';
import interviewerRouter from './interviewer.routes.js';
import notificationRouter from './notification.routes.js';
import reviewRouter from './review.routes.js';
import resultRouter from './result.routes.js';
import scheduleRouter from './schedule.routes.js';

// Mounts one router per screen area and nothing else: no endpoint, check or SQL lives here.
// Each owner adds their own file and one line below (specs/003-pa4-express-server/tasks.md):
//   Nguyệt: auth.routes.js, application.routes.js, applicant.routes.js, interviewer.routes.js, notification.routes.js
//   Hoàng:  campaign.routes.js, review.routes.js, schedule.routes.js, result.routes.js
// Inside a router, protect endpoints with authenticate and requireRole
// (middleware/auth.middleware.js) and check input with validate() (middleware/validate.middleware.js).
const router = Router();

router.use('/health', healthRouter);
// Mount routers with static /campaigns paths (GET /campaigns/current) above this line:
// GET /campaigns/:campaignId would otherwise answer them with 401.
router.use('/campaigns', campaignRouter);
router.use('/campaigns', reviewRouter);
router.use('/campaigns', scheduleRouter);
router.use('/campaigns', resultRouter);
router.use('/auth', authRouter);
router.use('/me', profileRouter);
router.use('/me', applicantRouter);
router.use('/me', meInterviewsRouter);
router.use('/me', notificationRouter);
router.use('/applications', applicationRouter);
router.use('/interviews', interviewerRouter);

export default router;
