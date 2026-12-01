import { z } from 'zod';

// docs/api/04-scheduling.md (C8).
const id = z.string().min(1).max(64);
const time = z
  .string({ error: 'Use HH:MM start and end times.' })
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM start and end times.');
const minutes = (value) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
const required = (missing, invalid) => ({
  error: (issue) => (issue.input === undefined || issue.input === null ? missing : invalid),
});

export const campaignParams = z.object({ campaignId: id });
export const rowParams = z.object({ campaignId: id, applicationId: id });

// The contract runs the 409 checks before the generate body is checked, so the route only keeps
// these three fields and schedule.service.js checks them with generateSettings after the 409s.
export const generateBody = z.object({
  interviewDate: z.unknown().optional(),
  interviewWindow: z.unknown().optional(),
  slotMinutes: z.unknown().optional(),
});

// Errors are keyed by the top-level field (interviewWindow, not interviewWindow.start).
export const generateSettings = z
  .object({
    interviewDate: z.iso.date(required('Interview date is required.', 'Use a YYYY-MM-DD date.')),
    interviewWindow: z
      .object(
        { start: time, end: time },
        required('A start and an end time are required.', 'Use HH:MM start and end times.'),
      )
      .refine(({ start, end }) => start < end, 'Start must be before end.'),
    slotMinutes: z.union(
      [z.literal(15), z.literal(20), z.literal(30)],
      required('Duration is required.', 'Must be 15, 20, or 30.'),
    ),
  })
  .refine(
    ({ interviewWindow, slotMinutes }) =>
      minutes(interviewWindow.end) - minutes(interviewWindow.start) >= slotMinutes,
    { path: ['interviewWindow'], message: 'The window must fit at least one interview.' },
  );

export const rowEditBody = z.object({
  start: z.iso.datetime({
    offset: true,
    error: 'Start must be a date and time with its offset.',
  }),
  interviewerId: z
    .string({ error: 'Choose an interviewer.' })
    .min(1, 'Choose an interviewer.')
    .max(64),
  roomId: z.string({ error: 'Choose a room.' }).min(1, 'Choose a room.').max(64),
});
