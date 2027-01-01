<?php

/*
|--------------------------------------------------------------------------
| CrowdChain configuration
|--------------------------------------------------------------------------
|
| Business limits come from the Decision Log (docs/00-decision-log.md).
| Anything secret or environment-specific is read from env variables, never
| hard-coded (NFR-SEC-07).
|
*/

return [

    'chain' => [
        // Sepolia = 11155111 (D-02). Hardhat local node = 31337.
        'chain_id' => (int) env('CHAIN_ID', 11155111),
        // Local Hardhat node in development (Q71), Sepolia from Phase 7.
        'rpc_url' => env('CHAIN_RPC_URL', env('SEPOLIA_RPC_URL')),
        'contract_address' => env('CONTRACT_ADDRESS'),
        'deploy_block' => (int) env('CONTRACT_DEPLOY_BLOCK', 0),
        'admin_wallet' => env('ADMIN_WALLET_ADDRESS'),
        'explorer_url' => env('CHAIN_EXPLORER_URL', 'https://sepolia.etherscan.io'),
        'confirmations' => 2,
        'sync_chunk_blocks' => 5000,
    ],

    'rates' => [
        // ETH -> MYR from CoinGecko, cached (D-41).
        'coingecko_api_key' => env('COINGECKO_API_KEY'),
        // Fixed rate for development and demos (Q72). Leave empty in production.
        'fixed_myr_per_eth' => env('RATE_FIXED_MYR_PER_ETH'),
        'cache_minutes' => 10,
    ],

    'limits' => [
        // D-22
        'project_goal_myr' => ['min' => 100, 'max' => 100000],
        'project_duration_days' => ['min' => 7, 'max' => 90],
        'project_stages' => ['min' => 1, 'max' => 5],
        'weekly_amount_myr' => ['min' => 100, 'max' => 5000],
        'weekly_weeks' => ['min' => 4, 'max' => 12],
        'min_donation_myr' => 5,
        'active_campaigns' => ['project' => 5, 'weekly' => 5], // D-125
        // D-24, D-31, D-34, D-16
        'extension_days' => 30,
        'late_cancel_days' => 30,
        'proof_due_days' => 30,
        'expiry_reminder_days' => 30,
    ],

    // Seeded single admin (D-12, Q68). No defaults: the seeder refuses to run without them.
    'admin' => [
        'name' => env('ADMIN_NAME', 'CrowdChain Admin'),
        'email' => env('ADMIN_EMAIL'),
        'password' => env('ADMIN_PASSWORD'),
        'wallet' => env('ADMIN_WALLET_ADDRESS'),
    ],

    'states' => [
        'Johor', 'Kedah', 'Kelantan', 'Melaka', 'Negeri Sembilan', 'Pahang', 'Perak', 'Perlis',
        'Pulau Pinang', 'Sabah', 'Sarawak', 'Selangor', 'Terengganu',
        'Wilayah Persekutuan Kuala Lumpur', 'Wilayah Persekutuan Labuan', 'Wilayah Persekutuan Putrajaya',
    ],

    'wallet_nonce_minutes' => 5,

    // Display time zone; the database stores UTC (Q74).
    'timezone' => 'Asia/Kuala_Lumpur',
    // Weekly releases unlock at this local time on the release day (Q74).
    'weekly_release_time' => '00:00',

    'uploads' => [
        // D-47, NFR-SEC-06
        'max_kb' => 5120,
        'mimes' => ['pdf', 'jpg', 'jpeg', 'png'],
        'signed_url_minutes' => 5,
    ],

];
