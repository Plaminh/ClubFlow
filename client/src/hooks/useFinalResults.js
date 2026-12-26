import * as resultService from '../services/resultService.js';
import useServiceData from './useServiceData.js';

/** Final Results tab rows (GET /api/campaigns/{id}/results joined with the confirmed schedule). */
export function useFinalResults(campaignId) {
  return useServiceData((options) => resultService.list(options, campaignId), [campaignId], {
    enabled: Boolean(campaignId),
  });
}

/** Submitted assessment for one application (`null` if none or nothing selected). */
export function useAssessment(campaignId, applicationId, enabled) {
  return useServiceData(
    (options) => resultService.getAssessment(applicationId, options, campaignId),
    [campaignId, applicationId],
    {
      enabled: Boolean(campaignId && applicationId && enabled),
    },
  );
}

export const resultActions = {
  record: (campaignId, applicationId, decision) =>
    resultService.record(applicationId, decision, {}, campaignId),
  publishRecorded: (campaignId) => resultService.publishRecorded({}, campaignId),
};
