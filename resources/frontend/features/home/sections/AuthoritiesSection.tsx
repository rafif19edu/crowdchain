import { BadgeCheck, FileCheck2, Landmark, LockKeyhole } from 'lucide-react';
import { Reveal } from '@/components/motion/Reveal';
import { cn } from '@/lib/utils';

interface Authority {
    /** Short name shown on the tile. */
    short: string;
    /** Full name in Malay. */
    name: string;
    /** Emblem under public/images/authorities/ (cropped from the official logos). Without one, a text badge stands in. */
    logo?: string;
}

const logo = (file: string) => `/images/authorities/${file}.png`;

/** JKM plus each state's Islamic Religious Council. */
const AUTHORITIES: Authority[] = [
    { short: 'JKM', name: 'Jabatan Kebajikan Masyarakat', logo: logo('jkm') },
    { short: 'MAINJ', name: 'Majlis Agama Islam Negeri Johor', logo: logo('johor') },
    { short: 'MAIK', name: 'Majlis Agama Islam Negeri Kedah', logo: logo('kedah') },
    { short: 'MAIK', name: 'Majlis Agama Islam dan Adat Istiadat Melayu Kelantan', logo: logo('kelantan') },
    { short: 'MAIM', name: 'Majlis Agama Islam Melaka', logo: logo('melaka') },
    { short: 'MAINS', name: 'Majlis Agama Islam Negeri Sembilan', logo: logo('negeri-sembilan') },
    { short: 'MUIP', name: 'Majlis Ugama Islam dan Adat Resam Melayu Pahang', logo: logo('pahang') },
    { short: 'JAIPk', name: 'Jabatan Agama Islam Negeri Perak', logo: logo('perak') },
    { short: 'MAIPs', name: 'Majlis Agama Islam dan Adat Melayu Perlis', logo: logo('perlis') },
    { short: 'MAINPP', name: 'Majlis Agama Islam Negeri Pulau Pinang', logo: logo('pulau-pinang') },
    { short: 'MUIS', name: 'Majlis Ugama Islam Sabah', logo: logo('sabah') },
    { short: 'MIS', name: 'Majlis Islam Sarawak', logo: logo('sarawak') },
    { short: 'MAIS', name: 'Majlis Agama Islam Selangor', logo: logo('selangor') },
    { short: 'MAIDAM', name: 'Majlis Agama Islam dan Adat Melayu Terengganu', logo: logo('terengganu') },
    { short: 'MAIWP', name: 'Majlis Agama Islam Wilayah Persekutuan', logo: logo('wilayah') },
];

function LogoTile({ authority }: { authority: Authority }) {
    return (
        <li className="flex shrink-0 items-center gap-3 px-6" title={authority.name}>
            {authority.logo ? (
                <img src={authority.logo} alt="" className="h-14 w-auto max-w-[180px] object-contain drop-shadow-[0_0_1px_rgba(255,255,255,0.55)]" />
            ) : (
                <span className="flex size-14 items-center justify-center rounded-full border border-input text-xs font-black text-foreground">{authority.short}</span>
            )}
            <span className="grid text-left leading-tight">
                <span className="text-sm font-semibold text-foreground">{authority.short}</span>
                <span className="max-w-[170px] text-xs text-muted-foreground">{authority.name}</span>
            </span>
        </li>
    );
}

const POINTS = [
    { icon: BadgeCheck, label: 'Registered organisations only' },
    { icon: FileCheck2, label: 'Registration documents checked by the admin' },
    { icon: LockKeyhole, label: 'Donations held in an on-chain escrow' },
];

/**
 * Landing: the platform's scope (JKM- and MAIN-registered welfare organisations
 * only) with a logo marquee under a "Trusted by" title (ipin's choice, 2026-12-24). The marquee pauses on hover and stops with reduced motion.
 */
export function AuthoritiesSection() {
    const loop = [...AUTHORITIES, ...AUTHORITIES];

    return (
        <section aria-labelledby="scope-heading" className="relative overflow-hidden border-b border-border py-12">
            <div className="mx-auto grid max-w-[1280px] grid-cols-[minmax(0,1fr)] gap-8 px-4 sm:px-6">
                <Reveal className="grid justify-items-center gap-3 text-center">
                    <p className="flex items-center gap-2 text-sm font-semibold tracking-[0.18em] text-link uppercase">
                        <Landmark className="size-4" aria-hidden />
                        Trusted by
                    </p>
                    <h2 id="scope-heading" className="max-w-3xl text-[22px] leading-snug font-bold sm:text-[28px]">
                        CrowdChain is only for organisations registered with <span className="text-brand-gradient">JKM</span> or a state{' '}
                        <span className="text-brand-gradient">Islamic Religious Council (MAIN)</span>.
                    </h2>
                    <p className="max-w-2xl text-muted-foreground">Every organisation&apos;s registration is checked by our admin before it can raise funds.</p>
                </Reveal>

                <div className="group relative min-w-0 overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]">
                    <ul className="motion-loop flex w-max animate-[cc-marquee_35s_linear_infinite] items-center group-hover:[animation-play-state:paused]" aria-label="Registration authorities">
                        {loop.map((a, i) => (
                            <LogoTile key={`${a.name}-${i}`} authority={a} />
                        ))}
                    </ul>
                </div>

                <ul className={cn('mx-auto flex flex-wrap justify-center gap-x-8 gap-y-3 text-sm')}>
                    {POINTS.map(({ icon: Icon, label }) => (
                        <li key={label} className="flex items-center gap-2 text-foreground/90">
                            <Icon className="size-4 text-link" aria-hidden />
                            {label}
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
}
