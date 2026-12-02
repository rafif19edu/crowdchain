import { ExternalLink } from 'lucide-react';
import { useMetaOptions } from '@/features/meta/hooks';
import { cn, shortHash } from '@/lib/utils';

const LOCAL_CHAIN_ID = 31337;

interface TxLinkProps {
    hash: string;
    /** "tx" for a transaction hash, "address" for a wallet or contract. */
    kind?: 'tx' | 'address';
    className?: string;
}

/**
 * Shortened hash + external-link icon to the block explorer (Sepolia Etherscan).
 * On the local Hardhat chain there is no explorer, so the hash is shown as text.
 */
export function TxLink({ hash, kind = 'tx', className }: TxLinkProps) {
    const { data: meta } = useMetaOptions();
    const label = shortHash(hash);

    if (!meta || meta.chain.chain_id === LOCAL_CHAIN_ID) {
        return (
            <code title={hash} className={cn('font-mono text-sm', className)}>
                {label}
            </code>
        );
    }

    const href = `${meta.chain.explorer_url.replace(/\/$/, '')}/${kind}/${hash}`;

    return (
        <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            title={hash}
            className={cn('inline-flex items-center gap-1 font-mono text-sm text-primary hover:underline', className)}
        >
            {label}
            <ExternalLink className="size-3.5" aria-hidden />
            <span className="sr-only">(opens Etherscan in a new tab)</span>
        </a>
    );
}
