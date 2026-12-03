import { randomUUID } from 'node:crypto';
import { mkdir, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { withTransaction } from '../db/transaction.js';
import AppError from '../errors/AppError.js';
import * as applications from '../repositories/application.repository.js';
import * as campaigns from '../repositories/campaign.repository.js';

const campaignNotFound = () =>
  new AppError(HTTP_STATUS.NOT_FOUND, 'CAMPAIGN_NOT_FOUND', 'Campaign not found.');

// T046: unknown, unauthorized and missing-file all look the same, so the answer never reveals
// that an application exists (docs/api/README.md, Access Rule).
export const applicationNotFound = () =>
  new AppError(HTTP_STATUS.NOT_FOUND, 'APPLICATION_NOT_FOUND', 'Application not found.');

function campaignIsAccepting(campaign) {
  return (
    campaign.status === 'published' &&
    !campaign.applications_closed_at &&
    campaign.opens_on <= env.appToday &&
    env.appToday <= campaign.closes_on
  );
}

function availableSlots(campaign) {
  const ids = [];
  const firstHour = Number(campaign.window_start.slice(0, 2));
  const lastHour = Number(campaign.window_end.slice(0, 2));
  for (let hour = firstHour; hour < lastHour; hour += 1) {
    ids.push(`slot-${String(hour).padStart(2, '0')}00`);
  }
  return new Set(ids);
}

function safeOriginalName(name) {
  const filename = Array.from(path.win32.basename(path.basename(name)))
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join('')
    .trim();
  return (filename || 'cv.pdf').slice(0, 255);
}

function fieldError(field, message) {
  return new AppError(HTTP_STATUS.BAD_REQUEST, 'VALIDATION_ERROR', 'Some fields are invalid.', {
    fieldErrors: { [field]: message },
  });
}

// C6: an Applicant lists only their own applications. The identity is the token owner; the
// optional campaignId narrows the list and an unknown one is refused as an invalid query.
export async function listMyApplications(applicantId, { campaignId } = {}) {
  if (campaignId && !(await campaigns.findCampaign(campaignId))) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, 'INVALID_QUERY', 'Unknown campaignId.');
  }
  const rows = await applications.listByApplicant(applicantId, campaignId ?? null);
  return rows.map(applications.toMyApplicationDto);
}

export async function getApplicationCv(applicationId, user) {
  const cv = await applications.findCvForDownload(applicationId, user);
  if (!cv) throw applicationNotFound();

  const uploadDirectory = path.resolve(env.uploadDir);
  const filePath = path.resolve(uploadDirectory, cv.cv_storage_name);
  if (!filePath.startsWith(uploadDirectory + path.sep)) throw applicationNotFound();

  try {
    const info = await stat(filePath);
    if (!info.isFile()) throw applicationNotFound();
  } catch {
    throw applicationNotFound();
  }

  return { filePath, fileName: cv.cv_file_name };
}

export async function createApplication(applicantId, input, file) {
  const storageName = `${randomUUID()}.pdf`;
  const uploadDirectory = path.resolve(env.uploadDir);
  const storagePath = path.join(uploadDirectory, storageName);
  await mkdir(uploadDirectory, { recursive: true });
  await writeFile(storagePath, file.buffer, { flag: 'wx', mode: 0o600 });

  try {
    return await withTransaction(async (db) => {
      const campaign = await applications.lockCampaign(input.campaignId, db);
      if (!campaign) throw campaignNotFound();
      if (!campaignIsAccepting(campaign)) {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          'APPLICATIONS_CLOSED',
          'This campaign is not accepting applications.',
        );
      }

      const position = await applications.findPosition(input.campaignId, input.positionId, db);
      if (!position) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, 'POSITION_NOT_FOUND', 'Position not found.');
      }

      const applicantProfile = await applications.findApplicantProfile(applicantId, db);
      if (!applicantProfile) {
        throw new AppError(HTTP_STATUS.UNAUTHORIZED, 'INVALID_TOKEN', 'Please sign in again.');
      }

      const existingApplicationId = await applications.findDuplicate(
        input.campaignId,
        applicantId,
        input.positionId,
        db,
      );
      if (existingApplicationId) {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          'DUPLICATE_APPLICATION',
          'You have already applied for this position.',
          { details: { existingApplicationId } },
        );
      }

      const validSlots = availableSlots(campaign);
      if (input.slotIds.some((slotId) => !validSlots.has(slotId))) {
        throw fieldError('slotIds', 'Choose only availability slots offered by this campaign.');
      }

      const id = await applications.nextApplicationId(db);
      await applications.insertApplication(
        {
          id,
          campaignId: input.campaignId,
          applicantId,
          positionId: input.positionId,
          studentName: applicantProfile.display_name,
          studentId: applicantProfile.student_id,
          email: input.email,
          faculty: input.faculty,
          year: applicantProfile.year,
          sop: input.sop,
          cvStorageName: storageName,
          cvFileName: safeOriginalName(file.originalname),
          cvSizeBytes: file.size,
          slotIds: input.slotIds,
        },
        db,
      );
      return applications.toApplicantDto(await applications.findById(id, db));
    });
  } catch (error) {
    await unlink(storagePath).catch(() => {});
    throw error;
  }
}
