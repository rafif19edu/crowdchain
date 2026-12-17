import { http, HttpResponse } from 'msw/http';
import { setupServer } from 'msw/node';
import type { MetaOptions } from '@/types/meta';
import type { User } from '@/types/user';

/** Test-only API fakes. Nothing here is used by the application build. */

export const meta: MetaOptions = {
    campaign_categories: ['education', 'welfare'],
    institution_categories: ['tahfiz', 'care_centre'],
    states: ['Perak', 'Selangor'],
    limits: {},
    uploads: { max_kb: 5120, mimes: ['pdf', 'jpg', 'jpeg', 'png'] },
    chain: {
        chain_id: 11155111,
        contract_address: '0x5fbdb2315678afecb367f032d93f642f64180aa3',
        admin_wallet: '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266',
        explorer_url: 'https://sepolia.etherscan.io',
        paused: false,
    },
};

export function makeUser(overrides: Partial<User> = {}): User {
    return {
        id: '01JTESTUSER0000000000000000',
        name: 'Aisyah Rahman',
        email: 'aisyah@example.test',
        phone: null,
        role: 'donor',
        status: 'active',
        email_verified: true,
        wallet_address: null,
        wallet_linked_at: null,
        created_at: '2026-11-01T00:00:00+08:00',
        ...overrides,
    };
}

export const api = (path: string) => `*/api/v1/${path}`;

export const emptyCounts = { total: 0, urgent: 0, proof_overdue: 0, settle: 0, weekly_due: 0, release_request: 0, proof: 0, campaign: 0, organization: 0, extension: 0 };

export const envelope = <T,>(data: T, message: string | null = null) => HttpResponse.json({ data, message });

/** Default answers: a guest, the options above and a fixed rate of RM 10,800 per ETH. */
export const handlers = [
    http.get(api('auth/me'), () => HttpResponse.json({ message: 'Unauthenticated.', errors: null }, { status: 401 })),
    http.get(api('meta/options'), () => envelope(meta)),
    // The admin sidebar counts pending actions on every admin page (Q116).
    http.get(api('admin/pending-actions'), () => HttpResponse.json({ data: [], message: null, meta: { counts: emptyCounts } })),
    http.get(api('admin/dashboard'), () =>
        envelope({ pending: emptyCounts, held_in_contract_eth: '0', released_total_eth: '0', released_this_week_eth: '0', held_in_contract_myr: '0.00', released_total_myr: '0.00', released_this_week_myr: '0.00', campaigns: {}, contract_paused: false }),
    ),
    // The admin dashboard lists active campaigns to watch and the latest audit entries.
    http.get(api('admin/campaigns'), () => HttpResponse.json({ data: [], message: null, meta: { current_page: 1, per_page: 20, total: 0, last_page: 1 } })),
    http.get(api('admin/audit-logs'), () => HttpResponse.json({ data: [], message: null, meta: { current_page: 1, per_page: 20, total: 0, last_page: 1 } })),
    // Every logged-in page polls notifications (Q120); My donations lists refunds (Q119).
    http.get(api('notifications'), () => HttpResponse.json({ data: [], message: null, meta: { current_page: 1, total: 0, last_page: 1, unread_count: 0 } })),
    http.get(api('my/refunds'), () => envelope([])),
    http.get(api('campaigns'), () => HttpResponse.json({ data: [], message: null, meta: { current_page: 1, per_page: 12, total: 0, last_page: 1 } })),
    http.get(api('rates/eth-myr'), () =>
        envelope({ myr_per_eth: '10800.00', fetched_at: new Date().toISOString(), source: 'fixed', is_stale: false }),
    ),
];

export const server = setupServer(...handlers);

/** Answer /auth/me with this user for the current test. */
export function loginAs(user: User) {
    server.use(http.get(api('auth/me'), () => envelope(user)));
}
