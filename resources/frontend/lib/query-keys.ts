/** One place for TanStack Query cache keys, so invalidation cannot miss a typo. */
export const queryKeys = {
    me: ['auth', 'me'] as const,
    meta: ['meta', 'options'] as const,
    rate: ['rates', 'eth-myr'] as const,
};
