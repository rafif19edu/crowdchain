/** One place for TanStack Query cache keys, so invalidation cannot miss a typo. */
export const queryKeys = {
    me: ['auth', 'me'] as const,
    meta: ['meta', 'options'] as const,
    rate: ['rates', 'eth-myr'] as const,
    myOrganization: ['organization', 'mine'] as const,
    admin: {
        organizations: (params: object) => ['admin', 'organizations', params] as const,
        organization: (id: string) => ['admin', 'organization', id] as const,
        users: (params: object) => ['admin', 'users', params] as const,
        auditLogs: (params: object) => ['admin', 'audit-logs', params] as const,
    },
};
