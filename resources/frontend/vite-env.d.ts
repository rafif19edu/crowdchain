/// <reference types="vite/client" />

interface ImportMetaEnv {
    /** Admin email for the dev quick-fill button on the login page (local only). */
    readonly VITE_DEV_ADMIN_EMAIL?: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
