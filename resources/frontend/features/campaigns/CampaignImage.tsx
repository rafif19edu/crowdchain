import { cn } from '@/lib/utils';
import type { DocumentInfo } from '@/types/organization';
import { useDocumentUrl } from './hooks';

/**
 * Campaign or premises image through a signed URL (Q101). While it loads, or
 * if there is no image, a purple panel with the initials is shown instead.
 */
export function CampaignImage({ image, title, className }: { image: DocumentInfo | null | undefined; title: string; className?: string }) {
    const url = useDocumentUrl(image?.id);
    const initials = title
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase())
        .join('');

    if (url.data?.url) {
        return <img src={url.data.url} alt={title} loading="lazy" className={cn('h-full w-full object-cover', className)} />;
    }

    return (
        <div role="img" aria-label={title} className={cn('flex h-full w-full items-center justify-center bg-gradient-to-br from-primary to-brand-night', className)}>
            <span className="font-display text-3xl font-extrabold text-white/90" aria-hidden>
                {initials}
            </span>
        </div>
    );
}
