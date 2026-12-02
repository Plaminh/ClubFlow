import { z } from 'zod';

// docs/api/05-interviewer.md (C10): the one assessment of an assigned interview.
const id = z.string().min(1).max(64);

export const interviewParams = z.object({ interviewId: id });

// notes are trimmed before the length checks, so surrounding spaces neither count nor are stored.
export const assessmentBody = z.object({
  notes: z
    .string({ error: 'Notes are required.' })
    .trim()
    .min(1, 'Notes are required.')
    .max(2000, 'Notes must be 2000 characters or fewer.'),
  recommendation: z
    .enum(['pass', 'fail'], { error: 'Recommendation must be pass or fail.' })
    .nullable()
    .optional(),
});
