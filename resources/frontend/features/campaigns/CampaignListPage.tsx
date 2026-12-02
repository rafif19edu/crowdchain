import { Search, SlidersHorizontal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { PageHeader } from '@/components/common/PageHeader';
import { Pagination } from '@/components/common/Pagination';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { useDebounced } from '@/lib/useDebounced';
import { CATEGORY_LABELS } from '@/types/campaign';
import { INSTITUTION_LABELS } from '@/types/organization';
import { CampaignCard } from './CampaignCard';
import { useCampaigns } from './hooks';

const FILTERS = [
    { key: 'category', label: 'Category', options: Object.entries(CATEGORY_LABELS) },
    { key: 'institution', label: 'Institution', options: Object.entries(INSTITUTION_LABELS) },
    { key: 'type', label: 'Campaign type', options: [['project', 'Project'], ['weekly', 'Weekly']] },
    { key: 'risk', label: 'Risk', options: [['low', 'Low risk'], ['medium', 'Medium risk'], ['high', 'High risk']] },
    {
        key: 'status',
        label: 'Status',
        options: [['active', 'Active'], ['funded', 'Funded'], ['completed', 'Completed'], ['refunding', 'Refunding'], ['cancelled', 'Cancelled']],
    },
] as const;

const SORTS = [
    ['newest', 'Newest'],
    ['most_funded', 'Most funded'],
    ['ending_soon', 'Ending soon'],
] as const;

/** S02 Browse campaigns (FR-CC-10): search, filters and sort live in the URL. */
export function CampaignListPage() {
    const [params, setParams] = useSearchParams();
    const [search, setSearch] = useState(params.get('q') ?? '');
    const q = useDebounced(search.trim());
    const page = Number(params.get('page') ?? 1);
    const values = Object.fromEntries(FILTERS.map((f) => [f.key, params.get(f.key) ?? ''])) as Record<(typeof FILTERS)[number]['key'], string>;
    const sort = params.get('sort') ?? 'newest';
    const campaigns = useCampaigns({ q, ...values, sort, page, per_page: 12 });

    const set = (changes: Record<string, string>) => {
        const next = new URLSearchParams(params);
        for (const [k, v] of Object.entries(changes)) {
            if (v) next.set(k, v);
            else next.delete(k);
        }
        setParams(next, { replace: true });
    };

    useEffect(() => {
        if (q !== (params.get('q') ?? '')) set({ q, page: '' });
        // Only react to the debounced search text, not to every params change.
    }, [q]);

    const active = FILTERS.filter((f) => values[f.key]).length;
    const clear = () => {
        setSearch('');
        setParams(new URLSearchParams(), { replace: true });
    };

    const filterControls = (prefix: string) =>
        FILTERS.map((f) => (
            <div key={f.key} className="grid gap-2">
                <Label htmlFor={`${prefix}-${f.key}`}>{f.label}</Label>
                <NativeSelect id={`${prefix}-${f.key}`} value={values[f.key]} onChange={(e) => set({ [f.key]: e.target.value, page: '' })}>
                    <option value="">All</option>
                    {f.options.map(([value, label]) => (
                        <option key={value} value={value}>
                            {label}
                        </option>
                    ))}
                </NativeSelect>
            </div>
        ));

    return (
        <div className="mx-auto w-full max-w-[1280px] space-y-6 px-4 py-8 sm:px-6">
            <PageHeader title="Campaigns" description="Every campaign is run by an organisation verified by the CrowdChain admin." />

            <div className="flex flex-wrap items-end gap-3">
                <div className="relative min-w-0 flex-1 basis-64">
                    <Label htmlFor="campaign-search" className="sr-only">
                        Search campaigns or organisations
                    </Label>
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <Input id="campaign-search" type="search" placeholder="Search campaigns or organisations" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
                <div className="w-44">
                    <Label htmlFor="campaign-sort" className="sr-only">
                        Sort by
                    </Label>
                    <NativeSelect id="campaign-sort" value={sort} onChange={(e) => set({ sort: e.target.value === 'newest' ? '' : e.target.value, page: '' })}>
                        {SORTS.map(([value, label]) => (
                            <option key={value} value={value}>
                                {label}
                            </option>
                        ))}
                    </NativeSelect>
                </div>
                <Sheet>
                    <SheetTrigger asChild>
                        <Button variant="outline" className="lg:hidden">
                            <SlidersHorizontal aria-hidden />
                            Filters{active > 0 && ` (${active})`}
                        </Button>
                    </SheetTrigger>
                    <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto">
                        <SheetHeader>
                            <SheetTitle>Filters</SheetTitle>
                            <SheetDescription className="sr-only">Narrow the campaign list</SheetDescription>
                        </SheetHeader>
                        <div className="grid gap-4 px-4 pb-6">{filterControls('m')}</div>
                    </SheetContent>
                </Sheet>
            </div>
            <div className="hidden gap-3 lg:grid lg:grid-cols-5">{filterControls('d')}</div>

            {campaigns.isPending ? (
                <LoadingSkeleton variant="cards" count={6} />
            ) : campaigns.isError ? (
                <ErrorState error={campaigns.error} onRetry={() => void campaigns.refetch()} />
            ) : campaigns.data.data.length === 0 ? (
                <EmptyState
                    icon={Search}
                    title="No campaigns match your search"
                    action={
                        (q || active > 0) && (
                            <Button variant="soft" size="sm" onClick={clear}>
                                Clear filters
                            </Button>
                        )
                    }
                />
            ) : (
                <>
                    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                        {campaigns.data.data.map((c) => (
                            <CampaignCard key={c.id} campaign={c} />
                        ))}
                    </div>
                    <Pagination meta={campaigns.data.meta} onPageChange={(p) => set({ page: String(p) })} />
                </>
            )}
        </div>
    );
}
