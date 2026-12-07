import { TxLink } from '@/components/common/TxLink';
import { DocumentList } from '@/features/organization/OrganizationDetails';
import { senToRm, toSen } from '@/features/my-campaigns/schema';
import { formatDate } from '@/lib/utils';
import type { Proof } from '@/types/campaign';
import { VerifyProof } from './VerifyProof';

/** Spent vs released in words (D-70). */
export function differenceText(proof: Proof): string {
    const d = toSen(proof.difference_myr.replace(/^-/, '')) ?? 0n;
    if (d === 0n) return 'Exactly the released amount';
    return proof.difference_myr.startsWith('-') ? `RM ${senToRm(d)} less than released` : `RM ${senToRm(d)} more than released (the organisation's own funds)`;
}

/** An approved proof as donors see it (FR-PP-07, FR-PP-08). */
export function ProofCard({ proof, label }: { proof: Proof; label: string }) {
    return (
        <article className="grid min-w-0 grid-cols-1 gap-4 rounded-xl border bg-background p-4">
            <header className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-semibold">{label}</h3>
                <span className="text-xs text-muted-foreground">Approved {formatDate(proof.reviewed_at)}</span>
            </header>
            <p className="text-sm whitespace-pre-line">{proof.description}</p>
            <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[160px_1fr]">
                <dt className="text-muted-foreground">Spent</dt>
                <dd className="font-medium">
                    RM {senToRm(toSen(proof.amount_spent_myr) ?? 0n)} · {differenceText(proof)}
                </dd>
                <dt className="text-muted-foreground">Proof hash (on-chain)</dt>
                <dd className="font-mono text-xs break-all">{proof.onchain_hash ?? proof.proof_hash}</dd>
                {proof.record_tx_hash && (
                    <>
                        <dt className="text-muted-foreground">Recorded in</dt>
                        <dd>
                            <TxLink hash={proof.record_tx_hash} />
                        </dd>
                    </>
                )}
            </dl>
            <DocumentList documents={proof.documents} />
            <VerifyProof proof={proof} />
        </article>
    );
}
