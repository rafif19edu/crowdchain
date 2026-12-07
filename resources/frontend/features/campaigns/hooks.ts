import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiGet, apiGetPage } from '@/lib/api/client';
import type { Campaign, Donation, PublicOrganization, TimelineEntry } from '@/types/campaign';

export interface CampaignFilters {
    q?: string;
    category?: string;
    institution?: string;
    type?: string;
    risk?: string;
    status?: string;
    organization?: string;
    sort?: string;
    page?: number;
    per_page?: number;
}

/** GET /campaigns — the API's filter[...] parameters (docs/15). */
export function toCampaignQuery(f: CampaignFilters): Record<string, string | number> {
    const query: Record<string, string | number> = {};
    if (f.q) query.q = f.q;
    for (const key of ['category', 'institution', 'type', 'risk', 'status', 'organization'] as const) {
        if (f[key]) query[`filter[${key}]`] = f[key]!;
    }
    if (f.sort) query.sort = f.sort;
    if (f.page && f.page > 1) query.page = f.page;
    if (f.per_page) query.per_page = f.per_page;
    return query;
}

export function useCampaigns(filters: CampaignFilters) {
    const query = toCampaignQuery(filters);
    return useQuery({ queryKey: ['campaigns', query], queryFn: () => apiGetPage<Campaign>('campaigns', query), placeholderData: keepPreviousData });
}

export function useCampaign(id: string) {
    return useQuery({ queryKey: ['campaign', id], queryFn: () => apiGet<Campaign>(`campaigns/${id}`) });
}

export function useTimeline(id: string, page: number) {
    return useQuery({ queryKey: ['campaign', id, 'timeline', page], queryFn: () => apiGetPage<TimelineEntry>(`campaigns/${id}/timeline`, { page }), placeholderData: keepPreviousData });
}

export function useCampaignDonations(id: string, page: number) {
    return useQuery({ queryKey: ['campaign', id, 'donations', page], queryFn: () => apiGetPage<Donation>(`campaigns/${id}/donations`, { page }), placeholderData: keepPreviousData });
}

export function usePublicOrganization(id: string) {
    return useQuery({ queryKey: ['organization', 'public', id], queryFn: () => apiGet<PublicOrganization>(`organizations/${id}`) });
}

/** A short-lived signed URL for a public image (Q101). Refreshed before its 5 minutes run out. */
export function useDocumentUrl(id: string | null | undefined) {
    return useQuery({
        queryKey: ['document-url', id],
        queryFn: () => apiGet<{ url: string }>(`documents/${id}/url`),
        enabled: !!id,
        staleTime: 4 * 60_000,
        gcTime: 4 * 60_000,
        retry: false,
    });
}
