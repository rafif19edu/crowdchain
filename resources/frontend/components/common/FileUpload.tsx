import { FileText, ImageIcon, Upload, X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface FileRules {
    /** Allowed extensions, e.g. ["pdf", "jpg", "jpeg", "png"] (from /meta/options uploads). */
    extensions: string[];
    maxKb: number;
    maxFiles?: number;
}

interface FileUploadProps {
    label: string;
    files: File[];
    onChange: (files: File[]) => void;
    rules: FileRules;
    error?: string;
    hint?: string;
    required?: boolean;
    /** Shown when a file is already stored on the server (editing). */
    existing?: string[];
    /** "private": only the admin and the owner can open the file. */
    visibility?: 'private' | 'public';
}

export function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Check type and size in the browser before uploading; the server checks again. */
export function checkFile(file: File, rules: FileRules): string | null {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!rules.extensions.includes(ext)) return `${file.name}: use ${rules.extensions.join(', ').toUpperCase()}.`;
    if (file.size > rules.maxKb * 1024) return `${file.name} is larger than ${formatBytes(rules.maxKb * 1024)}.`;
    return null;
}

/** Drop zone + file list (docs/20 §4). Files stay in memory until the form is submitted. */
export function FileUpload({ label, files, onChange, rules, error, hint, required, existing = [], visibility = 'private' }: FileUploadProps) {
    const id = useId();
    const input = useRef<HTMLInputElement>(null);
    const [localError, setLocalError] = useState<string | null>(null);
    const [dragging, setDragging] = useState(false);
    const max = rules.maxFiles ?? 1;

    const add = (incoming: FileList | null) => {
        if (!incoming) return;
        const list = Array.from(incoming);
        const problem = list.map((f) => checkFile(f, rules)).find(Boolean);
        if (problem) {
            setLocalError(problem);
            return;
        }
        const next = max === 1 ? list.slice(0, 1) : [...files, ...list].slice(0, max);
        if (max > 1 && files.length + list.length > max) setLocalError(`You can upload at most ${max} files.`);
        else setLocalError(null);
        onChange(next);
    };

    const shownError = localError ?? error;
    const accept = rules.extensions.map((e) => `.${e}`).join(',');

    return (
        <div className="grid gap-2">
            <span id={`${id}-label`} className="text-sm font-medium">
                {label}
                {required && (
                    <span className="text-destructive" aria-hidden>
                        {' '}
                        *
                    </span>
                )}
            </span>
            <div
                onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    add(e.dataTransfer.files);
                }}
                className={cn(
                    'flex flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-5 text-center',
                    dragging ? 'border-primary bg-accent' : 'bg-muted/50',
                    shownError && 'border-destructive',
                )}
            >
                <Upload className="size-5 text-muted-foreground" aria-hidden />
                <p className="text-sm text-muted-foreground">
                    Drag a file here or{' '}
                    <Button type="button" variant="link" className="h-auto p-0" onClick={() => input.current?.click()}>
                        choose {max > 1 ? 'files' : 'a file'}
                    </Button>
                </p>
                <p className="text-xs text-muted-foreground">
                    {rules.extensions.join(', ').toUpperCase()} · max {formatBytes(rules.maxKb * 1024)}
                    {max > 1 && ` · up to ${max} files`} · {visibility === 'private' ? 'private (admin only)' : 'public'}
                </p>
                <input
                    ref={input}
                    type="file"
                    className="sr-only"
                    accept={accept}
                    multiple={max > 1}
                    aria-labelledby={`${id}-label`}
                    aria-invalid={shownError ? true : undefined}
                    onChange={(e) => {
                        add(e.target.files);
                        e.target.value = '';
                    }}
                />
            </div>

            {files.length > 0 && (
                <ul className="grid gap-2">
                    {files.map((file, index) => (
                        <li key={`${file.name}-${index}`} className="flex items-center gap-3 rounded-md border bg-background px-3 py-2 text-sm">
                            {file.type.startsWith('image/') ? <ImageIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden /> : <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
                            <span className="min-w-0 flex-1 truncate">{file.name}</span>
                            <span className="text-xs text-muted-foreground">{formatBytes(file.size)}</span>
                            <Button type="button" variant="ghost" size="sm" aria-label={`Remove ${file.name}`} onClick={() => onChange(files.filter((_, i) => i !== index))}>
                                <X />
                            </Button>
                        </li>
                    ))}
                </ul>
            )}
            {files.length === 0 && existing.length > 0 && (
                <p className="text-xs text-muted-foreground">Already uploaded: {existing.join(', ')}. Choose a file only to replace it.</p>
            )}
            {hint && !shownError && <p className="text-xs text-muted-foreground">{hint}</p>}
            {shownError && (
                <p role="alert" className="text-sm text-destructive">
                    {shownError}
                </p>
            )}
        </div>
    );
}
