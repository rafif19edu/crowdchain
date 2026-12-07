import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiGetPage, apiSend } from '@/lib/api/client';
import type { Campaign } from '@/types/campaign';
import type { DocumentInfo } from '@/types/organization';

const key = (id?: string) => (id ? (['my', 'campaign', id] as const) : (['my', 'campaigns'] as const));

export function useMyCampaigns(page = 1) {
    return useQuery({ queryKey: [...key(), page], queryFn: () => apiGetPage<Campaign>('my/campaigns', { page }), placeholderData: keepPreviousData });
}

export function useMyCampaign(id: string) {
    return useQuery({ queryKey: key(id), queryFn: () => apiGet<Campaign>(`my/campaigns/${id}`) });
}

/** Create a draft (POST) or update a draft/rejected campaign (PATCH) — Q98. */
export function useSaveDraft() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ id, body }: { id: string | null; body: unknown }) =>
            id ? apiSend<Campaign>('patch', `my/campaigns/${id}`, body) : apiSend<Campaign>('post', 'my/campaigns', body),
        onSuccess: (res) => {
            queryClient.setQueryData(key(res.data.id), res.data);
            void queryClient.invalidateQueries({ queryKey: key() });
        },
    });
}

/** Live campaigns: title and description only; each change is shown in the timeline. */
export function useEditLive(id: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (body: { title: string; description: string }) => apiSend<Campaign>('patch', `my/campaigns/${id}`, body),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: key(id) }),
    });
}

export function useCampaignFiles(id: string) {
    const queryClient = useQueryClient();
    const refresh = () => queryClient.invalidateQueries({ queryKey: key(id) });
    const upload = useMutation({
        mutationFn: ({ type, file }: { type: string; file: File }) => {
            const body = new FormData();
            body.append('type', type);
            body.append('file', file);
            return apiSend<DocumentInfo>('post', `my/campaigns/${id}/documents`, body);
        },
        onSuccess: refresh,
    });
    const remove = useMutation({
        mutationFn: (documentId: string) => apiSend<null>('delete', `my/campaigns/${id}/documents/${documentId}`),
        onSuccess: refresh,
    });
    return { upload, remove };
}

export function useSubmitCampaign(id: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: () => apiSend<Campaign>('post', `my/campaigns/${id}/submit`),
        onSuccess: (res) => {
            queryClient.setQueryData(key(id), res.data);
            void queryClient.invalidateQueries({ queryKey: key() });
        },
    });
}

export function useDeleteDraft(id: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: () => apiSend<null>('delete', `my/campaigns/${id}`),
        onSuccess: () => {
            queryClient.removeQueries({ queryKey: key(id) });
            void queryClient.invalidateQueries({ queryKey: key() });
        },
    });
}
