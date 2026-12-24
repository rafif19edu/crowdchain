import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { apiSend } from '@/lib/api/client';
import { toApiError } from '@/lib/api/errors';
import { WalletError } from '@/lib/web3/errors';
import { sendDonation, waitForReceipt } from '@/lib/web3/escrow';

export type DonateState =
    | { step: 'amount' }
    | { step: 'sign' }
    | { step: 'pending'; hash: string }
    | { step: 'success'; hash: string; blockNumber: number; donationId: string | null }
    /** On-chain but the API confirm failed: chain:sync records it within 10 minutes (Q99). */
    | { step: 'recorded-later'; hash: string; reason: string }
    | { step: 'error'; message: string };

interface DonateArgs {
    contractAddress: string;
    campaignUlid: string;
    onchainId: number;
    wei: string;
    anonymous: boolean;
}

/**
 * S04 donate flow: MetaMask donate() → wait for 1 block → POST confirm.
 * The page can be closed once the hash is known; the sync job records it.
 */
export function useDonate() {
    const queryClient = useQueryClient();
    const [state, setState] = useState<DonateState>({ step: 'amount' });

    const donate = useCallback(
        async ({ contractAddress, campaignUlid, onchainId, wei, anonymous }: DonateArgs) => {
            setState({ step: 'sign' });
            let hash: string;
            try {
                const tx = await sendDonation(contractAddress, onchainId, wei);
                hash = tx.hash;
                setState({ step: 'pending', hash });
                const receipt = await waitForReceipt(tx);
                try {
                    const res = await apiSend<{ id: string }>('post', `campaigns/${campaignUlid}/donations/confirm`, { tx_hash: receipt.hash, is_anonymous: anonymous });
                    setState({ step: 'success', hash: receipt.hash, blockNumber: receipt.blockNumber, donationId: res.data?.id ?? null });
                } catch (error) {
                    setState({ step: 'recorded-later', hash: receipt.hash, reason: toApiError(error).message });
                }
                void queryClient.invalidateQueries({ queryKey: ['campaign', campaignUlid] });
                void queryClient.invalidateQueries({ queryKey: ['campaigns'] });
                void queryClient.invalidateQueries({ queryKey: ['my', 'donations'] });
            } catch (error) {
                setState({ step: 'error', message: error instanceof WalletError ? error.message : toApiError(error).message });
            }
        },
        [queryClient],
    );

    const reset = useCallback(() => setState({ step: 'amount' }), []);

    return { state, donate, reset };
}
