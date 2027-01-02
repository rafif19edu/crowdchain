import type * as React from 'react';
import { ArrowRight, CheckCircle2, Circle } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useMe } from '@/features/auth/hooks';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';
import { DonorOverview } from './DonorOverview';

interface Task {
    done: boolean;
    title: string;
    text: string;
    to: string;
    action: string;
    extra?: React.ReactNode;
}

/**
 * /dashboard — what to do next, from real account data (Q94 plan). The email
 * link lands here with ?verified=1 (Q95): show a toast, then tidy the URL.
 */
export function OverviewPage() {
    const { data: user } = useMe();
    const [params, setParams] = useSearchParams();
    const queryClient = useQueryClient();

    useEffect(() => {
        if (params.get('verified') !== '1') return;
        toast.success('Email verified. Thank you!');
        void queryClient.invalidateQueries({ queryKey: queryKeys.me });
        const next = new URLSearchParams(params);
        next.delete('verified');
        setParams(next, { replace: true });
    }, [params, setParams, queryClient]);

    if (!user) return null;

    const isFundraiser = user.role === 'fundraiser';
    const orgStatus = user.organization_status ?? null;

    const tasks: Task[] = [
        { done: user.email_verified, title: 'Verify your email', text: 'Open the link we emailed you.', to: '/verify-email', action: 'Verify email' },
        {
            done: !!user.wallet_address,
            title: 'Link your MetaMask wallet',
            text: isFundraiser ? 'Released funds are paid to this wallet.' : 'You donate and receive refunds with this wallet.',
            to: '/dashboard/profile',
            action: 'Link wallet',
        },
    ];

    if (isFundraiser) {
        tasks.push({
            done: orgStatus === 'verified',
            title: 'Get your organisation verified',
            text:
                orgStatus === 'pending'
                    ? 'Submitted — waiting for the admin.'
                    : orgStatus === 'rejected'
                      ? 'Not approved yet — see the reason and resubmit.'
                      : orgStatus === 'expired'
                        ? 'The registration expired — upload the renewed certificate.'
                        : 'Submit your JKM or MAIN registration and documents.',
            to: '/dashboard/organization',
            action: orgStatus ? 'View organisation' : 'Start verification',
            extra: orgStatus ? <StatusBadge kind="organization" status={orgStatus} /> : undefined,
        });
    }

    const remaining = tasks.filter((t) => !t.done).length;

    const checklist = (
        <Card>
            <CardHeader>
                <CardTitle>Finish setting up</CardTitle>
                <CardDescription>{`${remaining} of ${tasks.length} steps left before you can donate.`}</CardDescription>
            </CardHeader>
            <CardContent>
                <TaskList tasks={tasks} />
            </CardContent>
        </Card>
    );

    if (!isFundraiser) return <DonorOverview user={user} setup={remaining > 0 ? checklist : null} />;

    return (
        <div className="space-y-6">
            <PageHeader title={`Hello, ${user.name.split(' ')[0]}`} description={isFundraiser ? 'Fundraiser account' : 'Donor account'} />
            <Card>
                <CardHeader>
                    <CardTitle>{remaining === 0 ? 'You are all set' : 'Get started'}</CardTitle>
                    <CardDescription>
                        {remaining === 0
                            ? isFundraiser
                                ? 'You can create campaigns for your organisation.'
                                : 'You can donate to any active campaign.'
                            : `${remaining} of ${tasks.length} steps left.`}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <TaskList tasks={tasks} />
                </CardContent>
            </Card>
            <Button asChild variant="outline">
                <Link to="/campaigns">Browse campaigns</Link>
            </Button>
        </div>
    );
}

function TaskList({ tasks }: { tasks: Task[] }) {
    return (
        <ol className="grid gap-3">
            {tasks.map((t) => (
                <li key={t.title} className={cn('flex flex-wrap items-center gap-3 rounded-xl border p-4', !t.done && 'bg-card')}>
                    {t.done ? <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden /> : <Circle className="size-5 shrink-0 text-muted-foreground" aria-hidden />}
                    <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 font-semibold">
                            {t.title}
                            <span className="sr-only">{t.done ? '(done)' : '(to do)'}</span>
                            {t.extra}
                        </p>
                        <p className="text-sm text-muted-foreground">{t.done ? 'Done.' : t.text}</p>
                    </div>
                    {!t.done && (
                        <Button asChild variant="soft" size="sm">
                            <Link to={t.to}>
                                {t.action}
                                <ArrowRight aria-hidden />
                            </Link>
                        </Button>
                    )}
                </li>
            ))}
        </ol>
    );
}
