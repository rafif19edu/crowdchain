import type * as React from 'react';
import { Navigate, useLocation } from 'react-router';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { useMe } from '@/features/auth/hooks';
import type { Role } from '@/types/api';

/**
 * Route guards (docs/17 §3). They only decide what to SHOW. The API enforces
 * every rule again (auth:sanctum → not-suspended → verified → role → Policy),
 * so hiding a page is a convenience, never the security boundary.
 */

function Checking() {
    return <LoadingSkeleton className="mx-auto w-full max-w-5xl p-6" />;
}

/** Logged-in users only; guests go to /login and come back afterwards. */
export function RequireAuth({ children }: { children: React.ReactNode }) {
    const me = useMe();
    const location = useLocation();

    if (me.isPending) return <Checking />;
    if (me.isError) return <ErrorState className="m-6" error={me.error} onRetry={() => void me.refetch()} />;
    if (!me.data) {
        const redirect = encodeURIComponent(location.pathname + location.search);
        return <Navigate to={`/login?redirect=${redirect}`} replace />;
    }
    return children;
}

/** One of the listed roles only; others see their own dashboard. */
export function RequireRole({ roles, children }: { roles: Role[]; children: React.ReactNode }) {
    const me = useMe();

    if (me.isPending) return <Checking />;
    if (!me.data || !roles.includes(me.data.role)) {
        return <Navigate to={homePathFor(me.data?.role)} replace />;
    }
    return children;
}

/** Login/register pages: a logged-in user goes straight to their home. */
export function GuestOnly({ children }: { children: React.ReactNode }) {
    const me = useMe();

    if (me.isPending) return <Checking />;
    if (me.data) return <Navigate to={homePathFor(me.data.role)} replace />;
    return children;
}

export function homePathFor(role: Role | undefined): string {
    if (role === 'admin') return '/admin';
    if (role === 'donor' || role === 'fundraiser') return '/dashboard';
    return '/login';
}
