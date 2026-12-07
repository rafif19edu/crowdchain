import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiSend, http } from '@/lib/api/client';
import type { PageMeta } from '@/types/api';

export interface AppNotification {
    id: string;
    data: Record<string, unknown> & { type: string };
    read_at: string | null;
    created_at: string;
}

interface NotificationPage {
    items: AppNotification[];
    meta: Omit<PageMeta, 'per_page'> & { unread_count: number };
}

/** Notifications with the unread count, refreshed every 60 seconds (Q120, D-112). */
export function useNotifications(page = 1, enabled = true) {
    return useQuery({
        queryKey: ['notifications', page],
        queryFn: async (): Promise<NotificationPage> => {
            const res = await http.get<{ data: AppNotification[]; meta: NotificationPage['meta'] }>('notifications', { params: { page } });
            return { items: res.data.data, meta: res.data.meta };
        },
        enabled,
        refetchInterval: 60_000,
        placeholderData: keepPreviousData,
    });
}

export function useMarkRead() {
    const queryClient = useQueryClient();
    const refresh = () => void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    const one = useMutation({ mutationFn: (id: string) => apiSend('post', `notifications/${id}/read`), onSuccess: refresh });
    const all = useMutation({ mutationFn: () => apiSend('post', 'notifications/read-all'), onSuccess: refresh });
    return { one, all };
}
