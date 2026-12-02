import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import { toApiError } from './api/errors';

/**
 * Show a Laravel 422 under the matching inputs (docs/17: "error mapper 422 → form").
 * Array errors such as "premises_photos.1" go to their parent field.
 * Returns the message to show above the form when no input could take it
 * (any other error, or a field the form does not have), otherwise null.
 */
export function applyServerErrors<T extends FieldValues>(form: UseFormReturn<T>, error: unknown, fields: readonly string[]): string | null {
    const apiError = toApiError(error);
    if (!apiError.isValidation) return apiError.message;

    let unplaced = false;
    let first: string | null = null;

    for (const [key, messages] of Object.entries(apiError.errors)) {
        const field = key.split('.')[0] ?? key;
        const message = messages[0];
        if (!message) continue;
        if (fields.includes(field)) {
            form.setError(field as Path<T>, { type: 'server', message });
            first ??= field;
        } else {
            unplaced = true;
        }
    }

    if (first) form.setFocus(first as Path<T>);
    return unplaced || !first ? apiError.message : null;
}

/** Fields that have a server or client error, in the given order. */
export function fieldsWithErrors<T extends FieldValues>(form: UseFormReturn<T>, fields: readonly string[]): string[] {
    const errors = form.formState.errors as Record<string, unknown>;
    return fields.filter((f) => errors[f] !== undefined);
}
