/** Networks the app can ask MetaMask to switch to or add. */
export interface NetworkInfo {
    chainId: number;
    name: string;
    rpcUrls: string[];
    blockExplorerUrls?: string[];
}

export const NETWORKS: Record<number, NetworkInfo> = {
    11155111: {
        chainId: 11155111,
        name: 'Sepolia',
        rpcUrls: ['https://rpc.sepolia.org'],
        blockExplorerUrls: ['https://sepolia.etherscan.io'],
    },
    // Local development node (D-65): `npx hardhat node` in contracts/.
    31337: {
        chainId: 31337,
        name: 'Hardhat Local',
        rpcUrls: ['http://127.0.0.1:8545'],
    },
};

export function networkName(chainId: number | null | undefined): string {
    if (chainId == null) return 'Unknown network';
    return NETWORKS[chainId]?.name ?? `Chain ${chainId}`;
}

export function toHexChainId(chainId: number): string {
    return `0x${chainId.toString(16)}`;
}

/** wallet_addEthereumChain parameters (EIP-3085). */
export function addChainParams(chainId: number) {
    const net = NETWORKS[chainId];
    if (!net) throw new Error(`Unknown network ${chainId}.`);
    return {
        chainId: toHexChainId(chainId),
        chainName: net.name,
        nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
        rpcUrls: net.rpcUrls,
        ...(net.blockExplorerUrls ? { blockExplorerUrls: net.blockExplorerUrls } : {}),
    };
}

/** "the Ethereum Sepolia test network" — for footers and notes that say no real money is involved. */
export function networkDescription(chainId: number | null | undefined): string {
    if (chainId === 11155111) return 'the Ethereum Sepolia test network';
    if (chainId === 31337) return 'a local Ethereum test network (Hardhat)';
    return chainId == null ? 'an Ethereum test network' : `Ethereum network ${networkName(chainId)}`;
}
