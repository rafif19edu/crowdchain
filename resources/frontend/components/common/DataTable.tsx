import type * as React from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { LoadingSkeleton } from './LoadingSkeleton';

export interface Column<T> {
    header: string;
    cell: (row: T) => React.ReactNode;
    className?: string;
}

interface DataTableProps<T> {
    columns: Column<T>[];
    rows: T[] | undefined;
    rowKey: (row: T) => string | number;
    isPending: boolean;
    error: unknown;
    onRetry: () => void;
    emptyTitle: string;
    emptyAction?: React.ReactNode;
    caption: string;
}

/**
 * Admin list table with the four data states (docs/20 §5). Sorting and
 * filtering happen on the server (Q93), so this stays a plain table.
 */
export function DataTable<T>({ columns, rows, rowKey, isPending, error, onRetry, emptyTitle, emptyAction, caption }: DataTableProps<T>) {
    if (isPending) return <LoadingSkeleton variant="table" count={5} />;
    if (error) return <ErrorState error={error} onRetry={onRetry} />;
    if (!rows || rows.length === 0) return <EmptyState title={emptyTitle} action={emptyAction} />;

    return (
        <Table>
            <caption className="sr-only">{caption}</caption>
            <TableHeader>
                <TableRow className="hover:bg-transparent">
                    {columns.map((c) => (
                        <TableHead key={c.header} className={c.className}>
                            {c.header}
                        </TableHead>
                    ))}
                </TableRow>
            </TableHeader>
            <TableBody>
                {rows.map((row) => (
                    <TableRow key={rowKey(row)}>
                        {columns.map((c) => (
                            <TableCell key={c.header} className={c.className}>
                                {c.cell(row)}
                            </TableCell>
                        ))}
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
}
