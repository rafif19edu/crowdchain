import { Menu } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet, useMatch } from 'react-router';
import { PUBLIC_NAV } from '@/app/navigation';
import { homePathFor } from '@/app/guards';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { useMe } from '@/features/auth/hooks';
import { useMetaOptions } from '@/features/meta/hooks';
import { networkDescription } from '@/lib/web3/network';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { cn } from '@/lib/utils';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { DemoDonationToasts } from '@/features/donations/DemoDonationToasts';
import { Brand } from './Brand';
import { PausedBanner } from './PausedBanner';

/** Public pages: top navigation bar + max-width content (docs/20 §6), in the user's light or dark theme. */
export function PublicLayout() {
    const { data: user } = useMe();
    const { data: meta } = useMetaOptions();
    const [open, setOpen] = useState(false);
    const isHome = useMatch({ path: '/', end: true }) !== null;

    const accountLinks = user ? (
        <Button asChild>
            <Link to={homePathFor(user.role)}>My dashboard</Link>
        </Button>
    ) : (
        <>
            <Button variant="ghost" asChild>
                <Link to="/login">Log in</Link>
            </Button>
            <Button asChild>
                <Link to="/register">Sign up</Link>
            </Button>
        </>
    );

    return (
        <div className={cn('flex min-h-dvh flex-col', isHome && 'theme-landing')}>
            <PausedBanner />
            <header className={cn('sticky top-0 z-40 border-b backdrop-blur', isHome ? 'bg-background/70' : 'bg-background/95')}>
                <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-6 px-4 sm:px-6">
                    <Brand />
                    <nav aria-label="Main" className="hidden flex-1 items-center gap-1 md:flex">
                        {PUBLIC_NAV.map((item) => (
                            <NavLink
                                key={item.to}
                                to={item.to}
                                className={({ isActive }) =>
                                    cn('rounded-md px-3 py-2 text-sm font-medium hover:bg-muted', isActive ? 'text-link' : 'text-muted-foreground')
                                }
                            >
                                {item.label}
                            </NavLink>
                        ))}
                    </nav>
                    {/* One bell for every screen size: beside the account links, or beside the phone menu button. */}
                    <div className="ml-auto flex items-center gap-2">
                        <ThemeToggle compact className="hidden sm:inline-flex" />
                        <NotificationBell />
                        <div className="hidden items-center gap-2 md:flex">{accountLinks}</div>
                    </div>

                    <Sheet open={open} onOpenChange={setOpen}>
                        <SheetTrigger asChild>
                            <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu">
                                <Menu />
                            </Button>
                        </SheetTrigger>
                        <SheetContent side="right">
                            <SheetHeader>
                                <SheetTitle>Menu</SheetTitle>
                                <SheetDescription className="sr-only">Site navigation</SheetDescription>
                            </SheetHeader>
                            <nav aria-label="Mobile" className="flex flex-col gap-1 px-4" onClick={() => setOpen(false)}>
                                {PUBLIC_NAV.map((item) => (
                                    <NavLink key={item.to} to={item.to} className="rounded-md px-3 py-3 font-medium hover:bg-muted">
                                        {item.label}
                                    </NavLink>
                                ))}
                                <div className="mt-4 flex flex-col gap-2">{accountLinks}</div>
                                <div className="mt-4 border-t pt-4" onClick={(e) => e.stopPropagation()}>
                                    <p className="mb-2 px-1 text-xs font-semibold text-muted-foreground uppercase">Theme</p>
                                    <ThemeToggle />
                                </div>
                            </nav>
                        </SheetContent>
                    </Sheet>
                </div>
            </header>

            <main id="main" className="flex-1">
                <Outlet />
            </main>

            <footer className="border-t bg-panel">
                <div className="mx-auto flex max-w-[1280px] flex-col gap-2 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:justify-between sm:px-6">
                    <p>CrowdChain · Final Year Project, UPSI</p>
                    <p>Runs on {networkDescription(meta?.chain.chain_id)}. No real money is involved.</p>
                </div>
            </footer>
            <DemoDonationToasts />
        </div>
    );
}
