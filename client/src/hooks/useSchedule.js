import { useCallback } from 'react';
import * as campaignService from '../services/campaignService.js';
import * as scheduleService from '../services/scheduleService.js';
import useServiceData from './useServiceData.js';

/** The current campaign's schedule; actions go to the campaign on screen. */
export default function useSchedule() {
  const resource = useServiceData(async ({ signal }) => {
    const id = await campaignService.getCurrentCampaignId({ signal });
    const [schedule, campaignView] = await Promise.all([
      scheduleService.getSchedule({ signal }, id),
      campaignService.getCampaign(id, { signal }),
    ]);
    return { schedule, campaign: campaignView.campaign };
  }, []);
  const campaignId = resource.data?.campaign.id;
  return {
    ...resource,
    generateDraft: useCallback(
      (settings, options) => scheduleService.generateDraft(settings, options, campaignId),
      [campaignId],
    ),
    updateRow: useCallback(
      (applicationId, change, options) =>
        scheduleService.updateRow(applicationId, change, options, campaignId),
      [campaignId],
    ),
    saveDraft: useCallback(
      (options) => scheduleService.saveDraft(options, campaignId),
      [campaignId],
    ),
    confirm: useCallback((options) => scheduleService.confirm(options, campaignId), [campaignId]),
    exportTimetable: useCallback(
      (options) => scheduleService.exportTimetable(options, campaignId),
      [campaignId],
    ),
  };
}
