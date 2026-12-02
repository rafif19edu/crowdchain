import { PauseCircle } from 'lucide-react';
import { useMetaOptions } from '@/features/meta/hooks';

/** Shown everywhere while the admin has paused the escrow contract (FR-FR-09, emergency stop). */
export function PausedBanner() {
    const { data } = useMetaOptions();
    if (!data?.chain.paused) return null;

    return (
        <div role="status" className="flex items-center justify-center gap-2 bg-warning-soft px-4 py-2 text-center text-sm font-medium text-warning">
            <PauseCircle className="size-4 shrink-0" aria-hidden />
            Blockchain actions are paused by the CrowdChain admin. Donations, releases and refunds are temporarily unavailable.
        </div>
    );
}
