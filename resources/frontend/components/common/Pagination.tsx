import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PageMeta } from '@/types/api';

/** "Showing 21–40 of 75" with Previous / Next, driven by the API's page meta. */
export function Pagination({ meta, onPageChange }: { meta: PageMeta; onPageChange: (page: number) => void }) {
    if (meta.total === 0) return null;
    const from = (meta.current_page - 1) * meta.per_page + 1;
    const to = Math.min(meta.current_page * meta.per_page, meta.total);

    return (
        <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <p className="text-muted-foreground">
                Showing {from}–{to} of {meta.total}
            </p>
            <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={meta.current_page <= 1} onClick={() => onPageChange(meta.current_page - 1)}>
                    <ChevronLeft aria-hidden />
                    Previous
                </Button>
                <Button variant="outline" size="sm" disabled={meta.current_page >= meta.last_page} onClick={() => onPageChange(meta.current_page + 1)}>
                    Next
                    <ChevronRight aria-hidden />
                </Button>
            </div>
        </nav>
    );
}
