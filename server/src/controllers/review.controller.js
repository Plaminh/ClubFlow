import { HTTP_STATUS } from '../constants/httpStatus.js';
import * as reviewService from '../services/review.service.js';

export async function listApplications(req, res) {
  const page = await reviewService.listApplications(
    req.validated.params.campaignId,
    req.validated.query,
  );
  res.status(HTTP_STATUS.OK).json(page);
}

export async function exportApplicationsCsv(req, res) {
  const csv = await reviewService.exportApplicationsCsv(
    req.validated.params.campaignId,
    req.validated.query,
  );
  // Written by hand: res.attachment() drops the quotes the contract shows.
  res.set({
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="clubflow-applications.csv"',
  });
  res.status(HTTP_STATUS.OK).send(csv);
}

export async function getApplication(req, res) {
  const { campaignId, applicationId } = req.validated.params;
  res.status(HTTP_STATUS.OK).json(await reviewService.getApplication(campaignId, applicationId));
}

export async function savePrivateNote(req, res) {
  const { campaignId, applicationId } = req.validated.params;
  const saved = await reviewService.savePrivateNote(
    campaignId,
    applicationId,
    req.validated.body.note,
  );
  res.status(HTTP_STATUS.OK).json(saved);
}

export async function recordScreeningDecision(req, res) {
  const { campaignId, applicationId } = req.validated.params;
  const decided = await reviewService.recordScreeningDecision(
    campaignId,
    applicationId,
    req.validated.body.decision,
  );
  res.status(HTTP_STATUS.OK).json(decided);
}
