import { z } from 'zod';

// docs/api/05-interviewer.md (C10, T047): the optional campaignId of GET /api/me/interviews.
export const interviewListQuery = z.object({
  campaignId: z.string().trim().min(1, 'Must not be empty.').max(64).optional(),
});
