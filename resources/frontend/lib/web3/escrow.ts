import { BrowserProvider, Contract, type ContractTransactionResponse, Interface } from 'ethers';
import artifact from './abi/CrowdChainEscrow.json';
import { getEthereum } from './provider';
import { WalletError, toWalletError } from './errors';

export const escrowInterface = new Interface(artifact.abi);

/**
 * Custom errors of CrowdChainEscrow (contracts/contracts/CrowdChainEscrow.sol)
 * in plain English (NFR-USE-05). Unknown errors fall back to the raw name.
 */
export const CONTRACT_ERRORS: Record<string, string> = {
    GoalExceeded: 'This amount is more than the campaign still needs. Choose a smaller amount.',
    DeadlinePassed: 'This campaign has ended and no longer accepts donations.',
    InvalidState: 'The campaign is not in a state that allows this action.',
    ZeroAmount: 'The amount must be more than zero.',
    CampaignNotFound: 'This campaign does not exist on the blockchain yet.',
    CampaignExists: 'This campaign has already been created on the blockchain.',
    InvalidFundraiser: "The fundraiser's wallet address is not valid.",
    InvalidStages: 'The stage amounts are not valid.',
    InvalidSchedule: 'The weekly release dates are not valid.',
    InvalidDeadline: 'The deadline is not valid.',
    DeadlineNotReached: 'The campaign deadline has not been reached yet.',
    AlreadyExtended: 'This campaign has already been extended once.',
    GoalAlreadyReached: 'The campaign goal has already been reached.',
    WrongStage: 'This is not the next stage to release.',
    StageNotDue: 'This week is not due for release yet.',
    StageNotFundable: 'The escrow does not hold enough for this stage.',
    ProofOutstanding: 'The proof for the previous stage must be recorded first.',
    InsufficientEscrow: 'The escrow does not hold enough for this action.',
    EscrowSufficient: 'The escrow holds enough; the stage cannot be marked unfunded.',
    ProofAlreadyRecorded: 'The proof for this stage is already recorded.',
    InvalidProof: 'The proof hash is not valid.',
    NothingToRefund: 'There is nothing to refund to this wallet.',
    TransferFailed: 'The transfer failed. Please try again.',
    EnforcedPause: 'Blockchain actions are paused by the CrowdChain admin. Please try again later.',
    ExpectedPause: 'The contract is not paused.',
    OwnableUnauthorizedAccount: 'Only the CrowdChain admin wallet can do this.',
    OwnableInvalidOwner: 'That is not a valid owner address.',
    ReentrancyGuardReentrantCall: 'The transaction was refused for safety reasons.',
};

/** The custom error name inside an ethers error (or its revert data), if any. */
export function contractErrorName(error: unknown): string | null {
    if (typeof error !== 'object' || error === null) return null;
    const e = error as { revert?: { name?: string }; data?: unknown; info?: { error?: { data?: unknown } }; error?: { data?: unknown } };
    if (e.revert?.name) return e.revert.name;
    for (const data of [e.data, e.info?.error?.data, e.error?.data]) {
        const hex = typeof data === 'string' ? data : typeof data === 'object' && data && 'data' in data ? (data as { data: unknown }).data : null;
        if (typeof hex === 'string' && hex.startsWith('0x') && hex.length >= 10) {
            try {
                const parsed = escrowInterface.parseError(hex);
                if (parsed) return parsed.name;
            } catch {
                // not one of our errors
            }
        }
    }
    return null;
}

/** MetaMask, network and contract failures as one plain-English WalletError. */
export function toTxError(error: unknown): WalletError {
    const name = contractErrorName(error);
    if (name) return new WalletError(CONTRACT_ERRORS[name] ?? `The contract refused the transaction (${name}).`, name);
    return toWalletError(error);
}

async function escrow(contractAddress: string): Promise<Contract> {
    const ethereum = getEthereum();
    if (!ethereum) throw new WalletError('MetaMask is not installed in this browser.');
    const provider = new BrowserProvider(ethereum);
    const signer = await provider.getSigner();
    return new Contract(contractAddress, artifact.abi, signer);
}

/**
 * Send donate(id) with `wei` attached. Resolves as soon as MetaMask has sent the
 * transaction (the hash is known); call waitForReceipt to wait for the block.
 */
export async function sendDonation(contractAddress: string, campaignId: number, wei: string): Promise<ContractTransactionResponse> {
    try {
        const contract = await escrow(contractAddress);
        return (await contract.getFunction('donate')(campaignId, { value: BigInt(wei) })) as ContractTransactionResponse;
    } catch (error) {
        throw toTxError(error);
    }
}

/** Admin only: createCampaign(...) with the parameters the server prepared (Q100, D-90). */
export async function sendCreateCampaign(
    contractAddress: string,
    p: { id: number; fundraiser: string; ctype: number; deadline: number; amounts: string[]; times: number[]; docs_hash: string },
): Promise<ContractTransactionResponse> {
    try {
        const contract = await escrow(contractAddress);
        return (await contract.getFunction('createCampaign')(
            p.id,
            p.fundraiser,
            p.ctype,
            p.deadline,
            p.amounts.map((a) => BigInt(a)),
            p.times,
            p.docs_hash,
        )) as ContractTransactionResponse;
    } catch (error) {
        throw toTxError(error);
    }
}

/** Admin only: recordProof(id, stage, proofHash) — D-69, FR-PP-05. */
export async function sendRecordProof(contractAddress: string, p: { id: number; stage: number; proof_hash: string }): Promise<ContractTransactionResponse> {
    try {
        const contract = await escrow(contractAddress);
        return (await contract.getFunction('recordProof')(p.id, p.stage, p.proof_hash)) as ContractTransactionResponse;
    } catch (error) {
        throw toTxError(error);
    }
}

/** Escrow functions signed from the SPA in F4: the admin's (onlyOwner, except finalize) and the donor's claimRefund. */
export type EscrowCall =
    | { fn: 'releaseStage'; args: [id: number, stage: number] }
    | { fn: 'markUnfunded'; args: [id: number, stage: number] }
    | { fn: 'finalize'; args: [id: number] }
    | { fn: 'extendDeadline'; args: [id: number] }
    | { fn: 'cancelCampaign'; args: [id: number] }
    | { fn: 'pause'; args: [] }
    | { fn: 'unpause'; args: [] }
    // Donors: pull their own refund (pull pattern, D-04).
    | { fn: 'claimRefund'; args: [id: number] };

export async function sendEscrowCall(contractAddress: string, call: EscrowCall): Promise<ContractTransactionResponse> {
    try {
        const contract = await escrow(contractAddress);
        return (await contract.getFunction(call.fn)(...call.args)) as ContractTransactionResponse;
    } catch (error) {
        throw toTxError(error);
    }
}

/** Wait for one confirmation (Q99). A reverted transaction becomes a plain-English error. */
export async function waitForReceipt(tx: ContractTransactionResponse): Promise<{ hash: string; blockNumber: number }> {
    try {
        const receipt = await tx.wait(1);
        if (!receipt || receipt.status !== 1) throw new WalletError('The transaction failed on the blockchain. No money was taken except the gas fee.');
        return { hash: receipt.hash, blockNumber: receipt.blockNumber };
    } catch (error) {
        throw toTxError(error);
    }
}
