import { MailCheck } from 'lucide-react';
import { Link, Navigate } from 'react-router';
import { toast } from 'sonner';
import { homePathFor } from '@/app/guards';
import { Button } from '@/components/ui/button';
import { toApiError } from '@/lib/api/errors';
import { AuthCard } from './AuthCard';
import { useMe, useResendVerification } from './hooks';

/** FR-UM-03: shown after registering, and whenever a page needs a verified email. */
export function VerifyEmailPage() {
    const { data: user } = useMe();
    const resend = useResendVerification();

    if (user?.email_verified) return <Navigate to={homePathFor(user.role)} replace />;

    return (
        <AuthCard
            title="Verify your email"
            description={
                <>
                    We sent a link to <strong className="text-foreground">{user?.email}</strong>. Open it to finish setting up your account.
                </>
            }
        >
            <div className="grid gap-4">
                <div className="flex items-start gap-3 rounded-xl bg-accent p-4 text-sm">
                    <MailCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                    <p>Until your email is verified you can browse campaigns, but you cannot link a wallet, donate or submit an organisation.</p>
                </div>
                <Button
                    variant="soft"
                    disabled={resend.isPending}
                    onClick={() =>
                        resend.mutate(undefined, {
                            onSuccess: (message) => toast.success(message ?? 'Verification link sent.'),
                            onError: (e) => toast.error(toApiError(e).message),
                        })
                    }
                >
                    {resend.isPending ? 'Sending…' : 'Send the link again'}
                </Button>
                {user && (
                    <Button asChild variant="ghost">
                        <Link to={homePathFor(user.role)}>Continue to my dashboard</Link>
                    </Button>
                )}
            </div>
        </AuthCard>
    );
}
