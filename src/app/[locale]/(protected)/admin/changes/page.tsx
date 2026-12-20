"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { fillTemplate } from '@sjolystinnovation/app-kit/ui';
import VersionService, { type ContentChange } from '@/services/versionService';
import { useSourceLabel } from '@/components/admin/VersionHistory';
import { localeHref } from '@/i18n/config';
import { useDictionary } from '@/i18n/DictionaryProvider';
import { formatDateTime } from '@/lib/format';

export default function AdminChangesPage() {
    const { locale, dict } = useDictionary();
    const text = dict.admin.versions;
    const sourceLabel = useSourceLabel();
    const [changes, setChanges] = useState<ContentChange[]>([]);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let current = true;
        VersionService.changes()
            .then(list => { if (current) setChanges(list); })
            .catch(() => { if (current) setFailed(true); })
            .finally(() => { if (current) setLoading(false); });
        return () => { current = false; };
    }, []);

    // The list page of the item, which opens its edit view on arrival.
    const PAGES: Record<string, string> = { faq: 'faq', build: 'builds' };
    const editHref = (change: ContentChange) =>
        localeHref(locale, `/admin/${PAGES[change.entityType] ?? 'articles'}?edit=${change.entityId}`);
    const typeLabel = (change: ContentChange) =>
        change.entityType === 'faq' ? text.typeFaq : change.entityType === 'build' ? text.typeBuild : text.typeArticle;

    if (loading) return <p className="text-gray-500">{dict.common.loading}</p>;
    if (failed) return <p className="text-red-700">{text.changesLoadFailed}</p>;
    if (changes.length === 0) return <p className="text-gray-500">{text.changesEmpty}</p>;

    return (
        <ul className="divide-y divide-gray-200 rounded-2xl border border-gray-200">
            {changes.map(change => (
                <li key={`${change.entityType}-${change.entityId}-${change.number}`} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <div className="flex-1 min-w-[12rem]">
                        <p className="font-semibold text-gray-900 break-words">{change.title || text.untitled}</p>
                        <p className="text-xs text-gray-500">
                            {typeLabel(change)}
                            {' · '}
                            {formatDateTime(change.createdAt, locale)}
                            {' · '}
                            {sourceLabel(change)}
                        </p>
                        {change.summary && <p className="text-xs text-gray-500 break-words">{change.summary}</p>}
                    </div>
                    {change.title && (
                        <Link
                            href={editHref(change)}
                            aria-label={fillTemplate(text.openItem, { title: change.title })}
                            className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-900 hover:bg-gray-50"
                        >
                            {text.open}
                        </Link>
                    )}
                </li>
            ))}
        </ul>
    );
}
