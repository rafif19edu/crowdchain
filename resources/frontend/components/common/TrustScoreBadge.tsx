import { ShieldAlert, ShieldCheck, ShieldQuestion } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { RiskLevel, Trust } from '@/types/api';

const RISK: Record<RiskLevel, { label: string; tile: string; text: string; icon: typeof ShieldCheck }> = {
    low: { label: 'Low risk', tile: 'bg-success-soft text-success', text: 'text-success', icon: ShieldCheck },
    medium: { label: 'Medium risk', tile: 'bg-warning-soft text-warning', text: 'text-warning', icon: ShieldQuestion },
    high: { label: 'High risk', tile: 'bg-destructive-soft text-destructive', text: 'text-destructive', icon: ShieldAlert },
};

/** Order and names follow the rule-based Trust Score (25/20/30/10/15, D-39). */
const COMPONENTS: { key: keyof Trust['breakdown']; label: string }[] = [
    { key: 'registration', label: 'Valid registration' },
    { key: 'documents', label: 'Documents approved' },
    { key: 'stages', label: 'Proof on time' },
    { key: 'updates', label: 'Progress updates' },
    { key: 'history', label: 'Campaign history' },
];

interface TrustScoreBadgeProps {
    trust: Trust | null;
    /** Show the five-part breakdown below the score. */
    showBreakdown?: boolean;
    className?: string;
}

/** Score tile + risk label (never colour alone, docs/20 §1). */
export function TrustScoreBadge({ trust, showBreakdown = false, className }: TrustScoreBadgeProps) {
    if (!trust) {
        return <p className={cn('text-sm text-muted-foreground', className)}>Trust Score appears once the campaign is approved.</p>;
    }

    const risk = RISK[trust.risk_level];
    const Icon = risk.icon;

    return (
        <div className={cn('space-y-4', className)}>
            <div className="flex items-center gap-3">
                <span className={cn('flex size-14 flex-col items-center justify-center rounded-xl', risk.tile)}>
                    <span className="font-display text-xl leading-none font-extrabold">
                        {trust.score}
                        <span className="text-sm">%</span>
                    </span>
                </span>
                <span className="flex flex-col">
                    <span className="text-sm text-muted-foreground">Trust Score</span>
                    <span className={cn('inline-flex items-center gap-1 font-semibold', risk.text)}>
                        <Icon className="size-4" aria-hidden />
                        {risk.label}
                    </span>
                </span>
            </div>

            {showBreakdown && (
                <ul className="space-y-3" aria-label="Trust Score breakdown">
                    {COMPONENTS.map(({ key, label }) => {
                        const part = trust.breakdown[key];
                        const pct = part.max > 0 ? Math.round((part.points / part.max) * 100) : 0;
                        return (
                            <li key={key}>
                                <div className="flex justify-between text-sm">
                                    <span>{label}</span>
                                    <span className="font-semibold tabular-nums">
                                        {part.points} / {part.max}
                                    </span>
                                </div>
                                <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={label} aria-valuenow={part.points} aria-valuemin={0} aria-valuemax={part.max}>
                                    <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                                </div>
                                <p className="mt-1 text-xs text-muted-foreground">{part.note}</p>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}
