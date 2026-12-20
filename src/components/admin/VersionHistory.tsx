"use client";

import { useCallback, useEffect, useState } from 'react';
import { toast } from '@sjolystinnovation/app-kit/toast';
import { nbConfirmDialogStrings } from '@sjolystinnovation/app-kit/locales/nb';
import { ConfirmDialog, fillTemplate } from '@sjolystinnovation/app-kit/ui';
import { apiErrorCode } from '@sjolystinnovation/app-kit/api';
import VersionService, { type VersionDetail, type VersionEntry, type VersionKind, RESTORE_FALLBACK } from '@/services/versionService';
import type { ArticleAdmin } from '@/services/articleService';
import type { FaqItemAdmin } from '@/services/faqService';
import type { BuildAdmin } from '@/services/buildService';
import { useDictionary } from '@/i18n/DictionaryProvider';
import { formatDateTime } from '@/lib/format';
import Danger from '@/components/admin/Danger';
import VersionSnapshot, { type BuildNames } from './VersionSnapshot';

/** Who made a version: "Admin", or the name of the connected app. */
export function useSourceLabel() {
    const { dict } = useDictionary();
    return (entry: Pick<VersionEntry, 'source' | 'clientName'>) =>
        entry.source === 'mcp' && entry.clientName ? entry.clientName : dict.admin.versions.sourceAdmin;
}

const buttonClass = 'rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-900 hover:bg-gray-50 disabled:opacity-50';

/**
 * The earlier versions of one saved item, each with a read-only preview and a restore button.
 * Restoring is blocked while the form holds unsaved changes, so none are lost.
 */
export default function VersionHistory<T extends ArticleAdmin | FaqItemAdmin | BuildAdmin>({ kind, id, updatedAt, dirty, names, onRestored }: {
    kind: VersionKind;
    id: number;
    /** The updatedAt of the item the form holds. A computer saved since is not restored. */
    updatedAt?: string;
    /** Whether the form has unsaved changes. */
    dirty: boolean;
    /** The names a build snapshot needs for its ids. Missing names show as numbers. */
    names?: BuildNames;
    /** Called with the item as restored, so the form can load it. */
    onRestored: (item: T) => void;
}) {
    const { dict, locale } = useDictionary();
    const text = dict.admin.versions;
    const sourceLabel = useSourceLabel();
    const [open, setOpen] = useState(false);
    const [versions, setVersions] = useState<VersionEntry[] | null>(null);
    const [failed, setFailed] = useState(false);
    const [previewing, setPreviewing] = useState<VersionDetail | null>(null);
    const [loadingPreview, setLoadingPreview] = useState<number | null>(null);
    const [restoring, setRestoring] = useState<VersionEntry | null>(null);
    const [blocked, setBlocked] = useState(false);
    const [busy, setBusy] = useState(false);

    const load = useCallback(() => {
        return VersionService.list(kind, id)
            .then(list => { setVersions(list); setFailed(false); })
            .catch(() => setFailed(true));
    }, [kind, id]);

    useEffect(() => {
        if (!open) return;
        let current = true;
        VersionService.list(kind, id)
            .then(list => { if (current) { setVersions(list); setFailed(false); } })
            .catch(() => { if (current) setFailed(true); });
        return () => { current = false; };
    }, [open, kind, id]);

    const preview = async (entry: VersionEntry) => {
        if (previewing?.number === entry.number) {
            setPreviewing(null);
            return;
        }
        setLoadingPreview(entry.number);
        try {
            setPreviewing(await VersionService.get(kind, id, entry.number));
        } catch {
            toast.error(text.previewFailed);
        } finally {
            setLoadingPreview(null);
        }
    };

    const askRestore = (entry: VersionEntry) => {
        if (dirty) setBlocked(true);
        else setRestoring(entry);
    };

    const restore = async () => {
        if (!restoring) return;
        setBusy(true);
        let restored: T | undefined;
        try {
            restored = await (updatedAt
                ? VersionService.restore<T>(kind, id, restoring.number, updatedAt)
                : VersionService.restore<T>(kind, id, restoring.number));
        } catch (err) {
            // The API says why a computer cannot be restored, for instance while a customer is checking it out.
            // Any other failure gets the generic text.
            if (apiErrorCode(err) === 'buildChanged') toast.error(dict.admin.buildChanged);
            else toast.error(kind === 'build' && err instanceof Error && err.message && err.message !== RESTORE_FALLBACK ? err.message : text.restoreFailed);
        } finally {
            setBusy(false);
            setRestoring(null);
        }
        if (!restored) return;
        toast.success(text.restored);
        setPreviewing(null);
        onRestored(restored);
        // The restore is a version of its own.
        await load();
    };

    const dialogStrings = locale === 'no' ? nbConfirmDialogStrings : undefined;

    return (
        <section className="space-y-3 border-t border-gray-200 pt-4">
            <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpen(on => !on)}
                className="rounded-lg bg-gray-100 text-gray-700 font-medium px-3 py-1.5 text-xs hover:bg-gray-200 aria-expanded:bg-gray-900 aria-expanded:text-white"
            >
                {text.title}
            </button>

            {open && (
                versions === null && !failed ? (
                    <p className="text-gray-500">{dict.common.loading}</p>
                ) : failed ? (
                    <p className="text-red-700">{text.loadFailed}</p>
                ) : versions && versions.length === 0 ? (
                    <p className="text-gray-500">{text.empty}</p>
                ) : (
                    <ul className="divide-y divide-gray-200 rounded-2xl border border-gray-200">
                        {versions?.map(entry => (
                            <li key={entry.number} className="space-y-3 px-4 py-3">
                                <div className="flex flex-wrap items-center gap-3">
                                    <div className="flex-1 min-w-[12rem]">
                                        <p className="text-sm font-semibold text-gray-900">
                                            {formatDateTime(entry.createdAt, locale)}
                                            <span className="ml-2 rounded-full border border-gray-300 px-2 py-0.5 text-xs font-normal text-gray-600">{sourceLabel(entry)}</span>
                                        </p>
                                        {entry.summary && <p className="text-xs text-gray-500 break-words">{entry.summary}</p>}
                                    </div>
                                    <button type="button" disabled={loadingPreview === entry.number} onClick={() => void preview(entry)} className={buttonClass}>
                                        {previewing?.number === entry.number ? text.hidePreview : text.preview}
                                    </button>
                                    <button type="button" onClick={() => askRestore(entry)} className={buttonClass}>
                                        {text.restore}
                                    </button>
                                </div>
                                {previewing?.number === entry.number && (
                                    <div data-testid="version-preview" className="max-h-[32rem] overflow-y-auto">
                                        <VersionSnapshot kind={kind} snapshot={previewing.snapshot} names={names} />
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                )
            )}

            {restoring && (
                <Danger>
                    <ConfirmDialog
                        title={text.restore}
                        message={fillTemplate(text.restoreConfirm, { time: formatDateTime(restoring.createdAt, locale) })}
                        confirmLabel={text.restore}
                        strings={dialogStrings}
                        busy={busy}
                        onConfirm={() => void restore()}
                        onClose={() => setRestoring(null)}
                    />
                </Danger>
            )}

            {blocked && (
                <ConfirmDialog
                    title={text.blockedTitle}
                    message={text.blocked}
                    confirmLabel={text.blockedClose}
                    strings={dialogStrings}
                    onConfirm={() => setBlocked(false)}
                    onClose={() => setBlocked(false)}
                />
            )}
        </section>
    );
}
