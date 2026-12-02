import { Outlet, type RouteObject } from 'react-router';
import { GuestOnly, RequireAuth, RequireRole } from './guards';
import { AdminLayout, DashboardLayout, RoleLayout } from './layouts/DashboardLayout';
import { PublicLayout } from './layouts/PublicLayout';
import { NotFoundPage } from './pages/NotFoundPage';
import { PlannedPage } from './pages/PlannedPage';
import { RouteErrorPage } from './pages/RouteErrorPage';

/**
 * Route table (docs/17 §3.1). F0 registers every path with its guard and
 * layout; each later stage swaps a PlannedPage for the real screen.
 */
export const routes: RouteObject[] = [
    {
        errorElement: <RouteErrorPage />,
        children: [
            {
                element: <PublicLayout />,
                children: [
                    { index: true, element: <PlannedPage title="Home" stage="F2" /> },
                    { path: 'campaigns', element: <PlannedPage title="Campaigns" stage="F2" /> },
                    { path: 'campaigns/:id/:slug?', element: <PlannedPage title="Campaign" stage="F2" /> },
                    { path: 'organizations/:id', element: <PlannedPage title="Organisation" stage="F2" /> },
                    { path: 'guide/metamask', element: <PlannedPage title="MetaMask guide" stage="F1" /> },
                    {
                        element: (
                            <GuestOnly>
                                <Outlet />
                            </GuestOnly>
                        ),
                        children: [
                            { path: 'login', element: <PlannedPage title="Log in" stage="F1" /> },
                            { path: 'register', element: <PlannedPage title="Create an account" stage="F1" /> },
                            { path: 'forgot-password', element: <PlannedPage title="Forgot password" stage="F1" /> },
                            { path: 'reset-password', element: <PlannedPage title="Reset password" stage="F1" /> },
                        ],
                    },
                    {
                        path: 'verify-email',
                        element: (
                            <RequireAuth>
                                <PlannedPage title="Verify your email" stage="F1" />
                            </RequireAuth>
                        ),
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
                    { index: true, element: <PlannedPage title="Overview" stage="F1" /> },
                    { path: 'profile', element: <PlannedPage title="Profile & wallet" stage="F1" /> },
                    {
                        path: 'donations',
                        element: (
                            <RequireRole roles={['donor']}>
                                <PlannedPage title="My donations" stage="F2" />
                            </RequireRole>
                        ),
                    },
                    {
                        element: (
                            <RequireRole roles={['fundraiser']}>
                                <Outlet />
                            </RequireRole>
                        ),
                        children: [
                            { path: 'organization', element: <PlannedPage title="Organisation" stage="F1" /> },
                            { path: 'campaigns', element: <PlannedPage title="My campaigns" stage="F2" /> },
                            { path: 'campaigns/new', element: <PlannedPage title="New campaign" stage="F2" /> },
                            { path: 'campaigns/:id', element: <PlannedPage title="Manage campaign" stage="F2" /> },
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
                    { index: true, element: <PlannedPage title="Dashboard" stage="F4" /> },
                    { path: 'pending', element: <PlannedPage title="Pending actions" stage="F4" /> },
                    { path: 'organizations', element: <PlannedPage title="Organisations" stage="F1" /> },
                    { path: 'organizations/:id', element: <PlannedPage title="Review organisation" stage="F1" /> },
                    { path: 'campaigns', element: <PlannedPage title="Campaigns" stage="F2" /> },
                    { path: 'campaigns/:id', element: <PlannedPage title="Review campaign" stage="F2" /> },
                    { path: 'proofs/:id', element: <PlannedPage title="Review proof" stage="F3" /> },
                    { path: 'users', element: <PlannedPage title="Users" stage="F1" /> },
                    { path: 'audit-logs', element: <PlannedPage title="Audit log" stage="F1" /> },
                ],
            },
            {
                path: 'notifications',
                element: (
                    <RequireAuth>
                        <RoleLayout />
                    </RequireAuth>
                ),
                children: [{ index: true, element: <PlannedPage title="Notifications" stage="F4" /> }],
            },
        ],
    },
];
