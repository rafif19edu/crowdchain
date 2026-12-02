import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type * as React from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '@/app/router';
import { createQueryClient } from '@/lib/query-client';

function testQueryClient() {
    const client = createQueryClient();
    client.setDefaultOptions({ queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } });
    return client;
}

/** Render one component with the providers the app uses. */
export function renderWithProviders(ui: React.ReactElement) {
    const client = testQueryClient();
    return { client, ...render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>) };
}

/** Render the real route table at a path (guards, layouts and all). */
export function renderRoute(path: string) {
    const client = testQueryClient();
    const router = createMemoryRouter(routes, { initialEntries: [path] });
    return { client, router, ...render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>) };
}
