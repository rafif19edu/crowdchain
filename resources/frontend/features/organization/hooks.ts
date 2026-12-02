import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiSend } from '@/lib/api/client';
import { queryKeys } from '@/lib/query-keys';
import type { Organization } from '@/types/organization';

/** GET /organization — the fundraiser's own application, or null. */
export function useMyOrganization(enabled = true) {
    return useQuery({
        queryKey: queryKeys.myOrganization,
        queryFn: () => apiGet<Organization | null>('organization'),
        enabled,
    });
}

function useOrganizationMutation(url: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (body: FormData) => apiSend<Organization>('post', url, body),
        onSuccess: (res) => {
            queryClient.setQueryData(queryKeys.myOrganization, res.data);
            // organization_status on /auth/me changes too.
            void queryClient.invalidateQueries({ queryKey: queryKeys.me });
        },
    });
}

/** POST /organization (multipart): create, or edit and resubmit while pending/rejected. */
export function useSubmitOrganization() {
    return useOrganizationMutation('organization');
}

/** POST /organization/renewal (multipart): new expiry date + certificate (FR-UM-12). */
export function useRenewOrganization() {
    return useOrganizationMutation('organization/renewal');
}

/** Open a private document through a 5-minute signed link (NFR-SEC-06). */
export async function openDocument(id: string): Promise<void> {
    // Open the tab first, inside the click, so pop-up blockers allow it.
    const tab = window.open('', '_blank');
    try {
        const { url } = await apiGet<{ url: string }>(`documents/${id}/url`);
        if (tab) {
            tab.opener = null;
            tab.location.href = url;
        } else {
            window.location.href = url;
        }
    } catch (error) {
        tab?.close();
        throw error;
    }
}
