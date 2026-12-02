import type { OrganizationStatus, Role, UserStatus } from './api';

/** App\Http\Resources\UserResource */
export interface User {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    role: Role;
    status: UserStatus;
    email_verified: boolean;
    wallet_address: string | null;
    wallet_linked_at: string | null;
    organization_status?: OrganizationStatus | null;
    suspended_reason?: string | null;
    created_at: string | null;
}
