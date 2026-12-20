"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { SectionField, type SectionEditorProps } from '@sjolystinnovation/app-kit/sections';
import FaqService, { type FaqItemAdmin } from '@/services/faqService';
import { useDictionary } from '@/i18n/DictionaryProvider';
import { localeHref } from '@/i18n/config';
import { useContentLocale } from './contentLocale';
import type { FaqSection } from '@/types/content';

/** The heading, the intro and a checkbox per question from the FAQ admin, in FAQ order. */
export default function FaqSectionEditor({ section, patch, strings }: SectionEditorProps<FaqSection>) {
    const { locale, dict } = useDictionary();
    const contentLocale = useContentLocale();
    const text = dict.sections;
    const [items, setItems] = useState<FaqItemAdmin[] | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let current = true;
        FaqService.listAll()
            .then(list => { if (current) setItems([...list].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)); })
            .catch(() => { if (current) setFailed(true); });
        return () => { current = false; };
    }, []);

    const picked = section.itemIds ?? [];
    const question = (item: FaqItemAdmin) =>
        (item.translations.find(t => t.locale === contentLocale) ?? item.translations[0])?.question || item.anchor;
    const toggle = (id: number, on: boolean) =>
        patch({ itemIds: on ? [...picked, id] : picked.filter(p => p !== id) });

    return (
        <div className="space-y-4">
            <SectionField label={strings.heading} value={section.heading} onChange={v => patch({ heading: v })} />
            <SectionField label={strings.text} value={section.text} onChange={v => patch({ text: v })} textarea />
            <fieldset>
                <legend className="block text-sm font-medium text-gray-700 mb-1">{text.faqQuestions}</legend>
                <p className="text-xs text-gray-500 mb-2">{text.faqHint}</p>
                {failed ? (
                    <p className="text-sm text-red-700">{dict.admin.faq.loadFailed}</p>
                ) : items == null ? (
                    <p className="text-sm text-gray-500">{dict.common.loading}</p>
                ) : items.length === 0 ? (
                    <p className="text-sm text-gray-500">{dict.admin.faq.noItems}</p>
                ) : (
                    <ul className="space-y-1">
                        {items.map(item => (
                            <li key={item.id}>
                                <label className="flex items-start gap-2 text-sm text-gray-700">
                                    <input
                                        type="checkbox"
                                        checked={picked.includes(item.id)}
                                        onChange={e => toggle(item.id, e.target.checked)}
                                        className="mt-0.5"
                                    />
                                    <span className="break-words">
                                        {question(item)}
                                        {!item.isPublished && <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">{dict.admin.draftTag}</span>}
                                    </span>
                                </label>
                            </li>
                        ))}
                    </ul>
                )}
                <Link href={localeHref(locale, '/admin/faq')} className="mt-2 inline-block text-sm text-gray-600 underline underline-offset-4 hover:text-gray-900">
                    {text.faqManage}
                </Link>
            </fieldset>
        </div>
    );
}
