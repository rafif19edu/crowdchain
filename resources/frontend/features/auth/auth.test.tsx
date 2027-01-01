import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderRoute } from '@/test/render';
import { api, envelope, loginAs, makeUser, server } from '@/test/server';

beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=t; path=/';
});

const validation = (errors: Record<string, string[]>) => HttpResponse.json({ message: Object.values(errors)[0]![0], errors }, { status: 422 });

describe('Log in', () => {
    it('logs in and returns to the page the user wanted', async () => {
        let body: unknown;
        server.use(
            http.post(api('auth/login'), async ({ request }) => {
                body = await request.json();
                const user = makeUser({ role: 'donor' });
                loginAs(user);
                return envelope(user, 'Logged in.');
            }),
        );
        const { router } = renderRoute('/login?redirect=%2Fdashboard%2Fprofile');
        await userEvent.type(await screen.findByLabelText('Email'), 'aisyah@example.test');
        await userEvent.type(screen.getByLabelText('Password'), 'secret123');
        await userEvent.click(screen.getByLabelText('Remember me'));
        await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

        await waitFor(() => expect(router.state.location.pathname).toBe('/dashboard/profile'));
        expect(body).toEqual({ email: 'aisyah@example.test', password: 'secret123', remember: true });
    });

    it.each([
        ['Donor 01', 'donor01@crowdchain.test', 'donor'],
        ['NGO 01', 'org01@crowdchain.test', 'fundraiser'],
    ] as const)('quick log in as %s fills the form and waits for Log in', async (label, email, role) => {
        let body: unknown;
        server.use(
            http.post(api('auth/login'), async ({ request }) => {
                body = await request.json();
                const user = makeUser({ role });
                loginAs(user);
                return envelope(user, 'Logged in.');
            }),
        );
        renderRoute('/login');
        await userEvent.click(await screen.findByRole('button', { name: label }));

        expect(screen.getByLabelText('Email')).toHaveValue(email);
        expect(screen.getByLabelText('Password')).toHaveValue('Dev-Password-123');
        expect(body).toBeUndefined();

        await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
        await waitFor(() => expect(body).toEqual({ email, password: 'Dev-Password-123', remember: false }));
    });

    it('offers the admin, one donor and one NGO for quick log in', async () => {
        renderRoute('/login');
        const group = await screen.findByRole('group', { name: /quick log in/i });

        expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['Admin', 'Donor 01', 'NGO 01']);
    });

    it('quick log in for the admin fills only the email', async () => {
        let called = false;
        server.use(
            http.post(api('auth/login'), () => {
                called = true;
                return envelope(null);
            }),
        );
        renderRoute('/login');
        await userEvent.click(await screen.findByRole('button', { name: 'Admin' }));

        await waitFor(() => expect(screen.getByLabelText('Password')).toHaveFocus());
        expect(screen.getByLabelText('Password')).toHaveValue('');
        expect(called).toBe(false);
    });

    it('never follows a redirect to another site', async () => {
        server.use(
            http.post(api('auth/login'), () => {
                const user = makeUser({ role: 'admin' });
                loginAs(user);
                return envelope(user);
            }),
        );
        const { router } = renderRoute('/login?redirect=%2F%2Fevil.example');
        await userEvent.type(await screen.findByLabelText('Email'), 'admin@example.test');
        await userEvent.type(screen.getByLabelText('Password'), 'x');
        await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
        await waitFor(() => expect(router.state.location.pathname).toBe('/admin'));
    });

    it('checks the fields before calling the API', async () => {
        renderRoute('/login');
        await userEvent.click(await screen.findByRole('button', { name: 'Log in' }));
        expect(await screen.findByText('Enter your email address.')).toBeInTheDocument();
        expect(screen.getByText('Enter your password.')).toBeInTheDocument();
        expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    });

    it('shows the server message under the email field', async () => {
        server.use(http.post(api('auth/login'), () => validation({ email: ['These credentials do not match our records.'] })));
        renderRoute('/login');
        await userEvent.type(await screen.findByLabelText('Email'), 'aisyah@example.test');
        await userEvent.type(screen.getByLabelText('Password'), 'wrong');
        await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
        expect(await screen.findByText('These credentials do not match our records.')).toBeInTheDocument();
    });

    it('shows a plain-English throttle message above the form', async () => {
        server.use(http.post(api('auth/login'), () => new HttpResponse(null, { status: 429 })));
        renderRoute('/login');
        await userEvent.type(await screen.findByLabelText('Email'), 'aisyah@example.test');
        await userEvent.type(screen.getByLabelText('Password'), 'wrong');
        await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Too many attempts');
    });
});

describe('Register', () => {
    it('requires a role, a strong password and PDPA consent', async () => {
        renderRoute('/register');
        await userEvent.type(await screen.findByLabelText('Full name'), 'Ali');
        await userEvent.type(screen.getByLabelText('Email'), 'ali@example.test');
        await userEvent.type(screen.getByLabelText('Password'), 'password');
        await userEvent.type(screen.getByLabelText('Confirm password'), 'different1');
        await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

        expect(await screen.findByText('Choose how you will use CrowdChain.')).toBeInTheDocument();
        expect(screen.getByText('Include at least one number.')).toBeInTheDocument();
        expect(screen.getByText('The passwords do not match.')).toBeInTheDocument();
        expect(screen.getByText('You must agree before creating an account.')).toBeInTheDocument();
    });

    it('creates the account and shows the verify-email notice', async () => {
        let body: Record<string, unknown> = {};
        server.use(
            http.post(api('auth/register'), async ({ request }) => {
                body = (await request.json()) as Record<string, unknown>;
                const user = makeUser({ role: 'fundraiser', email_verified: false, email: 'ali@example.test' });
                loginAs(user);
                return HttpResponse.json({ data: user, message: 'Account created.' }, { status: 201 });
            }),
        );
        const { router } = renderRoute('/register');
        await userEvent.click(await screen.findByLabelText(/Raise funds for an organisation/));
        await userEvent.type(screen.getByLabelText('Full name'), 'Ali');
        await userEvent.type(screen.getByLabelText('Email'), 'ali@example.test');
        await userEvent.type(screen.getByLabelText('Password'), 'password1');
        await userEvent.type(screen.getByLabelText('Confirm password'), 'password1');
        await userEvent.click(screen.getByLabelText(/I agree that CrowdChain stores/));
        await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

        await waitFor(() => expect(router.state.location.pathname).toBe('/verify-email'));
        expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
        expect(screen.getByText('ali@example.test')).toBeInTheDocument();
        expect(body).toMatchObject({ role: 'fundraiser', name: 'Ali', consent: true, password_confirmation: 'password1' });
    });

    it('puts a taken email error under the email field', async () => {
        server.use(http.post(api('auth/register'), () => validation({ email: ['The email has already been taken.'] })));
        renderRoute('/register');
        await userEvent.click(await screen.findByLabelText(/^Donate/));
        await userEvent.type(screen.getByLabelText('Full name'), 'Ali');
        await userEvent.type(screen.getByLabelText('Email'), 'ali@example.test');
        await userEvent.type(screen.getByLabelText('Password'), 'password1');
        await userEvent.type(screen.getByLabelText('Confirm password'), 'password1');
        await userEvent.click(screen.getByLabelText(/I agree that CrowdChain stores/));
        await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
        expect(await screen.findByText('The email has already been taken.')).toBeInTheDocument();
        expect(screen.getByLabelText('Email')).toHaveFocus();
    });
});

describe('Passwords and email verification', () => {
    it('confirms a reset link request without revealing whether the email exists', async () => {
        server.use(http.post(api('auth/forgot-password'), () => HttpResponse.json({ data: null, message: 'If that email is registered, a reset link is on its way.' }, { status: 202 })));
        renderRoute('/forgot-password');
        await userEvent.type(await screen.findByLabelText('Email'), 'who@example.test');
        await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
        expect(await screen.findByText('If that email is registered, a reset link is on its way.')).toBeInTheDocument();
    });

    it('explains an incomplete reset link', async () => {
        renderRoute('/reset-password');
        expect(await screen.findByText(/This reset link is incomplete/)).toBeInTheDocument();
    });

    it('resets the password with the token from the link and goes to log in', async () => {
        let body: unknown;
        server.use(
            http.post(api('auth/reset-password'), async ({ request }) => {
                body = await request.json();
                return envelope(null, 'Password reset. You can log in now.');
            }),
        );
        const { router } = renderRoute('/reset-password?token=abc123&email=aisyah%40example.test');
        expect(await screen.findByLabelText('Email')).toHaveValue('aisyah@example.test');
        await userEvent.type(screen.getByLabelText('New password'), 'newpass12');
        await userEvent.type(screen.getByLabelText('Confirm new password'), 'newpass12');
        await userEvent.click(screen.getByRole('button', { name: 'Reset password' }));
        await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
        expect(body).toEqual({ token: 'abc123', email: 'aisyah@example.test', password: 'newpass12', password_confirmation: 'newpass12' });
    });

    it('resends the verification email', async () => {
        loginAs(makeUser({ email_verified: false }));
        let sent = false;
        server.use(
            http.post(api('auth/email/verification-notification'), () => {
                sent = true;
                return HttpResponse.json({ data: null, message: 'Verification link sent.' }, { status: 202 });
            }),
        );
        renderRoute('/verify-email');
        await userEvent.click(await screen.findByRole('button', { name: 'Send the link again' }));
        await waitFor(() => expect(sent).toBe(true));
    });

    it('welcomes a user arriving from the email link and tidies the URL', async () => {
        loginAs(makeUser());
        const { router } = renderRoute('/dashboard?verified=1');
        expect(await screen.findByRole('heading', { name: 'Hello, Aisyah' })).toBeInTheDocument();
        await waitFor(() => expect(router.state.location.search).toBe(''));
    });
});
