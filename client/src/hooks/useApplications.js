import * as applicationService from '../services/applicationService.js';
import useServiceData from './useServiceData.js';

/** Nothing is requested until the page knows its campaign. */
export function useApplications(query, campaignId) {
  return useServiceData(
    async ({ signal }) => {
      const response = await applicationService.list(query, { signal }, campaignId);
      const { stats, positions, ...list } = response;
      return { list, stats, positions };
    },
    [query, campaignId],
    { enabled: Boolean(campaignId) },
  );
}

export function useApplicationDetail(applicationId, campaignId) {
  return useServiceData(
    ({ signal }) => applicationService.get(applicationId, { signal }, campaignId),
    [applicationId, campaignId],
    { enabled: Boolean(applicationId && campaignId) },
  );
}

export const applicationActions = {
  saveNote: (campaignId, id, note) => applicationService.saveNote(id, note, {}, campaignId),
  setScreening: (campaignId, id, decision) =>
    applicationService.setScreening(id, decision, {}, campaignId),
  exportCsv: (campaignId, query) => applicationService.exportCsv(query, {}, campaignId),
  downloadCv: applicationService.downloadCv,
};
