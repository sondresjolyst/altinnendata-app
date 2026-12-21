"use client";

import type { ReactNode } from 'react';
import { LOCALES, type Locale } from '@/i18n/config';
import { useDictionary } from '@/i18n/DictionaryProvider';
import { wordDiff } from '@/lib/wordDiff';

export const delClass = 'rounded-sm bg-red-100 px-0.5 text-red-800 line-through decoration-red-800';
export const insClass = 'rounded-sm bg-green-100 px-0.5 text-green-800 no-underline';

/** One field of a suggestion: the value now and the suggested value, or one cell that shows both. */
export type DiffRow = { key: string; label: string } & ({ before: ReactNode; after: ReactNode } | { wide: ReactNode });

/** The text before and after, with the removed words struck through and the added words marked. */
export function WordDiff({ before, after }: { before: string; after: string }) {
    return (
        <span className="whitespace-pre-line break-words">
            {wordDiff(before, after).map((part, i) =>
                part.type === 'del' ? <del key={i} className={delClass}>{part.text}</del>
                    : part.type === 'ins' ? <ins key={i} className={insClass}>{part.text}</ins>
                        : <span key={i}>{part.text}</span>)}
        </span>
    );
}

/** The site's languages first, in their order, then any other a translation names. */
export function localeOrder(codes: Iterable<string>) {
    const rank = (code: string) => {
        const index = LOCALES.indexOf(code as Locale);
        return index < 0 ? LOCALES.length : index;
    };
    return [...new Set(codes)].sort((x, y) => rank(x) - rank(y));
}

/**
 * A row for a text field in one language. A text in both versions shows in one cell with the changed words
 * marked, and a text that was added or removed shows as empty on the other side. Null when it did not change.
 */
export function textRow(key: string, label: string, code: string, before: string, after: string, empty: ReactNode): DiffRow | null {
    if (before === after) return null;
    if (before && after) return { key, label, wide: <span lang={code}><WordDiff before={before} after={after} /></span> };
    const show = (value: string) => (value ? <span lang={code} className="whitespace-pre-line break-words">{value}</span> : empty);
    return { key, label, before: show(before), after: show(after) };
}

/** The changes a suggestion makes, one row per field that differs, or a line saying there are none. */
export default function DiffTable({ rows }: { rows: DiffRow[] }) {
    const text = useDictionary().dict.admin.suggestions;
    if (rows.length === 0) return <p className="text-sm text-gray-500">{text.noChanges}</p>;

    return (
        <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
                <thead>
                    <tr className="border-b border-gray-200 text-left text-xs font-semibold text-gray-500">
                        <th scope="col" className="px-2 py-1.5">{text.field}</th>
                        <th scope="col" className="px-2 py-1.5">{text.now}</th>
                        <th scope="col" className="px-2 py-1.5">{text.proposed}</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(row => (
                        <tr key={row.key} className="border-b border-gray-100 align-top">
                            <th scope="row" className="w-36 px-2 py-2 text-left font-semibold text-gray-700">{row.label}</th>
                            {'wide' in row
                                ? <td colSpan={2} className="px-2 py-2 text-gray-900">{row.wide}</td>
                                : <>
                                    <td className="px-2 py-2 text-gray-900">{row.before}</td>
                                    <td className="px-2 py-2 text-gray-900">{row.after}</td>
                                </>}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
