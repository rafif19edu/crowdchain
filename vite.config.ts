import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import laravel from 'laravel-vite-plugin';
import { defineConfig } from 'vite';

// Laravel serves the React SPA (Q85): one Blade shell, Vite bundles resources/frontend.
export default defineConfig({
    plugins: [
        laravel({
            input: ['resources/frontend/main.tsx'],
            refresh: true,
        }),
        react(),
        tailwindcss(),
    ],
    resolve: {
        alias: { '@': fileURLToPath(new URL('./resources/frontend', import.meta.url)) },
    },
    server: {
        watch: {
            ignored: ['**/storage/framework/views/**', '**/contracts/**'],
        },
    },
});
