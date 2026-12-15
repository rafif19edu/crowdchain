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
// Motion's whileInView / useInView watch with IntersectionObserver; jsdom has none.
globalThis.IntersectionObserver ??= class {
    readonly root = null;
    readonly rootMargin = '';
    readonly thresholds = [];
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
        return [];
    }
} as unknown as typeof IntersectionObserver;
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

// MSW fakes the Laravel API in tests only (Q88). A request without a handler
// fails the test that made it (Q113), instead of only printing a warning.
const unhandled: string[] = [];
server.events.on('request:unhandled', ({ request }) => {
    unhandled.push(`${request.method} ${new URL(request.url).pathname}${new URL(request.url).search}`);
});

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));

// Lazy pages are loaded once per file up front, with their own generous time
// limit, so slow machines do not fail tests on the first transform of a page.
beforeAll(async () => {
    const { preloadAllPages } = await import('@/app/router');
    await preloadAllPages();
}, 120_000);
afterEach(() => {
    cleanup();
    server.resetHandlers();
    const missed = unhandled.splice(0);
    if (missed.length > 0) throw new Error(`Requests without an MSW handler:\n  ${[...new Set(missed)].join('\n  ')}`);
    document.cookie.split('; ').forEach((c) => {
        const name = c.split('=')[0];
        if (name) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
    });
});
afterAll(() => server.close());
