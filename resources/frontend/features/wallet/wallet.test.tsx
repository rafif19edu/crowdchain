import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installFakeEthereum, rpcError } from '@/test/fakeEthereum';
import { renderRoute } from '@/test/render';
import { api, envelope, loginAs, makeUser, server } from '@/test/server';

const ACCOUNT = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';

beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=t; path=/';
});
afterEach(() => {
    delete window.ethereum;
});

function nonceAndLink(onLink: (body: Record<string, string>) => void) {
    server.use(
        http.post(api('wallet/nonce'), () =>
            HttpResponse.json({ data: { nonce: 'n'.repeat(32), message: 'CrowdChain wants you to link this wallet.\nNonce: nnn', expires_at: '2026-12-02T00:05:00Z' }, message: null }, { status: 201 }),
        ),
        http.post(api('wallet/link'), async ({ request }) => {
            const body = (await request.json()) as Record<string, string>;
            onLink(body);
            loginAs(makeUser({ wallet_address: body.address!, wallet_linked_at: '2026-12-02T00:01:00+08:00' }));
            return envelope(makeUser({ wallet_address: body.address! }), 'Wallet linked.');
        }),
    );
}

describe('Link wallet (S06)', () => {
    it('asks for MetaMask when it is not installed', async () => {
        loginAs(makeUser());
        renderRoute('/dashboard/profile');
        expect(await screen.findByRole('link', { name: 'Get MetaMask' })).toHaveAttribute('href', 'https://metamask.io/download/');
        expect(screen.getByRole('button', { name: 'Sign to link' })).toBeDisabled();
    });

    it('connects, signs the server message and links the wallet', async () => {
        const eth = installFakeEthereum();
        loginAs(makeUser());
        let linked: Record<string, string> = {};
        nonceAndLink((body) => (linked = body));
        renderRoute('/dashboard/profile');

        await userEvent.click(await screen.findByRole('button', { name: 'Connect MetaMask' }));
        const sign = await screen.findByRole('button', { name: 'Sign to link' });
        await waitFor(() => expect(sign).toBeEnabled());
        await userEvent.click(sign);

        expect(await screen.findByText('Linked wallet')).toBeInTheDocument();
        expect(eth.request).toHaveBeenCalledWith({ method: 'personal_sign', params: [expect.stringMatching(/^0x/), ACCOUNT] });
        expect(linked).toEqual({ address: ACCOUNT, signature: `0x${'ab'.repeat(65)}`, nonce: 'n'.repeat(32) });
    });

    it('asks to switch when MetaMask is on another network', async () => {
        const eth = installFakeEthereum({ chainId: 1 });
        loginAs(makeUser());
        renderRoute('/dashboard/profile');
        await userEvent.click(await screen.findByRole('button', { name: 'Connect MetaMask' }));
        expect(await screen.findByText('MetaMask is on Chain 1.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Sign to link' })).toBeDisabled();
        await userEvent.click(screen.getByRole('button', { name: 'Switch network' }));
        await waitFor(() => expect(screen.getByRole('button', { name: 'Sign to link' })).toBeEnabled());
        expect(eth.request).toHaveBeenCalledWith({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0xaa36a7' }] });
    });

    it('shows the server reason when the signature is refused', async () => {
        installFakeEthereum();
        loginAs(makeUser());
        server.use(
            http.post(api('wallet/nonce'), () => HttpResponse.json({ data: { nonce: 'n'.repeat(32), message: 'm', expires_at: '' }, message: null }, { status: 201 })),
            http.post(api('wallet/link'), () =>
                HttpResponse.json({ message: 'The signature does not match this wallet address.', errors: { signature: ['The signature does not match this wallet address.'] } }, { status: 422 }),
            ),
        );
        renderRoute('/dashboard/profile');
        await userEvent.click(await screen.findByRole('button', { name: 'Connect MetaMask' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Sign to link' }));
        expect(await screen.findByText('The signature does not match this wallet address.')).toBeInTheDocument();
    });

    it('explains a cancelled signature without calling the link endpoint', async () => {
        installFakeEthereum({
            overrides: {
                personal_sign: () => {
                    throw rpcError(4001);
                },
            },
        });
        loginAs(makeUser());
        let linkCalled = false;
        nonceAndLink(() => (linkCalled = true));
        renderRoute('/dashboard/profile');
        await userEvent.click(await screen.findByRole('button', { name: 'Connect MetaMask' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Sign to link' }));
        expect(await screen.findByText('You cancelled the request in MetaMask. Nothing was changed.')).toBeInTheDocument();
        expect(linkCalled).toBe(false);
    });

    it('warns fundraisers that releases go to this wallet', async () => {
        installFakeEthereum();
        loginAs(makeUser({ role: 'fundraiser' }));
        renderRoute('/dashboard/profile');
        expect(await screen.findByText("Use your organisation's wallet")).toBeInTheDocument();
    });

    it('needs a verified email first', async () => {
        loginAs(makeUser({ email_verified: false }));
        renderRoute('/dashboard/profile');
        expect(await screen.findByText(/Verify your email before linking a wallet/)).toBeInTheDocument();
    });

    it('unlinks after confirmation and shows a blocked unlink reason', async () => {
        loginAs(makeUser({ wallet_address: ACCOUNT, wallet_linked_at: '2026-11-01T00:00:00+08:00' }));
        server.use(http.delete(api('wallet'), () => HttpResponse.json({ message: 'You have an unclaimed refund on this wallet.', errors: { wallet: ['You have an unclaimed refund on this wallet.'] } }, { status: 422 })));
        renderRoute('/dashboard/profile');
        await userEvent.click(await screen.findByRole('button', { name: 'Unlink' }));
        const dialog = await screen.findByRole('dialog', { name: 'Unlink this wallet?' });
        await userEvent.click(within(dialog).getByRole('button', { name: 'Unlink' }));
        expect(await within(dialog).findByText('You have an unclaimed refund on this wallet.')).toBeInTheDocument();
    });
});

describe('Profile', () => {
    it('saves details and shows the email re-verification message', async () => {
        loginAs(makeUser());
        let body: unknown;
        server.use(
            http.patch(api('profile'), async ({ request }) => {
                body = await request.json();
                return envelope(makeUser({ email: 'new@example.test', email_verified: false }), 'Profile updated. Verify your new email address.');
            }),
        );
        renderRoute('/dashboard/profile');
        const email = await screen.findByLabelText('Email');
        await userEvent.clear(email);
        await userEvent.type(email, 'new@example.test');
        await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
        await waitFor(() => expect(body).toEqual({ name: 'Aisyah Rahman', email: 'new@example.test', phone: null }));
    });

    it('shows a wrong current password under its field', async () => {
        loginAs(makeUser());
        server.use(http.put(api('profile/password'), () => HttpResponse.json({ message: 'The password is incorrect.', errors: { current_password: ['The password is incorrect.'] } }, { status: 422 })));
        renderRoute('/dashboard/profile');
        await userEvent.type(await screen.findByLabelText('Current password'), 'nope');
        await userEvent.type(screen.getByLabelText('New password'), 'newpass12');
        await userEvent.type(screen.getByLabelText('Confirm new password'), 'newpass12');
        await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
        expect(await screen.findByText('The password is incorrect.')).toBeInTheDocument();
    });
});
