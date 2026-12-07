import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { FileUpload, formatBytes } from '@/components/common/FileUpload';
import { Button } from '@/components/ui/button';
import { useMetaOptions } from '@/features/meta/hooks';
import { toApiError } from '@/lib/api/errors';
import { shortHash } from '@/lib/utils';
import type { Campaign } from '@/types/campaign';
import type { DocumentInfo } from '@/types/organization';
import { useCampaignFiles } from './hooks';

interface Section {
    type: 'cover_image' | 'gallery_image' | 'campaign_support';
    label: string;
    hint: string;
    docs: DocumentInfo[];
    max: number;
    images: boolean;
    visibility: 'public' | 'private';
}

/**
 * Upload on choose (the draft already exists, Q98). Files can be removed only
 * while the campaign is a draft or rejected (Q105); supporting documents are
 * locked once approved because their hash is on-chain.
 */
export function CampaignFiles({ campaign, editable }: { campaign: Campaign; editable: boolean }) {
    const { data: meta } = useMetaOptions();
    const { upload, remove } = useCampaignFiles(campaign.id);
    const maxKb = meta?.uploads.max_kb ?? 5120;
    const live = !editable;

    const sections: Section[] = [
        {
            type: 'cover_image',
            label: 'Cover image',
            hint: 'Required. Shown on the campaign card. A new cover replaces the old one.',
            docs: campaign.cover_image ? [campaign.cover_image] : [],
            max: 1,
            images: true,
            visibility: 'public',
        },
        { type: 'gallery_image', label: 'Gallery (up to 5)', hint: 'Optional photos of the need.', docs: campaign.gallery ?? [], max: 5, images: true, visibility: 'public' },
    ];
    if (!live) {
        sections.push({
            type: 'campaign_support',
            label: 'Supporting documents',
            hint: 'At least one, e.g. a quotation. Only the admin sees them; their fingerprint is recorded on-chain and they are locked after approval.',
            docs: campaign.supporting_documents ?? [],
            max: 10,
            images: false,
            visibility: 'private',
        });
    }

    const onChoose = async (type: Section['type'], files: File[]) => {
        for (const file of files) {
            try {
                await upload.mutateAsync({ type, file });
                toast.success(`${file.name} uploaded.`);
            } catch (e) {
                toast.error(toApiError(e).message);
            }
        }
    };

    return (
        <div className="grid gap-6">
            {sections.map((s) => (
                <section key={s.type} className="grid gap-3">
                    {s.docs.length > 0 && (
                        <ul className="grid gap-2" aria-label={`${s.label} uploaded`}>
                            {s.docs.map((d) => (
                                <li key={d.id} className="flex items-center gap-3 rounded-md border bg-background px-3 py-2 text-sm">
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate font-medium">{d.original_name}</span>
                                        <span className="text-xs text-muted-foreground">
                                            {formatBytes(d.size_bytes)} · SHA-256 {shortHash(d.sha256, 8, 6)}
                                        </span>
                                    </span>
                                    {editable && (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            className="text-destructive"
                                            aria-label={`Remove ${d.original_name}`}
                                            disabled={remove.isPending}
                                            onClick={() =>
                                                remove.mutate(d.id, {
                                                    onSuccess: () => toast.success('File removed.'),
                                                    onError: (e) => toast.error(toApiError(e).message),
                                                })
                                            }
                                        >
                                            <Trash2 aria-hidden />
                                        </Button>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                    {(s.type === 'cover_image' || s.docs.length < s.max) && (
                        <FileUpload
                            label={s.label}
                            files={[]}
                            onChange={(files) => void onChoose(s.type, files)}
                            rules={{ extensions: s.images ? ['jpg', 'jpeg', 'png'] : (meta?.uploads.mimes ?? ['pdf', 'jpg', 'jpeg', 'png']), maxKb, maxFiles: s.max === 1 ? 1 : s.max - s.docs.length }}
                            hint={s.hint}
                            required={s.type !== 'gallery_image'}
                            visibility={s.visibility}
                        />
                    )}
                </section>
            ))}
            {upload.isPending && (
                <p role="status" className="text-sm text-muted-foreground">
                    Uploading…
                </p>
            )}
        </div>
    );
}
