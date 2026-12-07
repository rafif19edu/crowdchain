import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { makeCampaign } from '@/test/fixtures';
import { renderRoute } from '@/test/render';
import { api, envelope, server } from '@/test/server';

const page = <T,>(rows: T[], total = rows.length) => HttpResponse.json({ data: rows, message: null, meta: { current_page: 1, per_page: 12, total, last_page: 1 } });

describe('Home (S01)', () => {
    it('shows featured active campaigns from the API', async () => {
        let query = '';
        server.use(
            http.get(api('campaigns'), ({ request }) => {
                query = new URL(request.url).search;
                return page([makeCampaign()]);
            }),
        );
        renderRoute('/');
        expect(await screen.findByRole('link', { name: 'New mattresses for Rumah Kasih' })).toHaveAttribute('href', '/campaigns/01JCAMPAIGN0000000000000000/new-mattresses-for-rumah-kasih');
        expect(decodeURIComponent(query)).toContain('filter[status]=active');
        expect(query).toContain('sort=most_funded');
    });

    it('says so when there are no active campaigns', async () => {
        renderRoute('/');
        expect(await screen.findByText('No active campaigns right now')).toBeInTheDocument();
    });
});

describe('Browse campaigns (S02)', () => {
    it('sends the filters and sort as API parameters and keeps them in the URL', async () => {
        const seen: URLSearchParams[] = [];
        server.use(
            http.get(api('campaigns'), ({ request }) => {
                seen.push(new URL(request.url).searchParams);
                return page([makeCampaign()]);
            }),
        );
        const { router } = renderRoute('/campaigns');
        await screen.findByText('New mattresses for Rumah Kasih');
        await userEvent.selectOptions(screen.getByLabelText('Category', { selector: '#d-category' }), 'education');
        await userEvent.selectOptions(screen.getByLabelText('Sort by'), 'ending_soon');
        await userEvent.type(screen.getByLabelText('Search campaigns or organisations'), 'kasih');

        await waitFor(() => expect(seen.at(-1)?.get('q')).toBe('kasih'));
        expect(seen.at(-1)?.get('filter[category]')).toBe('education');
        expect(seen.at(-1)?.get('sort')).toBe('ending_soon');
        expect(router.state.location.search).toContain('category=education');
    });

    it('offers to clear filters when nothing matches', async () => {
        server.use(http.get(api('campaigns'), () => page([])));
        renderRoute('/campaigns?risk=high');
        await userEvent.click(await screen.findByRole('button', { name: 'Clear filters' }));
        expect(screen.getByLabelText('Risk', { selector: '#d-risk' })).toHaveValue('');
    });

    it('shows the trust level and funding on each card', async () => {
        server.use(http.get(api('campaigns'), () => page([makeCampaign()])));
        renderRoute('/campaigns');
        expect(await screen.findByText('Trust 72 · Low risk')).toBeInTheDocument();
        expect(screen.getByText('≈ RM 1,080.00')).toBeInTheDocument();
        expect(screen.getByText(/20% of ≈ RM 5,400.00 goal/)).toBeInTheDocument();
    });
});

describe('Campaign detail (S03)', () => {
    const campaign = makeCampaign();

    it('shows the story, milestones, trust breakdown and organisation', async () => {
        server.use(http.get(api(`campaigns/${campaign.id}`), () => envelope(campaign)));
        renderRoute(`/campaigns/${campaign.id}`);
        expect(await screen.findByRole('heading', { level: 1, name: campaign.title })).toBeInTheDocument();
        expect(screen.getAllByRole('progressbar', { name: /Trust|Valid registration|Documents|Proof|Progress|Campaign history/ })).toHaveLength(5);
        expect(screen.getByRole('link', { name: 'Rumah Kasih Ipoh' })).toHaveAttribute('href', '/organizations/01JORG000000000000000000000');

        await userEvent.click(screen.getByRole('tab', { name: 'Milestones' }));
        expect(await screen.findByText('Buy new mattresses')).toBeInTheDocument();
        expect(screen.getByText('Bed frames')).toBeInTheDocument();
        // Stage numbers from the API start at 0; people see 1 and 2.
        const items = within(screen.getByRole('tabpanel')).getAllByRole('listitem');
        expect(items[0]).toHaveTextContent(/^1/);
        expect(items[1]).toHaveTextContent(/^2/);
    });

    it('adds the slug to the address', async () => {
        server.use(http.get(api(`campaigns/${campaign.id}`), () => envelope(campaign)));
        const { router } = renderRoute(`/campaigns/${campaign.id}`);
        await waitFor(() => expect(router.state.location.pathname).toBe(`/campaigns/${campaign.id}/${campaign.slug}`));
    });

    it('lists donations with anonymous donors hidden and links to the blockchain', async () => {
        server.use(
            http.get(api(`campaigns/${campaign.id}`), () => envelope(campaign)),
            http.get(api(`campaigns/${campaign.id}/donations`), () =>
                page([
                    { id: 'd1', donor_name: 'Anonymous', wallet_address: '0xabc', amount: { wei: '100000000000000000', eth: '0.1', myr_approx: '1080.00' }, tx_hash: `0x${'1'.repeat(64)}`, block_number: 9, confirmed_at: '2026-11-21T10:00:00+08:00' },
                ]),
            ),
        );
        renderRoute(`/campaigns/${campaign.id}`);
        await userEvent.click(await screen.findByRole('tab', { name: 'Donations' }));
        const panel = await screen.findByRole('tabpanel');
        expect(await within(panel).findByText('Anonymous')).toBeInTheDocument();
        expect(within(panel).getByRole('link', { name: /0x1111…1111/ })).toHaveAttribute('href', `https://sepolia.etherscan.io/tx/0x${'1'.repeat(64)}`);
    });

    it('shows the timeline', async () => {
        server.use(
            http.get(api(`campaigns/${campaign.id}`), () => envelope(campaign)),
            http.get(api(`campaigns/${campaign.id}/timeline`), () => page([{ type: 'created', at: '2026-11-20T10:00:00+08:00', title: 'Campaign approved and created on-chain', detail: 'Documents hash 0xdd', tx_hash: null }])),
        );
        renderRoute(`/campaigns/${campaign.id}`);
        await userEvent.click(await screen.findByRole('tab', { name: 'Timeline' }));
        expect(await screen.findByText('Campaign approved and created on-chain')).toBeInTheDocument();
    });

    it('explains a missing campaign', async () => {
        server.use(http.get(api('campaigns/nope'), () => HttpResponse.json({ message: 'Not found.', errors: null }, { status: 404 })));
        renderRoute('/campaigns/nope');
        expect(await screen.findByText('This campaign could not be shown')).toBeInTheDocument();
    });
});

describe('Organisation profile', () => {
    it('shows public details only', async () => {
        server.use(http.get(api('organizations/o1'), () => envelope(makeCampaign().organization)));
        renderRoute('/organizations/o1');
        expect(await screen.findByRole('heading', { name: 'Rumah Kasih Ipoh' })).toBeInTheDocument();
        expect(screen.getByText('Verified by the CrowdChain admin')).toBeInTheDocument();
        expect(screen.getByText('JKM-PRK-001')).toBeInTheDocument();
    });
});
