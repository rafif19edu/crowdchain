/** GET /meta/options (App\Http\Controllers\Api\V1\MetaController) */
export interface MetaOptions {
    campaign_categories: string[];
    institution_categories: string[];
    states: string[];
    limits: Record<string, unknown>;
    uploads: { max_kb: number; mimes: string[]; [key: string]: unknown };
    chain: {
        chain_id: number;
        contract_address: string | null;
        admin_wallet: string | null;
        explorer_url: string;
        paused: boolean;
    };
}

/** GET /rates/eth-myr */
export interface EthMyrRate {
    myr_per_eth: string;
    fetched_at: string;
    source: string;
    is_stale: boolean;
}
