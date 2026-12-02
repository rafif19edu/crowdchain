import { http as mswHttp, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { api, server } from '@/test/server';
import { apiGet, apiGetPage, apiSend } from './client';
import { ApiError } from './errors';

describe('API client', () => {
    it('unwraps the { data } envelope', async () => {
        server.use(mswHttp.get(api('things/1'), () => HttpResponse.json({ data: { id: 1 }, message: null })));
        await expect(apiGet('things/1')).resolves.toEqual({ id: 1 });
    });

    it('returns data and meta for a paginated list', async () => {
        const meta = { current_page: 1, per_page: 15, total: 1, last_page: 1 };
        server.use(mswHttp.get(api('things'), () => HttpResponse.json({ data: [{ id: 1 }], message: null, meta })));
        await expect(apiGetPage('things')).resolves.toEqual({ data: [{ id: 1 }], meta });
    });

    it('fetches the Sanctum CSRF cookie before a write and sends it back as X-XSRF-TOKEN', async () => {
        const calls: string[] = [];
        server.use(
            mswHttp.get('*/sanctum/csrf-cookie', () => {
                calls.push('csrf');
                document.cookie = 'XSRF-TOKEN=token-1; path=/';
                return new HttpResponse(null, { status: 204 });
            }),
            mswHttp.post(api('things'), ({ request }) => {
                calls.push(`post:${request.headers.get('X-XSRF-TOKEN')}`);
                return HttpResponse.json({ data: null, message: 'Saved.' }, { status: 201 });
            }),
        );

        const res = await apiSend('post', 'things', { a: 1 });

        expect(res.message).toBe('Saved.');
        expect(calls).toEqual(['csrf', 'post:token-1']);
    });

    it('refreshes the CSRF cookie and retries once after a 419', async () => {
        document.cookie = 'XSRF-TOKEN=old; path=/';
        let attempts = 0;
        server.use(
            mswHttp.get('*/sanctum/csrf-cookie', () => {
                document.cookie = 'XSRF-TOKEN=fresh; path=/';
                return new HttpResponse(null, { status: 204 });
            }),
            mswHttp.post(api('things'), ({ request }) => {
                attempts++;
                if (request.headers.get('X-XSRF-TOKEN') !== 'fresh') {
                    return HttpResponse.json({ message: 'CSRF token mismatch.', errors: null }, { status: 419 });
                }
                return HttpResponse.json({ data: null, message: 'ok' });
            }),
        );

        await expect(apiSend('post', 'things')).resolves.toMatchObject({ message: 'ok' });
        expect(attempts).toBe(2);
    });

    it('turns a 422 into an ApiError with field errors', async () => {
        document.cookie = 'XSRF-TOKEN=t; path=/';
        server.use(
            mswHttp.post(api('things'), () =>
                HttpResponse.json({ message: 'The email field is required.', errors: { email: ['The email field is required.'] } }, { status: 422 }),
            ),
        );

        const error = await apiSend('post', 'things').catch((e: unknown) => e);

        expect(error).toBeInstanceOf(ApiError);
        expect((error as ApiError).isValidation).toBe(true);
        expect((error as ApiError).fieldError('email')).toBe('The email field is required.');
    });

    it('uses a plain-English message when the server sends none', async () => {
        server.use(mswHttp.get(api('things/2'), () => new HttpResponse(null, { status: 429 })));
        await expect(apiGet('things/2')).rejects.toMatchObject({ status: 429, message: expect.stringMatching(/Too many attempts/) });
    });

    it('reports a network failure without crashing', async () => {
        server.use(mswHttp.get(api('things/3'), () => HttpResponse.error()));
        await expect(apiGet('things/3')).rejects.toMatchObject({ status: 0, message: expect.stringMatching(/Cannot reach CrowdChain/) });
    });
});
