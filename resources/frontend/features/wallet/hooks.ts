import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiSend } from '@/lib/api/client';
import { queryKeys } from '@/lib/query-keys';

interface NonceResponse {
    nonce: string;
    message: string;
    expires_at: string;
}

/**
 * Link a wallet without gas (D-07): the server issues a single-use message,
 * MetaMask signs it, and the server checks the signature belongs to the address.
 */
export function useLinkWallet(sign: (message: string, account: string) => Promise<string>) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (address: string) => {
            const { data: nonce } = await apiSend<NonceResponse>('post', 'wallet/nonce');
            const signature = await sign(nonce.message, address);
            return apiSend('post', 'wallet/link', { address, signature, nonce: nonce.nonce });
        },
        onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.me }),
    });
}

export function useUnlinkWallet() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: () => apiSend('delete', 'wallet'),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.me }),
    });
}
