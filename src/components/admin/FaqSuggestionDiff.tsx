"use client";

import { fillTemplate } from '@sjolystinnovation/app-kit/ui';
import { useDictionary } from '@/i18n/DictionaryProvider';
import type { FaqItemAdmin, FaqTranslation } from '@/services/faqService';
import DiffTable, { localeOrder, textRow, type DiffRow } from './DiffTable';

/** The changes a suggestion makes to a FAQ item, one row per question or answer that differs. */
export default function FaqSuggestionDiff({ current, proposed }: { current: FaqItemAdmin; proposed: FaqItemAdmin }) {
    const { dict } = useDictionary();
    const text = dict.admin.suggestions;
    const empty = <span className="text-gray-500">{text.empty}</span>;
    const languageName = (code: string) => (text.languages as Record<string, string>)[code] ?? code;

    const rows: DiffRow[] = [];
    const byLocale = (list: FaqTranslation[], code: string) => list.find(t => t.locale === code);
    for (const code of localeOrder([...current.translations, ...proposed.translations].map(t => t.locale))) {
        for (const field of ['question', 'answer'] as const) {
            const label = fillTemplate(text.inLanguage, { field: text.faqFields[field], language: languageName(code) });
            const row = textRow(`${field}-${code}`, label, code, byLocale(current.translations, code)?.[field] ?? '', byLocale(proposed.translations, code)?.[field] ?? '', empty);
            if (row) rows.push(row);
        }
    }

    return <DiffTable rows={rows} />;
}
