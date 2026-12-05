import { HTTP_STATUS } from '../constants/httpStatus.js';
import * as scheduleService from '../services/schedule.service.js';

export async function getSchedule(req, res) {
  res
    .status(HTTP_STATUS.OK)
    .json(await scheduleService.getSchedule(req.validated.params.campaignId));
}

export async function generateDraft(req, res) {
  const view = await scheduleService.generateDraft(
    req.validated.params.campaignId,
    req.validated.body,
  );
  res.status(HTTP_STATUS.OK).json(view);
}

export async function editRow(req, res) {
  const { campaignId, applicationId } = req.validated.params;
  res
    .status(HTTP_STATUS.OK)
    .json(await scheduleService.editRow(campaignId, applicationId, req.validated.body));
}

export async function saveDraft(req, res) {
  res.status(HTTP_STATUS.OK).json(await scheduleService.saveDraft(req.validated.params.campaignId));
}

export async function confirmSchedule(req, res) {
  res
    .status(HTTP_STATUS.OK)
    .json(await scheduleService.confirmSchedule(req.validated.params.campaignId));
}

export async function exportScheduleCsv(req, res) {
  const csv = await scheduleService.exportScheduleCsv(req.validated.params.campaignId);
  // Written by hand: res.attachment() drops the quotes the contract shows.
  res.set({
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="clubflow-schedule.csv"',
  });
  res.status(HTTP_STATUS.OK).send(csv);
}
