import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { describe, expect, it, vi } from 'vitest';
import { api, envelope, meta, server } from '@/test/server';
import { renderWithProviders } from '@/test/render';
import type { Trust } from '@/types/api';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { MoneyDisplay } from './MoneyDisplay';
import { StatusBadge } from './StatusBadge';
import { TrustScoreBadge } from './TrustScoreBadge';
import { TxLink } from './TxLink';

describe('MoneyDisplay', () => {
    it('shows ≈ RM from the live rate with the exact ETH amount', async () => {
        renderWithProviders(<MoneyDisplay wei="250000000000000000" />);
        expect(await screen.findByText('≈ RM 2,700.00')).toBeInTheDocument();
        expect(screen.getByText('0.2500 ETH')).toBeInTheDocument();
    });

    it('uses a fixed rate when given (e.g. the rate stored with a donation)', () => {
        renderWithProviders(<MoneyDisplay wei="1000000000000000000" myrPerEth="9000.00" layout="inline" />);
        expect(screen.getByText('≈ RM 9,000.00')).toBeInTheDocument();
    });

    it('falls back to ETH only when the rate is unavailable', async () => {
        server.use(http.get(api('rates/eth-myr'), () => HttpResponse.json({ message: 'Rate unavailable.', errors: null }, { status: 503 })));
        renderWithProviders(<MoneyDisplay wei="250000000000000000" />);
        expect(await screen.findByText('0.2500 ETH')).toBeInTheDocument();
        expect(screen.queryByText(/RM/)).not.toBeInTheDocument();
    });
});

describe('StatusBadge', () => {
    it('always shows a text label, not colour alone', () => {
        renderWithProviders(
            <>
                <StatusBadge kind="campaign" status="pending_review" />
                <StatusBadge kind="stage" status="released" />
                <StatusBadge kind="organization" status="expired" />
                <StatusBadge kind="proof" status="pending" />
            </>,
        );
        expect(screen.getByText('Pending review')).toBeInTheDocument();
        expect(screen.getByText('Released')).toBeInTheDocument();
        expect(screen.getByText('Registration expired')).toBeInTheDocument();
        expect(screen.getByText('Awaiting review')).toBeInTheDocument();
    });
});

describe('TrustScoreBadge', () => {
    const trust: Trust = {
        score: 72,
        risk_level: 'low',
        breakdown: {
            registration: { points: 25, max: 25, note: 'Registration valid' },
            documents: { points: 20, max: 20, note: 'Campaign documents approved by admin' },
            stages: { points: 15, max: 30, note: 'No stage due yet' },
            updates: { points: 5, max: 10, note: '1 update' },
            history: { points: 7, max: 15, note: 'First campaign' },
        },
    };

    it('shows the score with a risk label', () => {
        renderWithProviders(<TrustScoreBadge trust={trust} />);
        expect(screen.getByText('72')).toBeInTheDocument();
        expect(screen.getByText('Low risk')).toBeInTheDocument();
        expect(screen.queryByRole('list', { name: 'Trust Score breakdown' })).not.toBeInTheDocument();
    });

    it('lists the five components in the breakdown', () => {
        renderWithProviders(<TrustScoreBadge trust={{ ...trust, risk_level: 'high', score: 30 }} showBreakdown />);
        expect(screen.getByText('High risk')).toBeInTheDocument();
        expect(screen.getAllByRole('progressbar')).toHaveLength(5);
        expect(screen.getByText('15 / 30')).toBeInTheDocument();
    });

    it('explains a missing score', () => {
        renderWithProviders(<TrustScoreBadge trust={null} />);
        expect(screen.getByText(/appears once the campaign is approved/)).toBeInTheDocument();
    });
});

describe('TxLink', () => {
    const hash = '0x8f3a9c1b2d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8';

    it('links to Etherscan on Sepolia', async () => {
        renderWithProviders(<TxLink hash={hash} />);
        const link = await screen.findByRole('link');
        expect(link).toHaveAttribute('href', `https://sepolia.etherscan.io/tx/${hash}`);
        expect(link).toHaveAttribute('rel', 'noopener noreferrer');
        expect(link).toHaveTextContent('0x8f3a…d7e8');
    });

    it('shows plain text on the local Hardhat chain (no explorer)', async () => {
        server.use(http.get(api('meta/options'), () => envelope({ ...meta, chain: { ...meta.chain, chain_id: 31337 } })));
        const { client } = renderWithProviders(<TxLink hash={hash} />);
        await vi.waitFor(() => expect(client.getQueryData(['meta', 'options'])).toBeDefined());
        expect(screen.queryByRole('link')).not.toBeInTheDocument();
        expect(screen.getByTitle(hash)).toHaveTextContent('0x8f3a…d7e8');
    });
});

describe('EmptyState and ErrorState', () => {
    it('renders an empty state with its action', () => {
        renderWithProviders(<EmptyState title="No campaigns found" action={<button type="button">Clear filters</button>} />);
        expect(screen.getByText('No campaigns found')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument();
    });

    it('shows the API message and calls Retry', async () => {
        const onRetry = vi.fn();
        renderWithProviders(<ErrorState error={new Error('Server is down')} onRetry={onRetry} />);
        expect(screen.getByRole('alert')).toHaveTextContent('Server is down');
        await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
        expect(onRetry).toHaveBeenCalledOnce();
    });
});
