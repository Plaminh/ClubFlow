import { z } from 'zod';

// docs/api/06-results-notifications.md (C11).
const id = z.string().min(1).max(64);

export const campaignParams = z.object({ campaignId: id });
export const applicationParams = z.object({ campaignId: id, applicationId: id });

export const finalResultBody = z.object({
  decision: z.enum(['pass', 'fail'], { error: 'Must be pass or fail.' }),
});
