import { NAV } from '@/app/navigation';
import { usePendingActions } from '@/features/admin/hooks';
import { useMe } from '@/features/auth/hooks';
import { SidebarLayout } from './SidebarLayout';

/** Donor and fundraiser area: light sidebar, items by role. Rendered inside RequireAuth. */
export function DashboardLayout() {
    const { data: user } = useMe();
    const role = user?.role === 'fundraiser' ? 'fundraiser' : 'donor';
    return <SidebarLayout items={NAV[role]} tone="light" subtitle={role === 'fundraiser' ? 'Fundraiser' : 'Donor'} />;
}

/** Admin area: dark sidebar so the admin always knows where they are; pending actions counted (Q116). */
export function AdminLayout() {
    const pending = usePendingActions();
    return <SidebarLayout items={NAV.admin} tone="dark" subtitle="Admin" badges={{ pending: pending.data?.counts.total }} />;
}

/** /notifications is shared by every role, so it uses the sidebar of the user's own area. */
export function RoleLayout() {
    const { data: user } = useMe();
    return user?.role === 'admin' ? <AdminLayout /> : <DashboardLayout />;
}
