import type * as React from 'react';
import { Outlet, type RouteObject } from 'react-router';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { GuestOnly, RequireAuth, RequireRole } from './guards';
import { AdminLayout, DashboardLayout, RoleLayout } from './layouts/DashboardLayout';
import { PublicLayout } from './layouts/PublicLayout';
import { NotFoundPage } from './pages/NotFoundPage';
import { RouteErrorPage } from './pages/RouteErrorPage';

/**
 * Route table (docs/17 §3.1): every path with its guard and layout. Pages load
 * lazily, so each page's code is downloaded only when it is first opened.
 */
const pageLoaders: (() => Promise<unknown>)[] = [];

const page = <M,>(load: () => Promise<M>, pick: (m: M) => React.ComponentType) => {
    pageLoaders.push(load);
    return { lazy: async () => ({ Component: pick(await load()) }) };
};

/**
 * Download every page's code now. Tests call it once per file before they start,
 * so a slow first transform cannot eat into a test's 3-second wait for an element.
 */
export function preloadAllPages(): Promise<unknown[]> {
    return Promise.all(pageLoaders.map((load) => load()));
}
export const routes: RouteObject[] = [
    {
        errorElement: <RouteErrorPage />,
        // Shown while the first page's code downloads.
        hydrateFallbackElement: <LoadingSkeleton className="mx-auto w-full max-w-5xl p-6" />,
        children: [
            {
                element: <PublicLayout />,
                children: [
                    { index: true, ...page(() => import('@/features/home/HomePage'), (m) => m.HomePage) },
                    { path: 'campaigns', ...page(() => import('@/features/campaigns/CampaignListPage'), (m) => m.CampaignListPage) },
                    { path: 'campaigns/:id/:slug?', ...page(() => import('@/features/campaigns/CampaignDetailPage'), (m) => m.CampaignDetailPage) },
                    { path: 'organizations/:id', ...page(() => import('@/features/campaigns/OrganizationProfilePage'), (m) => m.OrganizationProfilePage) },
                    { path: 'guide/metamask', ...page(() => import('@/features/wallet/MetaMaskGuidePage'), (m) => m.MetaMaskGuidePage) },
                    {
                        element: (
                            <GuestOnly>
                                <Outlet />
                            </GuestOnly>
                        ),
                        children: [
                            { path: 'login', ...page(() => import('@/features/auth/LoginPage'), (m) => m.LoginPage) },
                            { path: 'register', ...page(() => import('@/features/auth/RegisterPage'), (m) => m.RegisterPage) },
                            { path: 'forgot-password', ...page(() => import('@/features/auth/PasswordPages'), (m) => m.ForgotPasswordPage) },
                            { path: 'reset-password', ...page(() => import('@/features/auth/PasswordPages'), (m) => m.ResetPasswordPage) },
                        ],
                    },
                    {
                        path: 'verify-email',
                        element: (
                            <RequireAuth>
                                <Outlet />
                            </RequireAuth>
                        ),
                        children: [{ index: true, ...page(() => import('@/features/auth/VerifyEmailPage'), (m) => m.VerifyEmailPage) }],
                    },
                    { path: '*', element: <NotFoundPage /> },
                ],
            },
            {
                path: 'dashboard',
                element: (
                    <RequireAuth>
                        <RequireRole roles={['donor', 'fundraiser']}>
                            <DashboardLayout />
                        </RequireRole>
                    </RequireAuth>
                ),
                children: [
                    { index: true, ...page(() => import('@/features/dashboard/OverviewPage'), (m) => m.OverviewPage) },
                    { path: 'profile', ...page(() => import('@/features/profile/ProfilePage'), (m) => m.ProfilePage) },
                    {
                        path: 'donations',
                        element: (
                            <RequireRole roles={['donor']}>
                                <Outlet />
                            </RequireRole>
                        ),
                        children: [
                            { index: true, ...page(() => import('@/features/donations/MyDonationsPage'), (m) => m.MyDonationsPage) },
                            { path: ':id/receipt', ...page(() => import('@/features/donations/ReceiptPage'), (m) => m.ReceiptPage) },
                        ],
                    },
                    {
                        element: (
                            <RequireRole roles={['fundraiser']}>
                                <Outlet />
                            </RequireRole>
                        ),
                        children: [
                            { path: 'organization', ...page(() => import('@/features/organization/OrganizationPage'), (m) => m.OrganizationPage) },
                            { path: 'campaigns', ...page(() => import('@/features/my-campaigns/MyCampaignsPage'), (m) => m.MyCampaignsPage) },
                            { path: 'campaigns/new', ...page(() => import('@/features/my-campaigns/NewCampaignPage'), (m) => m.NewCampaignPage) },
                            { path: 'campaigns/:id', ...page(() => import('@/features/my-campaigns/ManageCampaignPage'), (m) => m.ManageCampaignPage) },
                        ],
                    },
                ],
            },
            {
                path: 'admin',
                element: (
                    <RequireAuth>
                        <RequireRole roles={['admin']}>
                            <AdminLayout />
                        </RequireRole>
                    </RequireAuth>
                ),
                children: [
                    { index: true, ...page(() => import('@/features/admin/DashboardPage'), (m) => m.DashboardPage) },
                    { path: 'pending', ...page(() => import('@/features/admin/PendingActionsPage'), (m) => m.PendingActionsPage) },
                    { path: 'organizations', ...page(() => import('@/features/admin/OrganizationsPage'), (m) => m.OrganizationsPage) },
                    { path: 'organizations/:id', ...page(() => import('@/features/admin/OrganizationReviewPage'), (m) => m.OrganizationReviewPage) },
                    { path: 'campaigns', ...page(() => import('@/features/admin/CampaignsPage'), (m) => m.CampaignsPage) },
                    { path: 'campaigns/:id', ...page(() => import('@/features/admin/CampaignReviewPage'), (m) => m.CampaignReviewPage) },
                    { path: 'proofs', ...page(() => import('@/features/admin/ProofsPage'), (m) => m.ProofsPage) },
                    { path: 'proofs/:id', ...page(() => import('@/features/admin/ProofReviewPage'), (m) => m.ProofReviewPage) },
                    { path: 'reports', ...page(() => import('@/features/admin/reports/ReportsPage'), (m) => m.ReportsPage) },
                    { path: 'users', ...page(() => import('@/features/admin/UsersPage'), (m) => m.UsersPage) },
                    { path: 'audit-logs', ...page(() => import('@/features/admin/AuditLogsPage'), (m) => m.AuditLogsPage) },
                ],
            },
            {
                path: 'notifications',
                element: (
                    <RequireAuth>
                        <RoleLayout />
                    </RequireAuth>
                ),
                children: [{ index: true, ...page(() => import('@/features/notifications/NotificationsPage'), (m) => m.NotificationsPage) }],
            },
        ],
    },
];
