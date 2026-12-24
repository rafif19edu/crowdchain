import { CalendarPlus, RotateCcw, Scale, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDialog, ReasonDialog } from '@/components/common/ActionDialogs';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StageList, stageNumber } from '@/features/campaigns/StageList';
import { formatMyr, formatRm } from '@/lib/money';
import { formatDate } from '@/lib/utils';
import type { Campaign, Stage } from '@/types/campaign';
import { ChainActionDialog, type PreparedAction } from './ChainActionDialog';
import { CancelCampaign } from './CancelCampaign';
import { confirmExtension, confirmFinalize, confirmStage, fetchStageParams, useRefreshAdmin, useRejectExtension, useRestoreCampaign } from './hooks';

type Open = { kind: 'stage'; sequence: number } | { kind: 'settle' } | { kind: 'extend' } | null;

/** The next stage that can be released or marked unfunded (the contract releases in order). */
function nextStage(stages: Stage[]): Stage | undefined {
    return stages.find((s) => s.status === 'pending' || s.status === 'release_requested');
}

/**
 * Admin operations on a live campaign (S13, FR-FR-04 to FR-FR-08, FR-CC-15):
 * release or mark unfunded the next stage, settle an ended project, and
 * approve or reject the one deadline extension. Rules come from the server (Q117).
 */
export function CampaignOperations({ campaign }: { campaign: Campaign }) {
    const [params, setParams] = useSearchParams();
    const refresh = useRefreshAdmin();
    const rejectExtension = useRejectExtension(campaign.id);
    const [open, setOpen] = useState<Open>(null);
    const [rejecting, setRejecting] = useState(false);
    const [restoring, setRestoring] = useState(false);
    const restore = useRestoreCampaign(campaign.id);
    const stages = campaign.stages ?? [];
    const next = nextStage(stages);
    const extensionPending = campaign.extension_request?.status === 'pending';
    const live = ['active', 'funded', 'under_review'].includes(campaign.status);

    // Pending Actions links here with ?release=<n> or ?settle=1 to open the dialog directly (Q116).
    useEffect(() => {
        const release = params.get('release');
        if (release !== null && /^\d+$/.test(release)) setOpen({ kind: 'stage', sequence: Number(release) });
        else if (params.get('settle') === '1') setOpen({ kind: 'settle' });
    }, [params]);

    const close = (completed: boolean) => {
        setOpen(null);
        if (params.has('release') || params.has('settle')) {
            const p = new URLSearchParams(params);
            p.delete('release');
            p.delete('settle');
            setParams(p, { replace: true });
        }
        if (completed) refresh();
    };

    const rate = campaign.rate_myr_per_eth;
    const rm = (wei: string) => (rate ? formatRm(wei, rate) : '—');

    const label = (s: { sequence: number; title: string }) => (campaign.type === 'weekly' ? `Week ${stageNumber(s.sequence)}` : s.title);

    const prepareStage = async (sequence: number): Promise<PreparedAction> => {
        const p = await fetchStageParams(campaign.id, sequence);
        const stage = stages.find((s) => s.sequence === sequence);
        const unfunded = p.action === 'mark_unfunded';
        return {
            call: p.action === 'release' ? { fn: 'releaseStage', args: [p.id, p.stage] } : unfunded ? { fn: 'markUnfunded', args: [p.id, p.stage] } : null,
            summary: [
                ['Stage', `${stage ? label(stage) : `Stage ${stageNumber(sequence)}`} (index ${p.stage} on-chain)`],
                ['Amount', p.amount_myr ? `RM ${formatMyr(p.amount_myr)}` : rm(p.amount_wei)],
                ['Escrow balance', rm(p.escrow_wei)],
                ['Paid to', <code key="w" className="font-mono text-xs">{p.fundraiser}</code>],
            ],
            checks: unfunded ? undefined : p.checks,
            signLabel: unfunded ? 'Mark unfunded in MetaMask' : 'Release in MetaMask',
            confirm: (hash) => confirmStage(campaign.id, sequence, unfunded ? 'unfunded' : 'release', hash),
            successText: unfunded ? 'Week marked unfunded; its money stays for refunds.' : 'Released to the organisation wallet.',
        };
    };

    if (!live) return null;

    return (
        <>
            <Card>
                <CardHeader>
                    <CardTitle>{campaign.type === 'weekly' ? 'Weeks' : 'Milestones'} and releases</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4">
                    {campaign.awaiting_settlement && (
                        <Alert variant="warning">
                            <Scale aria-hidden />
                            <AlertTitle>The fundraising period has ended</AlertTitle>
                            <AlertDescription>
                                <p>Settle it so the contract decides which milestones can be funded and what goes back to donors.</p>
                                <Button size="sm" className="mt-2 w-fit" onClick={() => setOpen({ kind: 'settle' })}>
                                    Settle campaign
                                </Button>
                            </AlertDescription>
                        </Alert>
                    )}
                    <StageList
                        campaign={campaign}
                        stages={stages}
                        renderAction={(s) =>
                            next && s.sequence === next.sequence ? (
                                <Button size="sm" variant={s.status === 'release_requested' ? 'default' : 'outline'} className="mt-1 w-fit" onClick={() => setOpen({ kind: 'stage', sequence: s.sequence })}>
                                    <Send aria-hidden />
                                    {s.status === 'release_requested' ? 'Review release request' : 'Check release'}
                                </Button>
                            ) : null
                        }
                    />
                </CardContent>
            </Card>

            {campaign.status === 'under_review' && (
                <Alert variant="warning">
                    <AlertTitle>Placed under review</AlertTitle>
                    <AlertDescription>
                        <p>Donations and releases are frozen in CrowdChain while the case is checked. Restore it when the issue is resolved, or cancel it below.</p>
                        <Button size="sm" variant="outline" className="mt-2 w-fit" onClick={() => setRestoring(true)}>
                            <RotateCcw aria-hidden />
                            Restore campaign
                        </Button>
                    </AlertDescription>
                </Alert>
            )}

            {extensionPending && campaign.extension_request && (
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <CalendarPlus className="size-5 text-link" aria-hidden /> Extension requested
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-3 text-sm">
                        <p className="whitespace-pre-line">{campaign.extension_request.reason}</p>
                        <p className="text-muted-foreground">
                            Asks for {campaign.extension_request.requested_days} more day{campaign.extension_request.requested_days === 1 ? '' : 's'}. Current deadline {formatDate(campaign.deadline_at)}
                            {campaign.extension_request.proposed_deadline ? `, new deadline ${formatDate(new Date(campaign.extension_request.proposed_deadline * 1000).toISOString())}` : ''}.
                            {campaign.extensions_count ? ` Extended ${campaign.extensions_count} time${campaign.extensions_count === 1 ? '' : 's'} before.` : ''}
                        </p>
                        <div className="flex flex-wrap gap-2">
                            <Button size="sm" onClick={() => setOpen({ kind: 'extend' })}>
                                Approve extension
                            </Button>
                            <Button size="sm" variant="outline" className="text-destructive" onClick={() => setRejecting(true)}>
                                Reject
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            )}

            <Card className="border-destructive/30">
                <CardHeader>
                    <CardTitle>Cancel campaign</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-3 text-sm">
                    <p className="text-muted-foreground">Only when the organisation cannot or should not continue. Donors get back everything not yet released.</p>
                    <CancelCampaign campaign={campaign} />
                </CardContent>
            </Card>

            <ConfirmDialog
                open={restoring}
                onOpenChange={(o) => {
                    setRestoring(o);
                    if (!o) restore.reset();
                }}
                title="Restore this campaign?"
                description="It returns to the status it had before the review, and donations and releases continue."
                confirmLabel="Restore"
                pending={restore.isPending}
                error={restore.error}
                onConfirm={() =>
                    restore.mutate(undefined, {
                        onSuccess: (res) => {
                            setRestoring(false);
                            toast.success(res.message ?? 'Campaign restored.');
                            refresh();
                        },
                    })
                }
            />

            <ChainActionDialog
                open={open?.kind === 'stage'}
                onClose={close}
                title="Release a stage"
                description="The server checks the same rules as the contract. MetaMask opens only when every rule is met."
                prepare={() => prepareStage(open?.kind === 'stage' ? open.sequence : 0)}
            />
            <ChainActionDialog
                open={open?.kind === 'settle'}
                onClose={close}
                title="Settle this campaign"
                description="finalize() decides, from the money raised, which milestones are funded and moves the rest to the refund pool."
                prepare={async () => ({
                    call: { fn: 'finalize', args: [campaign.onchain_id!] },
                    summary: [
                        ['Campaign', `#${campaign.onchain_id}`],
                        ['Raised', `${rm(campaign.raised.wei ?? '0')} of ${rm(campaign.goal.wei ?? '0')}`],
                        ['Deadline', formatDate(campaign.deadline_at)],
                    ],
                    signLabel: 'Settle in MetaMask',
                    confirm: (hash) => confirmFinalize(campaign.id, hash),
                    successText: 'Campaign settled.',
                })}
            />
            <ChainActionDialog
                open={open?.kind === 'extend'}
                onClose={close}
                title="Approve the extension"
                description="extendDeadline() moves the deadline by the number of days the organisation asked for. A project can be extended as many times as needed while the goal is not reached."
                prepare={async () => {
                    const newDeadline = campaign.extension_request?.proposed_deadline;
                    if (!newDeadline) throw new Error('There is no pending extension request.');
                    return {
                        call: { fn: 'extendDeadline', args: [campaign.onchain_id!, newDeadline] },
                        summary: [
                            ['Campaign', `#${campaign.onchain_id}`],
                            ['Deadline now', formatDate(campaign.deadline_at)],
                            ['New deadline', formatDate(new Date(newDeadline * 1000).toISOString())],
                        ],
                        signLabel: 'Extend in MetaMask',
                        confirm: (hash) => confirmExtension(campaign.id, hash),
                        successText: `Deadline extended by ${campaign.extension_request?.requested_days} days.`,
                    };
                }}
            />
            <ReasonDialog
                minLength={10}
                open={rejecting}
                onOpenChange={(o) => {
                    setRejecting(o);
                    if (!o) rejectExtension.reset();
                }}
                title="Reject the extension?"
                description="The fundraiser sees your reason. The campaign keeps its current deadline."
                confirmLabel="Reject"
                pending={rejectExtension.isPending}
                error={rejectExtension.error}
                onSubmit={(reason) =>
                    rejectExtension.mutate(reason, {
                        onSuccess: (res) => {
                            setRejecting(false);
                            toast.success(res.message ?? 'Extension rejected.');
                        },
                    })
                }
            />
        </>
    );
}
