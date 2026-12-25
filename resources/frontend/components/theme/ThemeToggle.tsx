import { Moon, Sun } from 'lucide-react';
import { useTheme, type Theme } from '@/lib/theme';
import { cn } from '@/lib/utils';

const OPTIONS: { value: Theme; label: string; icon: typeof Sun }[] = [
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
];

/**
 * Two-button switch between the light and dark theme.
 * `compact` shows icons only (top bars); the full version adds labels (sidebar, menus).
 */
export function ThemeToggle({ compact = false, className }: { compact?: boolean; className?: string }) {
    const [theme, setTheme] = useTheme();

    return (
        <div role="radiogroup" aria-label="Theme" className={cn('inline-flex items-center gap-0.5 rounded-full border bg-muted p-0.5', !compact && 'w-full', className)}>
            {OPTIONS.map(({ value, label, icon: Icon }) => {
                const active = theme === value;
                return (
                    <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        aria-label={compact ? `${label} theme` : undefined}
                        title={compact ? `${label} theme` : undefined}
                        onClick={() => setTheme(value)}
                        className={cn(
                            'inline-flex items-center justify-center gap-1.5 rounded-full text-sm font-medium transition-colors',
                            compact ? 'size-8' : 'h-8 flex-1 px-3',
                            active ? 'bg-card text-link shadow-sm ring-1 ring-border' : 'text-muted-foreground hover:text-foreground',
                        )}
                    >
                        <Icon className="size-4" aria-hidden />
                        {!compact && label}
                    </button>
                );
            })}
        </div>
    );
}
