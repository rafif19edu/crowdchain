import { HandHeart, Sparkles } from 'lucide-react';
import { AnimatePresence, m } from 'motion/react';
import { useEthMyrRate } from '@/features/meta/hooks';
import { stageNumber } from '@/features/campaigns/StageList';
import { activeStage } from '@/features/campaigns/stageFunding';
import { myrToWei, weiToMyr } from '@/lib/money';
import type { Campaign } from '@/types/campaign';

const COINS = [0, 1, 2, 3, 4];

/**
 * Left half of the donate section: shows, live, what the chosen amount does to
 * the active milestone. A pulsing "ghost" segment grows on the bar as the amount
 * changes and a few coins drop into it. Every number comes from the campaign
 * data; there is no countdown or made-up urgency. Needs a Motion LazyMotion parent.
 */
export function ImpactMeter({ campaign, myr }: { campaign: Campaign; myr: string }) {
    const rate = useEthMyrRate().data?.myr_per_eth;
    const active = activeStage(campaign);
    const valid = /^\d+(\.\d{1,2})?$/.test(myr.trim()) && Number(myr) > 0;

    if (!active || !rate) return null;

    const { stage, amountWei, filledWei } = active;
    const leftWei = amountWei - filledWei;
    const giftWei = valid ? BigInt(myrToWei(myr.trim(), rate)) : 0n;
    const intoStage = giftWei > leftWei ? leftWei : giftWei;
    const filledPct = amountWei > 0n ? Number((filledWei * 1000n) / amountWei) / 10 : 0;
    const giftPct = amountWei > 0n ? Number((intoStage * 1000n) / amountWei) / 10 : 0;
    const completes = giftWei >= leftWei && leftWei > 0n;
    const shareOfLeft = leftWei > 0n ? Math.min(100, Number((giftWei * 100n) / leftWei)) : 0;
    const title = campaign.type === 'weekly' ? `Week ${stageNumber(stage.sequence)}` : stage.title;

    return (
        <div className="relative grid content-start gap-5 overflow-hidden rounded-2xl border border-cc-magenta/30 bg-gradient-to-br from-cc-violet/60 via-cc-deep to-cc-deep p-6">
            <div aria-hidden className="motion-loop pointer-events-none absolute -top-16 -right-16 size-56 animate-pulse rounded-full bg-cc-magenta/25 blur-3xl" />

            <div className="relative grid gap-1">
                <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-cc-glow uppercase">
                    <Sparkles className="size-4" aria-hidden />
                    Your impact
                </p>
                <h3 className="text-xl leading-snug font-bold text-white">
                    Your donation goes to milestone {stageNumber(stage.sequence)}: <span className="text-brand-gradient">{title}</span>
                </h3>
            </div>

            <div className="relative h-24">
                {/* Coins drop into the bar each time the amount changes. */}
                <AnimatePresence>
                    {valid &&
                        COINS.map((i) => (
                            <m.span
                                key={`${myr}-${i}`}
                                aria-hidden
                                className="absolute top-0 flex size-5 items-center justify-center rounded-full bg-gradient-to-br from-amber-200 to-amber-500 text-[10px] font-black text-amber-900 shadow-[0_0_10px_rgba(251,191,36,0.7)]"
                                style={{ left: `calc(${Math.min(filledPct + giftPct / 2, 96)}% - 10px + ${(i - 2) * 14}px)` }}
                                initial={{ y: -10, opacity: 0, scale: 0.6 }}
                                animate={{ y: 52, opacity: [0, 1, 1, 0], scale: 1 }}
                                exit={{ opacity: 0 }}
                                transition={{ duration: 0.9, delay: i * 0.08, ease: 'easeIn' }}
                            >
                                RM
                            </m.span>
                        ))}
                </AnimatePresence>
                <div className="absolute inset-x-0 bottom-0 grid gap-2">
                    <div className="relative h-5 overflow-hidden rounded-full bg-white/10 ring-1 ring-white/15">
                        <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-cc-purple to-cc-magenta" style={{ width: `${filledPct}%` }} />
                        <m.div
                            className="motion-loop absolute inset-y-0 animate-[cc-ghost_1.6s_ease-in-out_infinite] rounded-r-full bg-[repeating-linear-gradient(135deg,var(--cc-glow)_0_6px,#f5b8ff_6px_12px)]"
                            style={{ left: `${filledPct}%` }}
                            animate={{ width: `${giftPct}%` }}
                            transition={{ type: 'spring', stiffness: 120, damping: 18 }}
                        />
                    </div>
                    <div className="flex justify-between text-xs text-muted-foreground">
                        <span>
                            <span className="inline-block size-2 rounded-full bg-cc-magenta" /> Donated already
                        </span>
                        <span>
                            <span className="inline-block size-2 rounded-full bg-cc-glow" /> Your donation
                        </span>
                    </div>
                </div>
            </div>

            <AnimatePresence mode="wait">
                <m.p
                    key={valid ? (completes ? 'done' : myr) : 'none'}
                    className="relative flex items-start gap-2 text-lg leading-snug font-semibold text-white"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.25 }}
                    aria-live="polite"
                >
                    <HandHeart className="mt-0.5 size-6 shrink-0 text-cc-glow" aria-hidden />
                    {!valid
                        ? 'Pick an amount to see what it does.'
                        : completes
                          ? `RM ${myr} completes this milestone. The organisation can then ask for it to be released.`
                          : `RM ${myr} covers ${shareOfLeft}% of what is still needed for “${title}”.`}
                </m.p>
            </AnimatePresence>

            <div className="relative grid grid-cols-3 gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-center">
                <div className="grid gap-0.5">
                    <span className="font-display text-2xl font-bold text-white/70">{Math.floor(filledPct)}%</span>
                    <span className="text-xs text-muted-foreground">milestone now</span>
                </div>
                <div className="grid place-items-center text-2xl text-cc-glow" aria-hidden>
                    →
                </div>
                <div className="grid gap-0.5">
                    <m.span key={myr} className="font-display text-2xl font-bold text-brand-gradient" initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
                        {Math.min(100, Math.floor(filledPct + giftPct))}%
                    </m.span>
                    <span className="text-xs text-muted-foreground">after your donation</span>
                </div>
            </div>

            <p className="relative text-sm text-muted-foreground">
                ≈ RM {weiToMyr(leftWei, rate)} still needed for this milestone. Funds stay in the escrow contract until the admin releases them, and every release needs proof of spending.
            </p>
        </div>
    );
}
