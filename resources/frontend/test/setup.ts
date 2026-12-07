import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { server } from './server';

// findBy…/waitFor wait up to 3 s instead of 1 s (Q103).
configure({ asyncUtilTimeout: 3_000 });

// jsdom lacks a few browser APIs that Radix UI uses. Test-only stand-ins.
globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.scrollIntoView ??= () => {};
// Desktop layout by default; a test can override window.matchMedia.
window.matchMedia ??= (query: string) =>
    ({
        matches: /min-width/.test(query),
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
    }) as MediaQueryList;

// MSW fakes the Laravel API in tests only (Q88). Unhandled requests fail the test.
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
    cleanup();
    server.resetHandlers();
    document.cookie.split('; ').forEach((c) => {
        const name = c.split('=')[0];
        if (name) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
    });
});
afterAll(() => server.close());
