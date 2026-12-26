/*
 * Every screen works on the campaign GET /api/campaigns/current returns, not on the seed
 * campaign's id: a campaign published in the app can be taken through to its results.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { getMockApiState, setMockApiCampaignId, setMockApiScenario } from '../helpers/mockApi.js';
import { EXECUTIVE, renderApp } from '../helpers/renderApp.jsx';

const PUBLISHED_ID = 'cmp-2027-hk1';
const SEED_ID = 'cmp-2026-hk1';

function open(path, scenarioId, accountId) {
  setMockApiScenario(scenarioId);
  setMockApiCampaignId(PUBLISHED_ID);
  // No scenarioId here: renderApp would reset the campaign id set above.
  renderApp(path, { accountId });
}

const requests = () =>
  fetch.mock.calls.map(([url, init]) => ({
    url: String(url),
    method: init?.method ?? 'GET',
    body: init?.body,
  }));
const sent = (method, path) =>
  requests().filter((request) => request.method === method && request.url.startsWith(path));

function expectNoSeedCampaign() {
  expect(requests().filter(({ url }) => url.includes(SEED_ID))).toEqual([]);
}

describe('the published campaign on every screen', () => {
  it('Campaign Management opens and saves it', async () => {
    open('/executive/campaign', 'accepting', EXECUTIVE);

    fireEvent.click(await screen.findByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() =>
      expect(sent('PATCH', `/api/campaigns/${PUBLISHED_ID}`).length).toBeGreaterThan(0),
    );
    expectNoSeedCampaign();
  });

  it('CV Screening lists, opens and decides its applications', async () => {
    open('/executive/review', 'screening', EXECUTIVE);

    const pending = getMockApiState().applications.find(
      (item) => item.screeningStatus === 'pendingReview',
    );
    fireEvent.change(await screen.findByRole('searchbox'), { target: { value: pending.id } });
    await waitFor(() =>
      expect(sent('GET', `/api/campaigns/${PUBLISHED_ID}/applications?search=`)).toHaveLength(1),
    );
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(pending.id, 'u') }));
    fireEvent.click(await screen.findByRole('button', { name: 'Shortlist Candidate' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Shortlist Candidate' }));

    await waitFor(() =>
      expect(
        sent(
          'POST',
          `/api/campaigns/${PUBLISHED_ID}/applications/${pending.id}/screening-decision`,
        ),
      ).toHaveLength(1),
    );
    expectNoSeedCampaign();
  });

  it('Interview Scheduling generates its draft', async () => {
    open('/executive/scheduling', 'screening', EXECUTIVE);

    fireEvent.click(await screen.findByRole('button', { name: 'Tạo lại lịch nháp' }));
    const dialog = await screen.findByRole('dialog', { name: 'Tạo lại lịch nháp?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thay thế lịch nháp' }));

    expect(await screen.findByText('Đã tạo lịch nháp')).toBeInTheDocument();
    expect(sent('POST', `/api/campaigns/${PUBLISHED_ID}/schedule/draft/generate`)).toHaveLength(1);
    expectNoSeedCampaign();
  });

  it('Final Results publishes its results', async () => {
    open('/executive/review?tab=results', 'confirmed', EXECUTIVE);

    fireEvent.click(await screen.findByRole('button', { name: /Publish Results/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Công bố kết quả?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Publish Results' }));

    await waitFor(() =>
      expect(sent('POST', `/api/campaigns/${PUBLISHED_ID}/results/publish`)).toHaveLength(1),
    );
    expectNoSeedCampaign();
  });

  it('the Applicant Portal submits to it and lists the applications of every campaign', async () => {
    open('/?tab=apply', 'accepting', 'ap-haidang');

    const position = await screen.findByLabelText('Vị trí ứng tuyển');
    const option = within(position).getByRole('option', { name: 'User Experience Design' });
    fireEvent.change(position, { target: { value: option.value } });
    fireEvent.change(screen.getByLabelText('CV (PDF, tối đa 5 MB)'), {
      target: { files: [new File(['%PDF-1.4'], 'cv.pdf', { type: 'application/pdf' })] },
    });
    fireEvent.change(screen.getByLabelText('Bài trình bày nguyện vọng (Statement of Purpose)'), {
      target: { value: 'Em muốn tham gia câu lạc bộ.' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: '09:00–10:00' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit Application' }));

    await waitFor(() => expect(sent('POST', '/api/applications')).toHaveLength(1));
    expect(sent('POST', '/api/applications')[0].body.getAll('campaignId')).toEqual([PUBLISHED_ID]);
    expect(sent('GET', '/api/me/applications')[0].url).toBe('/api/me/applications');
    expectNoSeedCampaign();
  });

  it('the Interviewer Workspace lets the server choose it', async () => {
    open('/interviewer', 'confirmed', 'iv-giahuy');

    await waitFor(() => expect(sent('GET', '/api/me/interviews').length).toBeGreaterThan(0));
    expectNoSeedCampaign();
  });
});
