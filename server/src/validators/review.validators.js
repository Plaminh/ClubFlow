import { z } from 'zod';

// docs/api/03-review-files.md (C7). Sort and status are closed lists, so an unknown sort field or
// status answers 400 INVALID_QUERY before any SQL is built (S1). An empty search means no search.
const id = z.string().min(1).max(64);

const filterQuery = {
  search: z
    .string()
    .trim()
    .max(100, 'Must be at most 100 characters.')
    .transform((value) => value || undefined)
    .optional(),
  positionId: id.optional(),
  status: z.enum(['pendingReview', 'shortlisted', 'rejected']).optional(),
  sort: z.enum(['newest', 'oldest']).default('newest'),
};

export const reviewListQuery = z.object({
  ...filterQuery,
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(5),
});

// The CSV uses the list filter; pagination fields are dropped as unknown fields.
export const reviewCsvQuery = z.object(filterQuery);

export const campaignParams = z.object({ campaignId: id });
export const applicationParams = z.object({ campaignId: id, applicationId: id });

export const privateNoteBody = z.object({
  note: z.string({ error: 'Note is required.' }).max(2000, 'Must be at most 2000 characters.'),
});

export const screeningDecisionBody = z.object({
  decision: z.enum(['shortlisted', 'rejected'], { error: 'Must be shortlisted or rejected.' }),
});
