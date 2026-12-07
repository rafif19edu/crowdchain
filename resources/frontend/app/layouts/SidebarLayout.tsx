import { Menu } from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import type { NavItem } from '@/app/navigation';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { Brand } from './Brand';
import { PausedBanner } from './PausedBanner';
import { UserMenu } from './UserMenu';

interface SidebarLayoutProps {
    items: NavItem[];
    /** "light" for donors and fundraisers, "dark" for the admin area (docs/20 §1). */
    tone: 'light' | 'dark';
    subtitle: string;
    /** Counts for items with a `badge` key. */
    badges?: Partial<Record<NonNullable<NavItem['badge']>, number>>;
}

/** Dashboard shell: left sidebar (240–260 px) + light grey content (docs/20 §6). */
export function SidebarLayout({ items, tone, subtitle, badges }: SidebarLayoutProps) {
    const [open, setOpen] = useState(false);
    const dark = tone === 'dark';

    const sidebar = (
        <div className={cn('flex h-full flex-col gap-6 p-4', dark ? 'bg-admin-sidebar' : 'bg-background')}>
            <Brand tone={tone} subtitle={subtitle} className="px-2 pt-1" />
            <nav aria-label="Dashboard" className="flex flex-1 flex-col gap-1" onClick={() => setOpen(false)}>
                {items.map(({ to, label, icon: Icon, end, badge }) => (
                    <NavLink
                        key={to}
                        to={to}
                        end={end}
                        className={({ isActive }) =>
                            cn(
                                'flex h-11 items-center gap-3 rounded-md px-3 text-[15px] font-medium transition-colors',
                                dark
                                    ? isActive
                                        ? 'bg-white/10 text-white'
                                        : 'text-admin-sidebar-foreground hover:bg-white/5 hover:text-white'
                                    : isActive
                                      ? 'bg-accent text-accent-foreground'
                                      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                            )
                        }
                    >
                        <Icon className="size-[18px]" aria-hidden />
                        {label}
                        {badge && (badges?.[badge] ?? 0) > 0 && (
                            <span className="ml-auto inline-flex h-[22px] min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground">
                                {badges![badge]}
                                <span className="sr-only"> waiting</span>
                            </span>
                        )}
                    </NavLink>
                ))}
            </nav>
            <UserMenu tone={tone} className={cn('border-t pt-4', dark && 'border-white/10')} />
        </div>
    );

    return (
        <div className="flex min-h-dvh bg-muted">
            <aside className={cn('sticky top-0 hidden h-dvh w-[248px] shrink-0 lg:block', !dark && 'border-r')}>{sidebar}</aside>

            <div className="flex min-w-0 flex-1 flex-col">
                <PausedBanner />
                <header className={cn('flex h-14 items-center gap-3 border-b px-4 lg:hidden', dark ? 'bg-admin-sidebar' : 'bg-background')}>
                    <Sheet open={open} onOpenChange={setOpen}>
                        <SheetTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label="Open menu" className={cn(dark && 'text-white hover:bg-white/10')}>
                                <Menu />
                            </Button>
                        </SheetTrigger>
                        <SheetContent side="left" className="w-[260px] p-0">
                            <SheetTitle className="sr-only">Menu</SheetTitle>
                            <SheetDescription className="sr-only">Dashboard navigation</SheetDescription>
                            {sidebar}
                        </SheetContent>
                    </Sheet>
                    <Brand tone={tone} />
                    <div className="ml-auto">
                        <NotificationBell tone={tone} />
                    </div>
                </header>
                <main id="main" className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 sm:px-6 lg:py-8">
                    <Outlet />
                </main>
            </div>
        </div>
    );
}
