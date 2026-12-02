import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import type { Envelope, Paginated } from '@/types/api';
import { toApiError } from './errors';

/**
 * Axios instance for the Laravel API (D-44, docs/16 §1).
 * Sanctum SPA mode: the session lives in an HttpOnly cookie, and every write
 * sends the XSRF-TOKEN cookie back as the X-XSRF-TOKEN header. The SPA is
 * served by Laravel on the same origin, so no CORS setup is needed (Q85).
 */
export const http = axios.create({
    baseURL: '/api/v1',
    withCredentials: true,
    withXSRFToken: true,
    xsrfCookieName: 'XSRF-TOKEN',
    xsrfHeaderName: 'X-XSRF-TOKEN',
    headers: {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
    },
});

const WRITE_METHODS = new Set(['post', 'put', 'patch', 'delete']);

function hasXsrfCookie(): boolean {
    return document.cookie.split('; ').some((c) => c.startsWith('XSRF-TOKEN='));
}

let csrfRequest: Promise<void> | null = null;

/** GET /sanctum/csrf-cookie once; concurrent callers share the same request. */
export function ensureCsrfCookie(force = false): Promise<void> {
    if (!force && hasXsrfCookie()) return Promise.resolve();
    csrfRequest ??= axios
        .get('/sanctum/csrf-cookie', { withCredentials: true, headers: { Accept: 'application/json' } })
        .then(() => undefined)
        .finally(() => {
            csrfRequest = null;
        });
    return csrfRequest;
}

http.interceptors.request.use(async (config) => {
    if (WRITE_METHODS.has((config.method ?? 'get').toLowerCase())) {
        await ensureCsrfCookie();
    }
    return config;
});

type RetriableConfig = InternalAxiosRequestConfig & { _csrfRetried?: boolean };

// 419 = the CSRF token expired. Fetch a fresh cookie and retry the request once.
http.interceptors.response.use(undefined, async (error: AxiosError) => {
    const config = error.config as RetriableConfig | undefined;
    if (error.response?.status === 419 && config && !config._csrfRetried) {
        config._csrfRetried = true;
        await ensureCsrfCookie(true);
        return http.request(config);
    }
    throw toApiError(error);
});

/** Unwrap { data } from the standard envelope. */
export async function apiGet<T>(url: string, params?: Record<string, unknown>): Promise<T> {
    const res = await http.get<Envelope<T>>(url, { params });
    return res.data.data;
}

/** Unwrap a paginated list: { data, meta }. */
export async function apiGetPage<T>(url: string, params?: Record<string, unknown>): Promise<Paginated<T>> {
    const res = await http.get<Envelope<T[]>>(url, { params });
    return { data: res.data.data, meta: res.data.meta! };
}

export async function apiSend<T>(method: 'post' | 'put' | 'patch' | 'delete', url: string, body?: unknown): Promise<Envelope<T>> {
    const res = await http.request<Envelope<T>>({ method, url, data: body });
    return res.data;
}
