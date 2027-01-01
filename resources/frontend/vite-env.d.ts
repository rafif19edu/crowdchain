/// <reference types="vite/client" />

interface ImportMetaEnv {
    /** Admin email for the dev quick-fill button on the login page (local only). */
    readonly VITE_DEV_ADMIN_EMAIL?: string;
    /** "true" shows the made-up donation bubbles outside `npm run dev` too (demo builds only). */
    readonly VITE_DEMO_DONATION_TOASTS?: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
