import type * as React from 'react';
import { Navigate, useLocation, useSearchParams } from 'react-router';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { safeRedirect, useMe } from '@/features/auth/hooks';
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

/**
 * Login/register pages. As soon as the user is known (already logged in, or
 * just logged in or registered on this page) this guard sends them on: to the
 * safe ?redirect= target, to /verify-email if the email is unverified, or home.
 * Doing it here, in one place, avoids two navigations racing each other.
 */
export function GuestOnly({ children }: { children: React.ReactNode }) {
    const me = useMe();
    const [params] = useSearchParams();

    if (me.isPending) return <Checking />;
    if (me.data) {
        const target = safeRedirect(params.get('redirect')) ?? (me.data.email_verified ? homePathFor(me.data.role) : '/verify-email');
        return <Navigate to={target} replace />;
    }
    return children;
}

export function homePathFor(role: Role | undefined): string {
    if (role === 'admin') return '/admin';
    if (role === 'donor' || role === 'fundraiser') return '/dashboard';
    return '/login';
}
