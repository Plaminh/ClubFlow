import { HTTP_STATUS } from '../constants/httpStatus.js';
import * as resultService from '../services/result.service.js';

export async function getWorkspace(req, res) {
  res
    .status(HTTP_STATUS.OK)
    .json(await resultService.getWorkspace(req.validated.params.campaignId));
}

export async function getAssessment(req, res) {
  const { campaignId, applicationId } = req.validated.params;
  res.status(HTTP_STATUS.OK).json(await resultService.getAssessment(campaignId, applicationId));
}

export async function recordResult(req, res) {
  const { campaignId, applicationId } = req.validated.params;
  res
    .status(HTTP_STATUS.OK)
    .json(await resultService.recordResult(campaignId, applicationId, req.validated.body.decision));
}

export async function publishResults(req, res) {
  res
    .status(HTTP_STATUS.OK)
    .json(await resultService.publishResults(req.validated.params.campaignId));
}
