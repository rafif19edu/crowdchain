import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/api/errors';
import { apiGet, apiSend } from '@/lib/api/client';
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
 * POST /auth/logout. The caller moves to a public page first and then calls
 * clearSession(), so the dashboard guards never see a half-logged-out user.
 */
export function useLogout() {
    const queryClient = useQueryClient();
    const mutation = useMutation({ mutationFn: () => apiSend<null>('post', 'auth/logout') });

    const clearSession = () => {
        queryClient.setQueryData(queryKeys.me, null);
        // Everything else cached belonged to the previous user.
        queryClient.removeQueries({ predicate: (q) => !['auth', 'meta', 'rates'].includes(String(q.queryKey[0])) });
    };

    return { ...mutation, clearSession };
}
