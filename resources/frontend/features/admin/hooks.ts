import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiGetPage, apiSend, http } from '@/lib/api/client';
import { queryKeys } from '@/lib/query-keys';
import type { AuditLog } from '@/types/audit';
import type { Campaign, CreationParams, DashboardStats, PendingAction, Proof, RecordProofParams, StageParams } from '@/types/campaign';
import type { Organization } from '@/types/organization';
import type { User } from '@/types/user';
import type { Period, PlatformReport } from './reports/report';

/** Drop empty filters so the URL and the cache key stay clean. */
function clean(params: Record<string, string | number | undefined>) {
    return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== ''));
}

export function useAdminOrganizations(params: { status?: string; page?: number }) {
    const p = clean(params);
    return useQuery({ queryKey: queryKeys.admin.organizations(p), queryFn: () => apiGetPage<Organization>('admin/organizations', p), placeholderData: keepPreviousData });
}

export function useAdminOrganization(id: string) {
    return useQuery({ queryKey: queryKeys.admin.organization(id), queryFn: () => apiGet<Organization>(`admin/organizations/${id}`) });
}

export function useReviewOrganization(id: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (decision: { approve: true } | { approve: false; reason: string }) =>
            decision.approve ? apiSend<Organization>('post', `admin/organizations/${id}/approve`) : apiSend<Organization>('post', `admin/organizations/${id}/reject`, { reason: decision.reason }),
        onSuccess: (res) => {
            queryClient.setQueryData(queryKeys.admin.organization(id), (old: Organization | undefined) => (old ? { ...old, ...res.data, documents: old.documents, owner: old.owner } : res.data));
            void queryClient.invalidateQueries({ queryKey: ['admin', 'organizations'] });
            void queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] });
        },
    });
}

export function useAdminUsers(params: { q?: string; role?: string; status?: string; page?: number }) {
    const p = clean(params);
    return useQuery({ queryKey: queryKeys.admin.users(p), queryFn: () => apiGetPage<User>('admin/users', p), placeholderData: keepPreviousData });
}

export function useSuspendUser() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (args: { id: string; suspend: true; reason: string } | { id: string; suspend: false }) =>
            args.suspend ? apiSend<User>('post', `admin/users/${args.id}/suspend`, { reason: args.reason }) : apiSend<User>('post', `admin/users/${args.id}/unsuspend`),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
            void queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] });
        },
    });
}

export function useAuditLogs(params: { action?: string; from?: string; to?: string; page?: number }) {
    const p = clean(params);
    return useQuery({ queryKey: queryKeys.admin.auditLogs(p), queryFn: () => apiGetPage<AuditLog>('admin/audit-logs', p), placeholderData: keepPreviousData });
}

// --- Campaign review (F2b) -------------------------------------------------

export function useAdminCampaigns(params: { status?: string; page?: number }) {
    const p = clean(params);
    return useQuery({ queryKey: ['admin', 'campaigns', p], queryFn: () => apiGetPage<Campaign>('admin/campaigns', p), placeholderData: keepPreviousData });
}

export function useAdminCampaign(id: string) {
    return useQuery({ queryKey: ['admin', 'campaign', id], queryFn: () => apiGet<Campaign>(`admin/campaigns/${id}`) });
}

export function useRejectCampaign(id: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (reason: string) => apiSend<Campaign>('post', `admin/campaigns/${id}/reject`, { reason }),
        onSuccess: (res) => {
            queryClient.setQueryData(['admin', 'campaign', id], res.data);
            void queryClient.invalidateQueries({ queryKey: ['admin', 'campaigns'] });
        },
    });
}

/** Fixes the wei amounts at today's rate and returns the createCampaign() arguments (Q100). */
export function fetchCreationParams(id: string) {
    return apiGet<CreationParams>(`admin/campaigns/${id}/chain-params/create`);
}

export function confirmCreation(id: string, txHash: string) {
    return apiSend<Campaign>('post', `admin/campaigns/${id}/confirm-create`, { tx_hash: txHash });
}

// --- Proof review (F3) -------------------------------------------------------

export function useAdminProofs(params: { status?: string; page?: number }) {
    const p = clean(params);
    return useQuery({ queryKey: ['admin', 'proofs', p], queryFn: () => apiGetPage<Proof>('admin/proofs', p), placeholderData: keepPreviousData });
}

export function useAdminProof(id: string) {
    return useQuery({ queryKey: ['admin', 'proof', id], queryFn: () => apiGet<Proof>(`admin/proofs/${id}`) });
}

export function useRejectProof(id: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (reason: string) => apiSend<Proof>('post', `admin/proofs/${id}/reject`, { reason }),
        onSuccess: (res) => {
            queryClient.setQueryData(['admin', 'proof', id], res.data);
            void queryClient.invalidateQueries({ queryKey: ['admin', 'proofs'] });
        },
    });
}

export function fetchRecordProofParams(id: string) {
    return apiGet<RecordProofParams>(`admin/proofs/${id}/chain-params`);
}

export function confirmRecordProof(id: string, txHash: string) {
    return apiSend<Proof>('post', `admin/proofs/${id}/confirm`, { tx_hash: txHash });
}

// --- Releases, settlement, extensions, pending actions, dashboard (F4a) -----

export function fetchStageParams(campaignId: string, sequence: number) {
    return apiGet<StageParams>(`admin/campaigns/${campaignId}/stages/${sequence}/chain-params`);
}

export function confirmStage(campaignId: string, sequence: number, kind: 'release' | 'unfunded', txHash: string) {
    return apiSend('post', `admin/campaigns/${campaignId}/stages/${sequence}/${kind}/confirm`, { tx_hash: txHash });
}

export function confirmFinalize(campaignId: string, txHash: string) {
    return apiSend('post', `admin/campaigns/${campaignId}/finalize/confirm`, { tx_hash: txHash });
}

export function confirmExtension(campaignId: string, txHash: string) {
    return apiSend('post', `admin/campaigns/${campaignId}/extension/confirm`, { tx_hash: txHash });
}

export function useRejectExtension(campaignId: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (reason: string) => apiSend<null>('post', `admin/campaigns/${campaignId}/extension/reject`, { reason }),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['admin', 'campaign', campaignId] });
            void queryClient.invalidateQueries({ queryKey: ['admin', 'pending'] });
        },
    });
}

export function usePendingActions() {
    return useQuery({
        queryKey: ['admin', 'pending'],
        queryFn: async () => {
            const res = await http.get<{ data: PendingAction[]; meta: { counts: DashboardStats['pending'] } }>('admin/pending-actions');
            return { items: res.data.data, counts: res.data.meta.counts };
        },
        refetchInterval: 60_000,
    });
}

export function useDashboard() {
    return useQuery({ queryKey: ['admin', 'dashboard'], queryFn: () => apiGet<DashboardStats>('admin/dashboard'), refetchInterval: 60_000 });
}

/** Report for a period (FR-RP-01). Waits while the two dates do not make a valid period. */
export function useReport({ from, to }: Period, enabled: boolean) {
    return useQuery({ queryKey: ['admin', 'reports', from, to], queryFn: () => apiGet<PlatformReport>('admin/reports', { from, to }), enabled, placeholderData: keepPreviousData });
}

/** After any admin transaction: refresh everything that may have changed. */
export function useRefreshAdmin() {
    const queryClient = useQueryClient();
    return () => {
        void queryClient.invalidateQueries({ queryKey: ['admin'] });
        void queryClient.invalidateQueries({ queryKey: ['campaign'] });
        void queryClient.invalidateQueries({ queryKey: ['campaigns'] });
    };
}

// --- Cancel, restore, pause (F4b) ------------------------------------------------

export const CANCEL_CATEGORIES = [
    { value: 'fraud', label: 'Fraud or false information', note: 'The organisation loses its campaign-history points (D-72).' },
    { value: 'stage_late', label: 'A stage was more than 30 days late', note: '' },
    { value: 'organisation_request', label: 'Cancelled at the organisation’s request', note: '' },
    { value: 'other', label: 'Other reason', note: '' },
] as const;

export function confirmCancel(campaignId: string, body: { tx_hash: string; category: string; reason: string }) {
    return apiSend('post', `admin/campaigns/${campaignId}/cancel/confirm`, body);
}

export function useRestoreCampaign(campaignId: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: () => apiSend<Campaign>('post', `admin/campaigns/${campaignId}/restore`),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['admin'] });
        },
    });
}

export function confirmPause(paused: boolean, txHash: string) {
    return apiSend('post', `admin/contract/${paused ? 'pause' : 'unpause'}/confirm`, { tx_hash: txHash });
}
