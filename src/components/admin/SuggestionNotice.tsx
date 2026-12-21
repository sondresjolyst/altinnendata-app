"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Alert, fillTemplate } from '@sjolystinnovation/app-kit/ui';
import SuggestionService, { type Suggestion, type SuggestionType } from '@/services/suggestionService';
import { localeHref } from '@/i18n/config';
import { useDictionary } from '@/i18n/DictionaryProvider';

/**
 * A notice in an editor for the suggestions that wait for a decision on the item, one per app that made them,
 * with a link to the first on the Forslag page. Shows nothing for a new item. One request per item.
 */
export default function SuggestionNotice({ type, id }: { type: SuggestionType; id: number | undefined }) {
    const { locale, dict } = useDictionary();
    const text = dict.admin.suggestions;
    const [suggestions, setSuggestions] = useState<Suggestion[]>([]);

    useEffect(() => {
        if (id == null) return;
        let active = true;
        SuggestionService.list('pending', type)
            .then(list => { if (active) setSuggestions(list.filter(s => s.entityId === id)); })
            .catch(() => { /* The editor works without the notice. */ });
        return () => { active = false; };
    }, [type, id]);

    // One notice per app, since each names the app that made the suggestions.
    const byApp = [...new Set(suggestions.map(s => s.clientName))]
        .map(client => [client, suggestions.filter(s => s.clientName === client)] as const);
    if (byApp.length === 0) return null;

    return (
        <>
            {byApp.map(([client, list]) => (
                <Alert key={client} variant="warning" role="status">
                    <span>
                        {list.length === 1
                            ? fillTemplate(text.types[type].noticeOne, { client })
                            : fillTemplate(text.types[type].notice, { client, n: String(list.length) })}
                    </span>{' '}
                    <Link href={localeHref(locale, `/admin/suggestions#suggestion-${list[0].id}`)} className="font-bold underline underline-offset-2">
                        {list.length === 1 ? text.noticeLinkOne : text.noticeLinkMany}
                    </Link>
                </Alert>
            ))}
        </>
    );
}
