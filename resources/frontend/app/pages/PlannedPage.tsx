import { Construction } from 'lucide-react';
import { EmptyState } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';

/**
 * Development placeholder for a route whose screen is built in a later Phase 5
 * stage (F1–F4). It shows no data; each stage replaces it with the real page.
 */
export function PlannedPage({ title, stage }: { title: string; stage: 'F1' | 'F2' | 'F3' | 'F4' }) {
    return (
        <div className="mx-auto w-full max-w-[1280px] space-y-6 px-4 py-8 sm:px-6">
            <PageHeader title={title} />
            <EmptyState icon={Construction} title="This screen is not built yet" description={`It is part of Phase 5 stage ${stage}.`} />
        </div>
    );
}
