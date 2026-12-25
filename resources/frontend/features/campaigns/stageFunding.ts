import type { Campaign, Stage } from '@/types/campaign';

export interface StageFunding {
    stage: Stage;
    /** Wei of this stage already covered by donations. */
    filledWei: bigint;
    amountWei: bigint;
    /** 0–100, rounded down. */
    pct: number;
    /** Donations cover this stage and every stage before it. */
    funded: boolean;
    /** The first stage that is not yet fully funded: where a new donation goes. */
    active: boolean;
}

/**
 * Splits the raised amount over the milestones in order (the contract releases
 * a milestone once the cumulative amount up to it is covered). Stage i is
 * filled by min(max(raised − sum of earlier stages, 0), amount_i).
 */
export function stageFunding(campaign: Campaign, stages: Stage[] = campaign.stages ?? []): StageFunding[] {
    let left = BigInt(campaign.raised.wei ?? '0');
    let activeFound = false;
    return stages.map((stage) => {
        const amountWei = BigInt(stage.amount_wei ?? '0');
        const filledWei = left <= 0n ? 0n : left >= amountWei ? amountWei : left;
        left -= filledWei;
        const funded = amountWei > 0n && filledWei === amountWei;
        const live = stage.status !== 'unfunded' && stage.status !== 'cancelled';
        const active = !activeFound && !funded && live;
        if (active) activeFound = true;
        return { stage, filledWei, amountWei, pct: amountWei > 0n ? Number((filledWei * 100n) / amountWei) : 0, funded, active };
    });
}

/** The milestone a new donation fills, or null when every milestone is covered. */
export function activeStage(campaign: Campaign): StageFunding | null {
    if (campaign.type === 'weekly') {
        // Weeks are paid from the escrow balance on their day; the next pending week is filling now.
        const stage = (campaign.stages ?? []).find((s) => s.status === 'pending' || s.status === 'release_requested');
        if (!stage) return null;
        const escrow = BigInt(campaign.raised.wei ?? '0') - BigInt(campaign.released.wei ?? '0');
        const amountWei = BigInt(stage.amount_wei ?? '0');
        const filledWei = escrow <= 0n ? 0n : escrow >= amountWei ? amountWei : escrow;
        const funded = amountWei > 0n && filledWei === amountWei;
        return { stage, filledWei, amountWei, pct: amountWei > 0n ? Number((filledWei * 100n) / amountWei) : 0, funded, active: true };
    }
    return stageFunding(campaign).find((s) => s.active) ?? null;
}

/** Scrolls to the donate section at the bottom of the campaign page. */
export function scrollToDonate() {
    document.getElementById('donate')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
