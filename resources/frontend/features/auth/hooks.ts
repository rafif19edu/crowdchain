import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/api/errors';
import { apiGet, apiSend } from '@/lib/api/client';
import { hardNavigate } from '@/lib/browser';
import { queryKeys } from '@/lib/query-keys';
import type { User } from '@/types/user';
import type { ForgotValues, LoginValues, RegisterValues } from './schemas';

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

/** Put a fresh user (from login, register, profile or wallet answers) into the cache. */
export function useSetMe() {
    const queryClient = useQueryClient();
    return (user: User | null) => queryClient.setQueryData(queryKeys.me, user);
}

export function useLogin() {
    const setMe = useSetMe();
    return useMutation({
        mutationFn: async (values: LoginValues) => (await apiSend<User>('post', 'auth/login', values)).data,
        onSuccess: setMe,
    });
}

export function useRegister() {
    const setMe = useSetMe();
    return useMutation({
        mutationFn: async (values: RegisterValues) => (await apiSend<User>('post', 'auth/register', values)).data,
        onSuccess: setMe,
    });
}

export function useForgotPassword() {
    return useMutation({ mutationFn: async (values: ForgotValues) => (await apiSend<null>('post', 'auth/forgot-password', values)).message });
}

export function useResetPassword() {
    return useMutation({
        mutationFn: async (values: { token: string; email: string; password: string; password_confirmation: string }) =>
            (await apiSend<null>('post', 'auth/reset-password', values)).message,
    });
}

export function useResendVerification() {
    return useMutation({ mutationFn: async () => (await apiSend<null>('post', 'auth/email/verification-notification')).message });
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

/** Only follow ?redirect= to a page of this site ("/x", never "//evil.com"). */
export function safeRedirect(value: string | null): string | null {
    if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return null;
    return value;
}
