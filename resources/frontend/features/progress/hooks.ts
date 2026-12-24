import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiGetPage, apiSend } from '@/lib/api/client';
import type { Proof, ProgressUpdate } from '@/types/campaign';

/** Approved proofs shown to everyone (FR-PP-07). */
export function usePublicProofs(campaignId: string) {
    return useQuery({ queryKey: ['campaign', campaignId, 'proofs'], queryFn: () => apiGet<Proof[]>(`campaigns/${campaignId}/proofs`) });
}

export function usePublicUpdates(campaignId: string, page: number) {
    return useQuery({
        queryKey: ['campaign', campaignId, 'updates', page],
        queryFn: () => apiGetPage<ProgressUpdate>(`campaigns/${campaignId}/updates`, { page }),
        placeholderData: keepPreviousData,
    });
}

/** The fundraiser's own proofs, including pending and rejected ones. */
export function useMyProofs(campaignId: string) {
    return useQuery({ queryKey: ['my', 'campaign', campaignId, 'proofs'], queryFn: () => apiGet<Proof[]>(`my/campaigns/${campaignId}/proofs`) });
}

export function useSubmitProof(campaignId: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ sequence, body }: { sequence: number; body: FormData }) => apiSend<Proof>('post', `my/campaigns/${campaignId}/stages/${sequence}/proofs`, body),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['my', 'campaign', campaignId] });
        },
    });
}

export function usePostUpdate(campaignId: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (body: FormData) => apiSend<ProgressUpdate>('post', `my/campaigns/${campaignId}/updates`, body),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['campaign', campaignId, 'updates'] }),
    });
}

/** Project only: ask the admin to release the next milestone (FR-FR-03). */
export function useRequestRelease(campaignId: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (sequence: number) => apiSend('post', `my/campaigns/${campaignId}/stages/${sequence}/release-request`),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['my', 'campaign', campaignId] }),
    });
}

/** Project only: one 30-day extension, reviewed by the admin (FR-CC-15, D-24). */
export function useRequestExtension(campaignId: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ reason, days }: { reason: string; days: number }) => apiSend('post', `my/campaigns/${campaignId}/extension`, { reason, days }),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['my', 'campaign', campaignId] }),
    });
}
