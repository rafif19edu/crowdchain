import {
    Bell,
    Building2,
    ChartColumn,
    ClipboardCheck,
    FileCheck2,
    FileClock,
    HandCoins,
    LayoutDashboard,
    ListChecks,
    type LucideIcon,
    Megaphone,
    UserCircle,
    Users,
} from 'lucide-react';
import type { Role } from '@/types/api';

export interface NavItem {
    to: string;
    label: string;
    icon: LucideIcon;
    /** Match only the exact path (for index pages such as /dashboard). */
    end?: boolean;
    /** Show a count next to the label (e.g. pending admin actions). */
    badge?: 'pending' | 'notifications';
}

/** Sidebar items per role, following the route map in docs/17 §3.1. */
export const NAV: Record<Role, NavItem[]> = {
    donor: [
        { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
        { to: '/dashboard/donations', label: 'My donations', icon: HandCoins },
        { to: '/notifications', label: 'Notifications', icon: Bell, badge: 'notifications' },
        { to: '/dashboard/profile', label: 'Profile & wallet', icon: UserCircle },
    ],
    fundraiser: [
        { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
        { to: '/dashboard/campaigns', label: 'My campaigns', icon: Megaphone },
        { to: '/dashboard/organization', label: 'Organisation', icon: Building2 },
        { to: '/notifications', label: 'Notifications', icon: Bell, badge: 'notifications' },
        { to: '/dashboard/profile', label: 'Profile & wallet', icon: UserCircle },
    ],
    admin: [
        { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
        { to: '/admin/pending', label: 'Pending actions', icon: ListChecks, badge: 'pending' },
        { to: '/admin/organizations', label: 'Organisations', icon: Building2 },
        { to: '/admin/campaigns', label: 'Campaigns', icon: ClipboardCheck },
        { to: '/admin/proofs', label: 'Proofs', icon: FileCheck2 },
        { to: '/admin/reports', label: 'Reports', icon: ChartColumn },
        { to: '/admin/users', label: 'Users', icon: Users },
        { to: '/admin/audit-logs', label: 'Audit log', icon: FileClock },
        { to: '/notifications', label: 'Notifications', icon: Bell, badge: 'notifications' },
    ],
};

export const PUBLIC_NAV: NavItem[] = [
    { to: '/campaigns', label: 'Campaigns', icon: Megaphone },
    { to: '/guide/metamask', label: 'MetaMask guide', icon: UserCircle },
];
