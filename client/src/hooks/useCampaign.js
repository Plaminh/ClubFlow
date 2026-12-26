import { useCallback } from 'react';
import * as campaignService from '../services/campaignService.js';
import useServiceData from './useServiceData.js';

/** Loads `requestedId`, or the current campaign when no id is given. */
export default function useCampaign(requestedId) {
  const resource = useServiceData(
    async ({ signal }) =>
      campaignService.getCampaign(
        requestedId ?? (await campaignService.getCurrentCampaignId({ signal })),
        { signal },
      ),
    [requestedId],
  );
  // Actions go to the campaign on screen, even if another one is published meanwhile.
  const campaignId = resource.data?.campaign.id;
  return {
    ...resource,
    saveDraft: useCallback(
      (draft, options) => campaignService.saveDraft(campaignId, draft, options),
      [campaignId],
    ),
    publish: useCallback(
      (draft, options) => campaignService.publish(campaignId, draft, options),
      [campaignId],
    ),
    saveInterviewSetup: useCallback(
      (draft, options) => campaignService.saveInterviewSetup(campaignId, draft, options),
      [campaignId],
    ),
    createCampaign: useCallback(
      (draft, options) => campaignService.createCampaign(draft, options),
      [],
    ),
    closeApplications: useCallback(
      (options) => campaignService.closeApplications(campaignId, options),
      [campaignId],
    ),
    removePosition: useCallback(
      (positionId, options) => campaignService.removePosition(campaignId, positionId, options),
      [campaignId],
    ),
  };
}
