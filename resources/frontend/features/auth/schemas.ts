import { z } from 'zod';

/** Compare the two passwords even while other fields still have errors. */
const passwordsMatch = {
    path: ['password_confirmation'],
    message: 'The passwords do not match.',
    when: (payload: { value: unknown }) => {
        const v = payload.value as { password?: unknown; password_confirmation?: unknown };
        return typeof v.password === 'string' && typeof v.password_confirmation === 'string';
    },
};

/**
 * Browser-side checks for quick feedback (Q90). They copy the simple rules of
 * the Laravel FormRequests; the server still decides and its 422 messages win.
 */

/** Password::min(8)->letters()->numbers() */
export { passwordsMatch };

export const passwordRule = z
    .string()
    .min(8, 'Use at least 8 characters.')
    .regex(/[A-Za-z]/, 'Include at least one letter.')
    .regex(/\d/, 'Include at least one number.');

const email = z.string().trim().min(1, 'Enter your email address.').email('Enter a valid email address.');

export const loginSchema = z.object({
    email,
    password: z.string().min(1, 'Enter your password.'),
    remember: z.boolean(),
});

export const registerSchema = z
    .object({
        role: z.enum(['donor', 'fundraiser'], { message: 'Choose how you will use CrowdChain.' }),
        name: z.string().trim().min(1, 'Enter your name.').max(120, 'Use at most 120 characters.'),
        email,
        password: passwordRule,
        password_confirmation: z.string(),
        consent: z.boolean().refine((v) => v, 'You must agree before creating an account.'),
    })
    .refine((v) => v.password === v.password_confirmation, passwordsMatch);

export const forgotSchema = z.object({ email });

export const resetSchema = z
    .object({ email, password: passwordRule, password_confirmation: z.string() })
    .refine((v) => v.password === v.password_confirmation, passwordsMatch);

export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;
export type ForgotValues = z.infer<typeof forgotSchema>;
export type ResetValues = z.infer<typeof resetSchema>;
