import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { installFakeEthereum, rpcError } from '@/test/fakeEthereum';
import { toWalletError } from './errors';
import { useWallet } from './useWallet';

afterEach(() => {
    delete window.ethereum;
});

describe('useWallet', () => {
    it('reports MetaMask as missing without throwing', async () => {
        const { result } = renderHook(() => useWallet());
        expect(result.current.installed).toBe(false);
        await expect(result.current.connect()).rejects.toThrow('MetaMask is not installed in this browser.');
    });

    it('does not open MetaMask on load, and connects on request', async () => {
        const eth = installFakeEthereum({ chainId: 31337 });
        const { result } = renderHook(() => useWallet());
        await waitFor(() => expect(result.current.chainId).toBe(31337));
        expect(result.current.account).toBeNull();
        expect(eth.request).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'eth_requestAccounts' }));

        await act(() => result.current.connect());
        expect(result.current.account).toBe('0x70997970c51812dc3a010c7d01b50e0d17dc79c8');
    });

    it('follows account and network changes made inside MetaMask', async () => {
        const eth = installFakeEthereum();
        const { result } = renderHook(() => useWallet());
        await waitFor(() => expect(result.current.chainId).toBe(11155111));
        act(() => eth.emit('accountsChanged', ['0xABCDEF0000000000000000000000000000000001']));
        act(() => eth.emit('chainChanged', '0x7a69'));
        expect(result.current.account).toBe('0xabcdef0000000000000000000000000000000001');
        expect(result.current.chainId).toBe(31337);
    });

    it('adds the network when MetaMask does not know it (4902)', async () => {
        const eth = installFakeEthereum({
            chainId: 1,
            overrides: {
                wallet_switchEthereumChain: () => {
                    throw rpcError(4902);
                },
            },
        });
        const { result } = renderHook(() => useWallet());
        await act(() => result.current.switchNetwork(31337));
        expect(eth.request).toHaveBeenCalledWith({
            method: 'wallet_addEthereumChain',
            params: [expect.objectContaining({ chainId: '0x7a69', chainName: 'Hardhat Local', rpcUrls: ['http://127.0.0.1:8545'] })],
        });
        expect(result.current.chainId).toBe(31337);
    });

    it('signs the UTF-8 message as hex with personal_sign', async () => {
        const eth = installFakeEthereum();
        const { result } = renderHook(() => useWallet());
        const signature = await result.current.signMessage('Hi', '0xabc');
        expect(signature).toMatch(/^0x(ab){65}$/);
        expect(eth.request).toHaveBeenCalledWith({ method: 'personal_sign', params: ['0x4869', '0xabc'] });
    });

    it('explains a cancelled request in plain English', async () => {
        installFakeEthereum({
            overrides: {
                personal_sign: () => {
                    throw rpcError(4001, 'User denied message signature.');
                },
            },
        });
        const { result } = renderHook(() => useWallet());
        await expect(result.current.signMessage('Hi', '0xabc')).rejects.toThrow('You cancelled the request in MetaMask. Nothing was changed.');
    });
});

describe('toWalletError', () => {
    it('maps the common MetaMask failures', () => {
        expect(toWalletError(rpcError(-32002)).message).toMatch(/already waiting/);
        expect(toWalletError(rpcError(4100)).message).toMatch(/locked/);
        expect(toWalletError({ code: 'ACTION_REJECTED' }).message).toMatch(/cancelled/);
        expect(toWalletError(new Error('insufficient funds for gas * price + value')).message).toMatch(/enough test funds/);
        expect(toWalletError({ info: { error: { code: 4001 } } }).message).toMatch(/cancelled/);
    });
});
