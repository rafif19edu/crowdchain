import { m, useReducedMotion } from 'motion/react';
import { LogoMark } from '@/components/brand/LogoMark';
import { useMetaOptions } from '@/features/meta/hooks';
import { networkName } from '@/lib/web3/network';
import type { ChainActivity } from '../hooks';
import { ContractCard, DonationTxCard } from './FloatingTxCard';

/**
 * Hero art: the cube mark on a glowing orbit of chain blocks, with floating cards
 * that show real data only (the escrow contract and the latest confirmed
 * donations). With no data yet, only the art is shown.
 */
export function HeroChainVisual({ activity }: { activity: ChainActivity[] }) {
    const reduce = useReducedMotion();
    const { data: meta } = useMetaOptions();
    const contract = meta?.chain.contract_address;
    const [first, second] = activity;

    return (
        <div className="relative mx-auto aspect-square w-full max-w-[520px]" aria-label="Live on-chain activity" role="group">
            {/* Glow */}
            <div className="absolute inset-[12%] rounded-full bg-[radial-gradient(circle,rgba(192,38,211,0.45),rgba(128,0,160,0.15)_45%,transparent_70%)] blur-2xl" aria-hidden />

            {/* Orbits with chain blocks */}
            <m.svg
                viewBox="0 0 400 400"
                className="absolute inset-0 size-full"
                aria-hidden
                animate={reduce ? undefined : { rotate: 360 }}
                transition={{ duration: 80, repeat: Infinity, ease: 'linear' }}
            >
                <defs>
                    <linearGradient id="hero-orbit" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0" stopColor="#E879F9" stopOpacity="0.7" />
                        <stop offset="1" stopColor="#8000A0" stopOpacity="0.1" />
                    </linearGradient>
                </defs>
                <circle cx="200" cy="200" r="170" fill="none" stroke="url(#hero-orbit)" strokeWidth="1" strokeDasharray="2 8" />
                <circle cx="200" cy="200" r="128" fill="none" stroke="var(--border)" strokeWidth="1" />
                {[0, 72, 144, 216, 288].map((deg) => {
                    const rad = (deg * Math.PI) / 180;
                    const x = 200 + 170 * Math.cos(rad);
                    const y = 200 + 170 * Math.sin(rad);
                    return <rect key={deg} x={x - 7} y={y - 7} width="14" height="14" rx="3" transform={`rotate(45 ${x} ${y})`} fill="var(--background)" stroke="#E879F9" strokeOpacity="0.8" />;
                })}
                {[36, 180, 252].map((deg) => {
                    const rad = (deg * Math.PI) / 180;
                    return <circle key={deg} cx={200 + 128 * Math.cos(rad)} cy={200 + 128 * Math.sin(rad)} r="3" fill="#C026D3" />;
                })}
            </m.svg>

            {/* Mark */}
            <m.div
                className="absolute inset-0 flex items-center justify-center"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={reduce ? { opacity: 1, scale: 1 } : { opacity: 1, scale: 1, y: [0, -12, 0] }}
                transition={reduce ? { duration: 0.5 } : { opacity: { duration: 0.8 }, scale: { duration: 0.8 }, y: { duration: 7, repeat: Infinity, ease: 'easeInOut' } }}
            >
                <LogoMark className="w-[34%] drop-shadow-[0_24px_60px_rgba(232,121,249,0.45)]" />
            </m.div>

            {/* Real data only */}
            {contract && meta && <ContractCard address={contract} network={networkName(meta.chain.chain_id)} className="absolute top-[4%] left-0 sm:-left-4" delay={0.3} />}
            {first && <DonationTxCard activity={first} className="absolute right-0 bottom-[10%] sm:-right-4" delay={0.6} />}
            {second && <DonationTxCard activity={second} className="absolute bottom-[-2%] left-[6%] hidden lg:block" delay={0.9} />}
        </div>
    );
}
