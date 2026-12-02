import { z } from 'zod';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import AppError from '../errors/AppError.js';

const slotIds = z.preprocess(
  (value) => (Array.isArray(value) ? value : value === undefined ? [] : [value]),
  z
    .array(z.string().min(1))
    .min(1, 'Choose at least one availability slot.')
    .refine(
      (values) => new Set(values).size === values.length,
      'Availability slots must be unique.',
    ),
);

const applicationBody = z.object({
  campaignId: z.string().trim().min(1).max(64),
  positionId: z.string().trim().min(1).max(64),
  email: z.string().trim().email().max(254),
  faculty: z.string().trim().min(1).max(120),
  sop: z
    .string()
    .trim()
    .refine((value) => {
      const words = value ? value.split(/\s+/).filter(Boolean).length : 0;
      return words >= 1 && words <= 300;
    }, 'Must contain 1-300 words.'),
  slotIds,
});

// C6: the only documented query parameter; unknown parameters are dropped by zod.
export const applicationListQuery = z.object({
  campaignId: z.string().trim().min(1, 'Must not be empty.').max(64).optional(),
});

// T046 (docs/api/03-review-files.md): the id in the CV download path.
export const applicationIdParams = z.object({
  applicationId: z.string().min(1).max(64),
});

function issuesToFieldErrors(issues) {
  const errors = {};
  for (const issue of issues) {
    const key = issue.path.join('.') || '_';
    if (!(key in errors)) errors[key] = issue.message;
  }
  return errors;
}

export function validateApplicationInput(req, res, next) {
  const result = applicationBody.safeParse(req.body ?? {});
  const fieldErrors = result.success ? {} : issuesToFieldErrors(result.error.issues);
  if (!req.file) fieldErrors.cv ??= 'A PDF file is required.';
  else if (req.file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    fieldErrors.cv ??= 'The file must begin with the PDF signature.';
  }
  if (Object.keys(fieldErrors).length) {
    return next(
      new AppError(HTTP_STATUS.BAD_REQUEST, 'VALIDATION_ERROR', 'Some fields are invalid.', {
        fieldErrors,
      }),
    );
  }
  req.validated = { body: result.data };
  return next();
}
