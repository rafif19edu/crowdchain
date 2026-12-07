import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Component and hook tests (Q88). The API is faked with MSW in tests only.
export default defineConfig({
    plugins: [react()],
    resolve: {
        alias: { '@': fileURLToPath(new URL('./resources/frontend', import.meta.url)) },
    },
    test: {
        environment: 'jsdom',
        include: ['resources/frontend/**/*.test.{ts,tsx}'],
        setupFiles: ['resources/frontend/test/setup.ts'],
        css: false,
        restoreMocks: true,
        // Generous limits so slower laptops do not fail on time alone (Q103).
        testTimeout: 15_000,
    },
});
