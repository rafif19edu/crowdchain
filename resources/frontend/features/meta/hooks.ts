import { useQuery } from '@tanstack/react-query';
import { apiGet } from '@/lib/api/client';
import { queryKeys } from '@/lib/query-keys';
import type { EthMyrRate, MetaOptions } from '@/types/meta';

/** Enums, limits and chain settings for forms (GET /meta/options). */
export function useMetaOptions() {
    return useQuery({
        queryKey: queryKeys.meta,
        queryFn: () => apiGet<MetaOptions>('meta/options'),
        staleTime: 5 * 60_000,
    });
}

/** ETH → RM rate; the server caches CoinGecko for 10 minutes (D-26). */
export function useEthMyrRate() {
    return useQuery({
        queryKey: queryKeys.rate,
        queryFn: () => apiGet<EthMyrRate>('rates/eth-myr'),
        staleTime: 5 * 60_000,
    });
}
