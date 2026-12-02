import { isRouteErrorResponse, useRouteError } from 'react-router';
import { ErrorState } from '@/components/common/ErrorState';
import { NotFoundPage } from './NotFoundPage';

/** Catches errors thrown while rendering a route, so one broken page never blanks the app. */
export function RouteErrorPage() {
    const error = useRouteError();

    if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />;

    return (
        <div className="mx-auto w-full max-w-xl px-4 py-16">
            <ErrorState
                title="This page could not be shown"
                error={new Error('An unexpected error happened. Reload the page to try again.')}
                onRetry={() => window.location.reload()}
            />
        </div>
    );
}
