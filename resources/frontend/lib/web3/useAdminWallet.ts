import { useMetaOptions } from '@/features/meta/hooks';
import { useWallet } from './useWallet';

/**
 * Q89 / D-79: admin signing buttons work only when MetaMask is on the admin
 * wallet (ADMIN_WALLET_ADDRESS from /meta/options) and the right network.
 */
export function useAdminWallet({ allowWhilePaused = false }: { allowWhilePaused?: boolean } = {}) {
    const wallet = useWallet();
    const { data: meta } = useMetaOptions();
    const adminWallet = meta?.chain.admin_wallet?.toLowerCase() ?? null;
    const chainId = meta?.chain.chain_id ?? null;
    const contract = meta?.chain.contract_address ?? null;

    const isAdminAccount = wallet.account !== null && adminWallet !== null && wallet.account === adminWallet;
    const onNetwork = chainId !== null && wallet.chainId === chainId;

    return { wallet, adminWallet, chainId, contract, isAdminAccount, onNetwork, ready: isAdminAccount && onNetwork && !!contract && (allowWhilePaused || !meta?.chain.paused), paused: !!meta?.chain.paused };
}
