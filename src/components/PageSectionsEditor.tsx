"use client";

import { useEffect, useState } from 'react';
import { toast } from '@sjolystinnovation/app-kit/toast';
import { Alert, fillTemplate } from '@sjolystinnovation/app-kit/ui';
import ContentService, { type ContentPage } from '@/services/contentService';
import SectionsEditor from '@/components/SectionsEditor';
import { LocaleTabs } from '@sjolystinnovation/app-kit/admin';
import { Section } from '@/types/content';
import { DEFAULT_LOCALE, LOCALE_LABELS, LOCALES, type Locale } from '@/i18n/config';
import { useDictionary } from '@/i18n/DictionaryProvider';
import { hasSectionText, translatePageSections } from '@/lib/sectionTranslation';
import { TranslateButton, TranslateStatus, useTranslator, type TranslateRun } from '@/components/admin/TranslateButton';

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
    const text = dict.admin.articlesForm;
    const [byLocale, setByLocale] = useState<SectionsByLocale | null>(null);
    const [active, setActive] = useState<Locale>(DEFAULT_LOCALE);
    const [saving, setSaving] = useState(false);

    const translator = useTranslator();
    const running = translator.running;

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
    const source = byLocale?.[DEFAULT_LOCALE] ?? null;

    const save = async () => {
        if (!sections) return;
        setSaving(true);
        try {
            await ContentService.updateSections(page, active, sections);
            translator.clearResult();
            toast.success(savedMessage);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : dict.admin.frontPageSaveFailed);
        } finally {
            setSaving(false);
        }
    };

    const runTranslation = (target: Locale): TranslateRun => async (signal, onProgress) => {
        if (!source) return;
        const { result, failed, total } = await translatePageSections(source, DEFAULT_LOCALE, target, { onProgress, signal });
        // When nothing was translated the result is only the Norwegian, so what was there stays.
        if (total > 0 && failed === total) return text.translateFailed;
        // The whole target page becomes a translated copy of the Norwegian one, so the languages stay in step.
        // Only the draft changes. Nothing is saved before the admin presses Save.
        setByLocale(current => (current ? { ...current, [target]: result } : current));
        return failed > 0 ? fillTemplate(text.translatedPartly, { n: String(failed) }) : text.translated;
    };

    if (!byLocale) return <p className="text-gray-500">{dict.common.loading}</p>;

    // Never into a language that failed to load, since Save would then overwrite its live content.
    const canTranslate = !saving && sections != null && source != null && hasSectionText(source);

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <h2 className="font-bold text-gray-900">{title}</h2>
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setByLocale({ ...byLocale, [active]: defaults(active) })}
                        disabled={!sections || running}
                        className="text-sm text-gray-500 hover:text-gray-900 disabled:opacity-60 disabled:hover:text-gray-500"
                    >
                        {dict.admin.reset}
                    </button>
                    <button
                        onClick={save}
                        disabled={saving || !sections || running}
                        className="rounded-lg bg-primary text-primary-foreground font-semibold px-5 py-2 text-sm hover:brightness-95 disabled:opacity-60 transition"
                    >
                        {saving ? dict.common.saving : dict.common.save}
                    </button>
                </div>
            </div>

            <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <LocaleTabs locales={LOCALES} labels={LOCALE_LABELS} active={active} onChange={setActive} notFilled={dict.admin.notFilled} />
                    <TranslateButton
                        translator={translator}
                        label={text.translateFrom}
                        target={active}
                        hidden={active === DEFAULT_LOCALE}
                        disabled={!canTranslate}
                        willOverwrite={() => sections != null && hasSectionText(sections)}
                        run={runTranslation(active)}
                    />
                </div>
                <TranslateStatus translator={translator} target={active} />
            </div>

            <p className="text-xs text-gray-500">{dict.admin.perLanguageHint}</p>

            {sections ? (
                // Read-only while a translation runs, so nothing typed in either language is lost or overwritten.
                <fieldset disabled={running} className="min-w-0">
                    <SectionsEditor
                        sections={sections}
                        onChange={changed => setByLocale(current => current && { ...current, [active]: changed })}
                        contentLocale={active}
                    />
                </fieldset>
            ) : (
                <Alert variant="error">{dict.admin.sectionsLoadFailed}</Alert>
            )}

            <div className="flex justify-end border-t border-gray-200 pt-4">
                <button
                    onClick={save}
                    disabled={saving || !sections || running}
                    className="rounded-lg bg-primary text-primary-foreground font-semibold px-5 py-2 text-sm hover:brightness-95 disabled:opacity-60 transition"
                >
                    {saving ? dict.common.saving : dict.common.save}
                </button>
            </div>
        </div>
    );
}
