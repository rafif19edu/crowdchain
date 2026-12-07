import { NAV } from '@/app/navigation';
import { usePendingActions } from '@/features/admin/hooks';
import { useMe } from '@/features/auth/hooks';
import { useNotifications } from '@/features/notifications/hooks';
import { SidebarLayout } from './SidebarLayout';

/** Donor and fundraiser area: light sidebar, items by role. Rendered inside RequireAuth. */
export function DashboardLayout() {
    const { data: user } = useMe();
    const notifications = useNotifications();
    const role = user?.role === 'fundraiser' ? 'fundraiser' : 'donor';
    return (
        <SidebarLayout items={NAV[role]} tone="light" subtitle={role === 'fundraiser' ? 'Fundraiser' : 'Donor'} badges={{ notifications: notifications.data?.meta.unread_count }} />
    );
}

/** Admin area: dark sidebar so the admin always knows where they are; pending actions counted (Q116). */
export function AdminLayout() {
    const pending = usePendingActions();
    const notifications = useNotifications();
    return <SidebarLayout items={NAV.admin} tone="dark" subtitle="Admin" badges={{ pending: pending.data?.counts.total, notifications: notifications.data?.meta.unread_count }} />;
}

/** /notifications is shared by every role, so it uses the sidebar of the user's own area. */
export function RoleLayout() {
    const { data: user } = useMe();
    return user?.role === 'admin' ? <AdminLayout /> : <DashboardLayout />;
}
