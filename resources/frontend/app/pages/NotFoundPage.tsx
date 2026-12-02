import { SearchX } from 'lucide-react';
import { Link } from 'react-router';
import { EmptyState } from '@/components/common/EmptyState';
import { Button } from '@/components/ui/button';

export function NotFoundPage() {
    return (
        <div className="mx-auto w-full max-w-xl px-4 py-16">
            <EmptyState
                icon={SearchX}
                title="Page not found"
                description="The link may be wrong, or the page has moved."
                action={
                    <Button asChild variant="soft">
                        <Link to="/">Go to the home page</Link>
                    </Button>
                }
            />
        </div>
    );
}
