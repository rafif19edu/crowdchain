import { isAxiosError } from 'axios';
import type { FieldErrors } from '@/types/api';

/**
 * One error type for the whole SPA. The API always answers errors as
 * { message, errors } (docs/15 §1.1); network failures get a plain message.
 */
export class ApiError extends Error {
    readonly status: number;
    readonly errors: FieldErrors;

    constructor(message: string, status: number, errors: FieldErrors = {}) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.errors = errors;
    }

    get isUnauthenticated(): boolean {
        return this.status === 401;
    }

    get isValidation(): boolean {
        return this.status === 422;
    }

    /** First message for a field, for showing under a form input. */
    fieldError(field: string): string | undefined {
        return this.errors[field]?.[0];
    }
}

const FALLBACK: Record<number, string> = {
    0: 'Cannot reach CrowdChain. Check your internet connection and try again.',
    401: 'Please log in to continue.',
    403: 'You do not have permission to do this.',
    404: 'We could not find what you were looking for.',
    419: 'Your session expired. Refresh the page and try again.',
    429: 'Too many attempts. Please wait a minute and try again.',
    500: 'Something went wrong on our side. Please try again.',
    503: 'This service is temporarily unavailable. Please try again shortly.',
};

export function toApiError(error: unknown): ApiError {
    if (error instanceof ApiError) return error;

    if (isAxiosError(error)) {
        const status = error.response?.status ?? 0;
        const body = error.response?.data as { message?: unknown; errors?: unknown } | undefined;
        const message = typeof body?.message === 'string' && body.message !== '' ? body.message : (FALLBACK[status] ?? FALLBACK[500]!);
        const errors = body?.errors && typeof body.errors === 'object' ? (body.errors as FieldErrors) : {};
        return new ApiError(message, status, errors);
    }

    return new ApiError(error instanceof Error ? error.message : FALLBACK[500]!, 0);
}
