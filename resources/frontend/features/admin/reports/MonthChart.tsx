import { Card, CardContent } from '@/components/ui/card';
import { formatMyr } from '@/lib/money';
import { compactMyr, type PlatformReport, shortMonth } from './report';

const HEIGHT = 168;

/** Collected and released by month, as plain bars: no chart library for one simple chart. */
export function MonthChart({ months }: { months: PlatformReport['months'] }) {
    const top = Math.max(1, ...months.flatMap((m) => [Number(m.collected_myr), Number(m.released_myr)]));
    const bar = (value: string, colour: string) => (
        <div className="w-10 max-w-[45%]" aria-hidden>
            <p className="mb-1 text-center text-xs whitespace-nowrap tabular-nums">{compactMyr(value)}</p>
            <div className={`rounded-t ${colour}`} style={{ height: Math.round((Number(value) / top) * HEIGHT) }} />
        </div>
    );

    return (
        <Card>
            <CardContent className="grid gap-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-semibold">Collected and released by month</h2>
                    <div className="flex gap-4 text-sm text-muted-foreground" aria-hidden>
                        <span className="flex items-center gap-2">
                            <span className="size-3 rounded-sm bg-[#c026d3]" /> Collected
                        </span>
                        <span className="flex items-center gap-2">
                            <span className="size-3 rounded-sm bg-info" /> Released
                        </span>
                    </div>
                </div>
                <div className="overflow-x-auto">
                    <ul className="grid auto-cols-[minmax(84px,1fr)] grid-flow-col gap-2">
                        {months.map((m) => (
                            <li key={m.month} className="relative grid gap-2 text-center">
                                <div className="flex h-48 items-end justify-center gap-1 border-b">
                                    {bar(m.collected_myr, 'bg-[#c026d3]')}
                                    {bar(m.released_myr, 'bg-info')}
                                </div>
                                <span className="text-sm text-muted-foreground">{shortMonth(m.month)}</span>
                                <span className="sr-only">
                                    collected RM {formatMyr(m.collected_myr)}, released RM {formatMyr(m.released_myr)}
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
                <p className="text-xs text-muted-foreground">Amounts in ringgit.</p>
            </CardContent>
        </Card>
    );
}
