"use client";

import { useEffect, useState } from 'react';
import { toast } from '@sjolystinnovation/app-kit/toast';
import { Alert } from '@sjolystinnovation/app-kit/ui';
import ContentService, { type ContentPage } from '@/services/contentService';
import SectionsEditor from '@/components/SectionsEditor';
import { LocaleTabs } from '@sjolystinnovation/app-kit/admin';
import { Section } from '@/types/content';
import { DEFAULT_LOCALE, LOCALE_LABELS, LOCALES, type Locale } from '@/i18n/config';
import { useDictionary } from '@/i18n/DictionaryProvider';

/** Null for a language whose sections could not be loaded. */
type SectionsByLocale = Record<Locale, Section[] | null>;

/** The admin editor for a page built from sections, one tab per language. */
export default function PageSectionsEditor({
    page,
    defaults,
    title,
    savedMessage,
}: {
    page: ContentPage;
    /** The sections a language starts with before it is saved, and after a reset. */
    defaults: (locale: Locale) => Section[];
    title: string;
    savedMessage: string;
}) {
    const { dict } = useDictionary();
    const [byLocale, setByLocale] = useState<SectionsByLocale | null>(null);
    const [active, setActive] = useState<Locale>(DEFAULT_LOCALE);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let current = true;
        Promise.all(LOCALES.map(locale => ContentService.getSections(page, locale)))
            .then(results => {
                if (!current) return;
                // A language that failed to load stays null. Seeding it with the defaults would let Save overwrite live content.
                const loaded = Object.fromEntries(
                    LOCALES.map((locale, i) => {
                        const result = results[i];
                        return [locale, result == null ? null : result.length > 0 ? result : defaults(locale)];
                    }),
                ) as SectionsByLocale;
                setByLocale(loaded);
            });
        return () => { current = false; };
    }, [page, defaults]);

    const sections = byLocale?.[active] ?? null;

    const save = async () => {
        if (!sections) return;
        setSaving(true);
        try {
            await ContentService.updateSections(page, active, sections);
            toast.success(savedMessage);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : dict.admin.frontPageSaveFailed);
        } finally {
            setSaving(false);
        }
    };

    if (!byLocale) return <p className="text-gray-500">{dict.common.loading}</p>;

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <h2 className="font-bold text-gray-900">{title}</h2>
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setByLocale({ ...byLocale, [active]: defaults(active) })}
                        disabled={!sections}
                        className="text-sm text-gray-500 hover:text-gray-900 disabled:opacity-60 disabled:hover:text-gray-500"
                    >
                        {dict.admin.reset}
                    </button>
                    <button
                        onClick={save}
                        disabled={saving || !sections}
                        className="rounded-lg bg-primary text-primary-foreground font-semibold px-5 py-2 text-sm hover:brightness-95 disabled:opacity-60 transition"
                    >
                        {saving ? dict.common.saving : dict.common.save}
                    </button>
                </div>
            </div>

            <LocaleTabs locales={LOCALES} labels={LOCALE_LABELS} active={active} onChange={setActive} notFilled={dict.admin.notFilled} />

            <p className="text-xs text-gray-500">{dict.admin.perLanguageHint}</p>

            {sections ? (
                <SectionsEditor
                    sections={sections}
                    onChange={changed => setByLocale({ ...byLocale, [active]: changed })}
                />
            ) : (
                <Alert variant="error">{dict.admin.sectionsLoadFailed}</Alert>
            )}

            <div className="flex justify-end border-t border-gray-200 pt-4">
                <button
                    onClick={save}
                    disabled={saving || !sections}
                    className="rounded-lg bg-primary text-primary-foreground font-semibold px-5 py-2 text-sm hover:brightness-95 disabled:opacity-60 transition"
                >
                    {saving ? dict.common.saving : dict.common.save}
                </button>
            </div>
        </div>
    );
}
