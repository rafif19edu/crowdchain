import { useQueries, useQuery } from '@tanstack/react-query';
import { apiGetPage } from '@/lib/api/client';
import type { Campaign, Donation } from '@/types/campaign';

/** Pages of public campaigns read to build the totals. Past this the totals are hidden, never shown partly. */
const STATS_MAX_PAGES = 4;
const STATS_PER_PAGE = 50;

export interface PlatformStats {
    /** Sum of every listed campaign's raised amount, in sen (RM × 100). */
    raisedSen: bigint;
    /** Sum of every listed campaign's released amount, in sen. */
    releasedSen: bigint;
    campaigns: number;
    active: number;
    organisations: number;
}

/** "1,080.50" or "1080.5" → 108050n. Exact, no floating point. */
export function myrToSen(value: string | null | undefined): bigint {
    if (!value) return 0n;
    const match = /^(\d+)(?:\.(\d{0,2})\d*)?$/.exec(value.replace(/,/g, '').trim());
    if (!match) return 0n;
    return BigInt(match[1]!) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'));
}

export function summarise(campaigns: Campaign[]): PlatformStats {
    let raisedSen = 0n;
    let releasedSen = 0n;
    const orgs = new Set<string>();
    let active = 0;
    for (const c of campaigns) {
        raisedSen += myrToSen(c.raised.myr_approx);
        releasedSen += myrToSen(c.released.myr_approx);
        if (c.organization) orgs.add(c.organization.id);
        if (c.status === 'active') active++;
    }
    return { raisedSen, releasedSen, campaigns: campaigns.length, active, organisations: orgs.size };
}

/**
 * Platform totals for the landing page, worked out from the public campaign list
 * (GET /campaigns lists active, funded, refunding, completed and cancelled
 * campaigns). There is no public stats endpoint, and nothing is made up: if the
 * list is longer than STATS_MAX_PAGES pages the hook returns null.
 */
export function usePlatformStats() {
    return useQuery({
        queryKey: ['home', 'platform-stats'],
        queryFn: async (): Promise<PlatformStats | null> => {
            const first = await apiGetPage<Campaign>('campaigns', { per_page: STATS_PER_PAGE });
            if (first.meta.last_page > STATS_MAX_PAGES) return null;
            const rest = await Promise.all(
                Array.from({ length: first.meta.last_page - 1 }, (_, i) => apiGetPage<Campaign>('campaigns', { per_page: STATS_PER_PAGE, page: i + 2 })),
            );
            return summarise([first, ...rest].flatMap((p) => p.data));
        },
        staleTime: 5 * 60_000,
    });
}

export interface ChainActivity extends Donation {
    campaignTitle: string;
}

/** The latest confirmed donation of each featured campaign, newest first (real on-chain transactions). */
export function useRecentChainActivity(campaigns: Campaign[] | undefined) {
    const list = campaigns ?? [];
    return useQueries({
        queries: list.map((c) => ({
            queryKey: ['campaign', c.id, 'donations', 1],
            queryFn: () => apiGetPage<Donation>(`campaigns/${c.id}/donations`, { page: 1 }),
            staleTime: 60_000,
        })),
        combine: (results) => {
            const items: ChainActivity[] = [];
            results.forEach((r, i) => {
                const latest = r.data?.data[0];
                if (latest) items.push({ ...latest, campaignTitle: list[i]!.title });
            });
            return items.sort((a, b) => b.confirmed_at.localeCompare(a.confirmed_at));
        },
    });
}
