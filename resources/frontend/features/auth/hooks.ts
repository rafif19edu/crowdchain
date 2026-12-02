import { useMutation, useQuery } from '@tanstack/react-query';
import { ApiError } from '@/lib/api/errors';
import { apiGet, apiSend } from '@/lib/api/client';
import { hardNavigate } from '@/lib/browser';
import { queryKeys } from '@/lib/query-keys';
import type { User } from '@/types/user';

/**
 * The logged-in user, or null for a guest. A 401 from /auth/me is the normal
 * "not logged in" answer, so it becomes null instead of an error.
 */
export function useMe() {
    return useQuery({
        queryKey: queryKeys.me,
        queryFn: async (): Promise<User | null> => {
            try {
                return await apiGet<User>('auth/me');
            } catch (error) {
                if (error instanceof ApiError && error.isUnauthenticated) return null;
                throw error;
            }
        },
        staleTime: 60_000,
    });
}

/**
 * POST /auth/logout, then a full page load to the home page. Reloading (instead
 * of clearing the cache in place) clears every query of the previous user and
 * avoids the dashboard guards reacting to a half-logged-out state.
 */
export function useLogout() {
    return useMutation({
        mutationFn: () => apiSend<null>('post', 'auth/logout'),
        onSuccess: () => hardNavigate('/'),
    });
}
