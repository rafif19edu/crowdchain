import type { Campaign } from '@/types/campaign';

/**
 * Encouraging lines on the donate card (D-127). One is picked at random each time the card opens; every number
 * comes from the campaign itself, so nothing is invented.
 */

/** Lines above the "Donate now" button. `amount` is the RM amount the donor has chosen, already formatted. */
export function donateAppeals(campaign: Campaign, amount: string | null, minMyr: number): string[] {
    const org = campaign.organization?.name;
    const donors = campaign.donors_count ?? 0;
    const people = campaign.organization?.beneficiaries_count ?? 0;
    const lines: string[] = [];
    if (amount && campaign.type === 'project') lines.push(`Your RM ${amount} could help release the next milestone.`);
    if (org) lines.push(`Every ringgit brings ${org} one step closer.`);
    if (donors >= 2) lines.push(`Small gifts add up. ${donors} people have already helped.`);
    if (org && people > 0) lines.push(`Stand with the ${people} people ${org} cares for.`);
    lines.push(`No gift is too small. Every RM ${minMyr} counts.`);
    lines.push('Your kindness today becomes their smile tomorrow.');
    return lines;
}

/** Headline after a confirmed donation. */
export function thankYouLines(firstName: string): string[] {
    return [
        `Thank you, ${firstName}! You just made a real difference.`,
        `You're amazing, ${firstName}! Every ringgit counts.`,
        `${firstName}, you just brought this campaign closer to its goal.`,
    ];
}

export const SHARE_LINES = ['Share this campaign. One share can bring another donor.', "Tell a friend. Kindness grows when it's shared."];

/** Pick one line with a number from 0 to 1 that stays the same while the card is open. */
export function pickLine(lines: readonly string[], seed: number): string {
    return lines[Math.min(lines.length - 1, Math.floor(seed * lines.length))]!;
}

export function whatsappShareUrl(title: string, url: string): string {
    return `https://wa.me/?text=${encodeURIComponent(`${title}\n${url}`)}`;
}
