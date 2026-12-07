import { CheckCircle2, Loader2, ShieldCheck, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { apiGet } from '@/lib/api/client';
import { toApiError } from '@/lib/api/errors';
import { combinedProofHash, sha256Hex } from '@/lib/proofHash';
import { shortHash } from '@/lib/utils';
import { DOCUMENT_LABELS } from '@/types/organization';
import type { Proof } from '@/types/campaign';

const ORDER = ['proof_invoice', 'proof_transfer_slip', 'proof_exchange_statement'];

type Result = { files: { name: string; label: string; hash: string; matchesServer: boolean }[]; combined: string; matches: boolean };

/**
 * Q110: anyone can check a proof without trusting CrowdChain's server: the
 * browser downloads each file, hashes it, combines the hashes (D-69) and
 * compares the result with the hash recorded on the blockchain.
 */
export function VerifyProof({ proof }: { proof: Proof }) {
    const [state, setState] = useState<'idle' | 'running' | 'done' | 'error'>('idle');
    const [result, setResult] = useState<Result | null>(null);
    const [error, setError] = useState<string | null>(null);
    const onchain = proof.onchain_hash?.toLowerCase() ?? null;

    const run = async () => {
        setState('running');
        setError(null);
        try {
            const docs = [...proof.documents].filter((d) => ORDER.includes(d.type)).sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));
            const files = [];
            for (const doc of docs) {
                const { url } = await apiGet<{ url: string }>(`documents/${doc.id}/url`);
                const response = await fetch(url);
                if (!response.ok) throw new Error(`Could not download ${doc.original_name}.`);
                const hash = await sha256Hex(await response.arrayBuffer());
                files.push({ name: doc.original_name, label: DOCUMENT_LABELS[doc.type] ?? doc.type, hash, matchesServer: hash === doc.sha256.toLowerCase() });
            }
            const combined = await combinedProofHash(files.map((f) => f.hash));
            setResult({ files, combined, matches: onchain !== null && combined === onchain });
            setState('done');
        } catch (e) {
            setError(e instanceof Error && !('status' in e) ? e.message : toApiError(e).message);
            setState('error');
        }
    };

    return (
        <div className="grid min-w-0 grid-cols-1 gap-3">
            <Button variant="soft" size="sm" className="w-fit" onClick={() => void run()} disabled={state === 'running' || !onchain}>
                {state === 'running' ? <Loader2 className="animate-spin" aria-hidden /> : <ShieldCheck aria-hidden />}
                {state === 'running' ? 'Checking the files…' : 'Verify this proof'}
            </Button>
            {state === 'error' && error && (
                <p role="alert" className="text-sm text-destructive">
                    {error}
                </p>
            )}
            {state === 'done' && result && (
                <div role="status" className={`grid min-w-0 grid-cols-1 gap-2 rounded-xl border p-4 text-sm ${result.matches ? 'border-success/30 bg-success-soft' : 'border-destructive/30 bg-destructive-soft'}`}>
                    <p className={`flex items-center gap-2 font-semibold ${result.matches ? 'text-success' : 'text-destructive'}`}>
                        {result.matches ? <CheckCircle2 className="size-5" aria-hidden /> : <XCircle className="size-5" aria-hidden />}
                        {result.matches ? 'Matches the blockchain record' : 'Does NOT match the blockchain record'}
                    </p>
                    <ul className="grid gap-1">
                        {result.files.map((f) => (
                            <li key={f.name} className="break-all">
                                {f.label} ({f.name}): <code className="font-mono text-xs">{shortHash(f.hash, 10, 8)}</code>
                            </li>
                        ))}
                    </ul>
                    <p className="break-all">
                        Computed in your browser: <code className="font-mono text-xs">{result.combined}</code>
                    </p>
                    <p className="break-all">
                        Recorded on-chain: <code className="font-mono text-xs">{onchain}</code>
                    </p>
                </div>
            )}
        </div>
    );
}
