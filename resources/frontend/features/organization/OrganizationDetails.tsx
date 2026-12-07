import type * as React from 'react';
import { ExternalLink, FileText } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { formatBytes } from '@/components/common/FileUpload';
import { Button } from '@/components/ui/button';
import { toApiError } from '@/lib/api/errors';
import { formatDate, shortHash } from '@/lib/utils';
import { AUTHORITY_LABELS, DOCUMENT_LABELS, type DocumentInfo, INSTITUTION_LABELS, type Organization } from '@/types/organization';
import { openDocument } from './hooks';

/** Private documents with a signed "Open" link and their SHA-256 fingerprint. */
export function DocumentList({ documents }: { documents: DocumentInfo[] }) {
    const [opening, setOpening] = useState<string | null>(null);

    if (documents.length === 0) return <p className="text-sm text-muted-foreground">No documents.</p>;

    return (
        <ul className="grid min-w-0 grid-cols-1 gap-2">
            {documents.map((doc) => (
                <li key={doc.id} className="flex flex-wrap items-center gap-3 rounded-md border bg-background px-3 py-2 text-sm">
                    <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="min-w-0 flex-1">
                        <span className="block font-medium">{DOCUMENT_LABELS[doc.type] ?? doc.type}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                            {doc.original_name} · {formatBytes(doc.size_bytes)} ·{' '}
                            <span title={doc.sha256} className="font-mono">
                                SHA-256 {shortHash(doc.sha256, 8, 6)}
                            </span>
                        </span>
                    </span>
                    <Button
                        variant="outline"
                        size="sm"
                        disabled={opening === doc.id}
                        aria-label={`Open ${DOCUMENT_LABELS[doc.type] ?? doc.type}: ${doc.original_name}`}
                        onClick={() => {
                            setOpening(doc.id);
                            openDocument(doc.id)
                                .catch((e: unknown) => toast.error(toApiError(e).message))
                                .finally(() => setOpening(null));
                        }}
                    >
                        <ExternalLink aria-hidden />
                        Open
                    </Button>
                </li>
            ))}
        </ul>
    );
}

function Section({ title, rows }: { title: string; rows: [string, React.ReactNode][] }) {
    return (
        <section className="grid gap-3">
            <h3 className="font-semibold">{title}</h3>
            <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[180px_1fr]">
                {rows.map(([k, v]) => (
                    <div key={k} className="contents">
                        <dt className="text-sm text-muted-foreground">{k}</dt>
                        <dd className="text-sm font-medium break-words">{v ?? '—'}</dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}

/** Everything in an application, for its owner and the admin. */
export function OrganizationDetails({ org }: { org: Organization }) {
    return (
        <div className="grid gap-6">
            <Section
                title="Organisation"
                rows={[
                    ['Registered with', AUTHORITY_LABELS[org.registration_authority] + (org.main_state ? ` (${org.main_state})` : '')],
                    ['Institution type', INSTITUTION_LABELS[org.institution_category]],
                    ['Registration no.', org.registration_no],
                    ['ROS / SSM no.', org.ros_ssm_no ?? '—'],
                    ['Registered on', formatDate(org.registration_date)],
                    ['Expires on', formatDate(org.expiry_date)],
                    ['Address', `${org.address}, ${org.postcode} ${org.district}, ${org.state}`],
                    ['Contact', `${org.phone} · ${org.email}`],
                    ['Beneficiaries', org.beneficiaries_count.toLocaleString('en-MY')],
                ]}
            />
            <Section
                title="Bank account"
                rows={[
                    ['Bank', org.bank.name],
                    ['Account no.', org.bank.account_no],
                    ['Account holder', org.bank.account_holder],
                    [
                        'Holder matches name',
                        org.bank.holder_matches_name === null ? '—' : org.bank.holder_matches_name ? 'Yes' : 'No — check the bank proof',
                    ],
                ]}
            />
            <Section
                title="Person in charge"
                rows={[
                    ['Name', org.pic.name],
                    ['IC no.', org.pic.ic_no],
                    ['Position', org.pic.position],
                    ['Contact', `${org.pic.phone} · ${org.pic.email}`],
                ]}
            />
            <section className="grid gap-3">
                <h3 className="font-semibold">Documents</h3>
                <DocumentList documents={org.documents ?? []} />
            </section>
        </div>
    );
}
