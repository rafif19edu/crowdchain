import { describe, expect, it } from 'vitest';
import { makeCampaign } from '@/test/fixtures';
import { donateAppeals, pickLine, SHARE_LINES, thankYouLines, whatsappShareUrl } from './appeals';

describe('Donate card lines (D-127)', () => {
    const org = { name: 'Rumah Sejahtera Kuantan', beneficiaries_count: 32 };

    it('fills every number from the campaign and leaves out lines it has no data for', () => {
        const base = makeCampaign({ type: 'project', donors_count: 3 });
        const c = { ...base, organization: { ...base.organization!, ...org } };
        const lines = donateAppeals(c, '50.00', 5);
        expect(lines).toContain('Your RM 50.00 could help release the next milestone.');
        expect(lines).toContain('Every ringgit brings Rumah Sejahtera Kuantan one step closer.');
        expect(lines).toContain('Small gifts add up. 3 people have already helped.');
        expect(lines).toContain('Stand with the 32 people Rumah Sejahtera Kuantan cares for.');
        expect(lines).toContain('No gift is too small. Every RM 5 counts.');

        const fresh = donateAppeals(makeCampaign({ type: 'weekly', donors_count: 1, organization: undefined }), '50.00', 5);
        expect(fresh.join(' ')).not.toMatch(/milestone|people have already|one step closer|ETH/);
    });

    it('thanks the donor by first name and picks a line from the seed', () => {
        expect(thankYouLines('Nurul')[0]).toBe('Thank you, Nurul! You just made a real difference.');
        expect(pickLine(SHARE_LINES, 0)).toBe(SHARE_LINES[0]);
        expect(pickLine(SHARE_LINES, 0.99)).toBe(SHARE_LINES[1]);
    });

    it('builds a WhatsApp link with the title and campaign address', () => {
        expect(whatsappShareUrl('Sudut bacaan', 'https://x.test/campaigns/1/a')).toBe('https://wa.me/?text=Sudut%20bacaan%0Ahttps%3A%2F%2Fx.test%2Fcampaigns%2F1%2Fa');
    });
});
