"use client";

import { useEffect, useRef, useState } from 'react';
import { LanguageIcon } from '@heroicons/react/24/outline';
import { toast } from '@sjolystinnovation/app-kit/toast';
import { nbConfirmDialogStrings } from '@sjolystinnovation/app-kit/locales/nb';
import { Alert, ConfirmDialog, fillTemplate } from '@sjolystinnovation/app-kit/ui';
import ContentService, { type ContentPage } from '@/services/contentService';
import SectionsEditor from '@/components/SectionsEditor';
import { LocaleTabs } from '@sjolystinnovation/app-kit/admin';
import { Section } from '@/types/content';
import { DEFAULT_LOCALE, LOCALE_LABELS, LOCALES, type Locale } from '@/i18n/config';
import { useDictionary } from '@/i18n/DictionaryProvider';
import { hasSectionText, translatePageSections } from '@/lib/sectionTranslation';

/** Null for a language whose sections could not be loaded. */
type SectionsByLocale = Record<Locale, Section[] | null>;

const isAbort = (err: unknown) => err instanceof DOMException && err.name === 'AbortError';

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
    const { dict, locale } = useDictionary();
    const text = dict.admin.articlesForm;
    const [byLocale, setByLocale] = useState<SectionsByLocale | null>(null);
    const [active, setActive] = useState<Locale>(DEFAULT_LOCALE);
    const [saving, setSaving] = useState(false);

    // The language being translated into, with how far it has come.
    const [progress, setProgress] = useState<{ target: Locale; done: number; total: number } | null>(null);
    const [translateResult, setTranslateResult] = useState<string | null>(null);
    const [confirmingOverwrite, setConfirmingOverwrite] = useState(false);
    const translation = useRef<AbortController | null>(null);
    const mounted = useRef(true);
    const translateButton = useRef<HTMLButtonElement>(null);
    const cancelButton = useRef<HTMLButtonElement>(null);
    const running = progress != null;
    const wasRunning = useRef(false);

    // A translation still running when the editor closes stops there.
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            translation.current?.abort();
        };
    }, []);

    // The button that started a run is replaced by Cancel, so focus follows it there and back.
    useEffect(() => {
        if (running && !wasRunning.current) cancelButton.current?.focus();
        if (!running && wasRunning.current && (document.activeElement == null || document.activeElement === document.body)) {
            translateButton.current?.focus();
        }
        wasRunning.current = running;
    }, [running]);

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
            setTranslateResult(null);
            toast.success(savedMessage);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : dict.admin.frontPageSaveFailed);
        } finally {
            setSaving(false);
        }
    };

    const runTranslation = async (target: Locale) => {
        if (!source) return;
        const controller = new AbortController();
        translation.current = controller;
        setProgress({ target, done: 0, total: 0 });
        setTranslateResult(null);
        try {
            const { result, failed, total } = await translatePageSections(source, DEFAULT_LOCALE, target, {
                onProgress: (done, total) => { if (mounted.current) setProgress({ target, done, total }); },
                signal: controller.signal,
            });
            if (!mounted.current) return;
            // When nothing was translated the result is only the Norwegian, so what was there stays.
            if (total > 0 && failed === total) {
                setTranslateResult(text.translateFailed);
                return;
            }
            // The whole target page becomes a translated copy of the Norwegian one, so the languages stay in step.
            // Only the draft changes. Nothing is saved before the admin presses Save.
            setByLocale(current => (current ? { ...current, [target]: result } : current));
            setTranslateResult(failed > 0 ? fillTemplate(text.translatedPartly, { n: String(failed) }) : text.translated);
        } catch (err) {
            if (mounted.current && !isAbort(err)) setTranslateResult(text.translateFailed);
        } finally {
            translation.current = null;
            if (mounted.current) setProgress(null);
        }
    };

    const translate = () => {
        if (sections && hasSectionText(sections)) setConfirmingOverwrite(true);
        else void runTranslation(active);
    };

    if (!byLocale) return <p className="text-gray-500">{dict.common.loading}</p>;

    // Never into a language that failed to load, since Save would then overwrite its live content.
    const canTranslate = !saving && sections != null && source != null && hasSectionText(source);
    const status = progress
        ? `${progress.total > 0
            ? fillTemplate(text.translating, { done: String(progress.done), total: String(progress.total) })
            : dict.admin.translating}${progress.target !== active ? ` (${LOCALE_LABELS[progress.target]})` : ''}`
        : translateResult ?? '';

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
                    {progress ? (
                        <button
                            ref={cancelButton}
                            type="button"
                            onClick={() => translation.current?.abort()}
                            className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-900 hover:bg-gray-50"
                        >
                            {text.cancel}
                        </button>
                    ) : active !== DEFAULT_LOCALE && (
                        <button
                            ref={translateButton}
                            type="button"
                            onClick={translate}
                            disabled={!canTranslate}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-gray-100 text-gray-700 font-medium px-3 py-1.5 text-xs hover:bg-gray-200 disabled:opacity-50"
                        >
                            <LanguageIcon className="h-4 w-4" /> {text.translateFrom}
                        </button>
                    )}
                </div>
                {/* Always rendered, so screen readers hear progress and the result as the text changes. */}
                <div className={status ? 'mt-2 flex flex-wrap items-center gap-2' : 'flex'}>
                    <p role="status" aria-live="polite" className={progress ? 'text-sm text-gray-700' : 'text-sm text-gray-600'}>
                        {status}
                    </p>
                    {!progress && translateResult && (
                        <button
                            type="button"
                            onClick={() => setTranslateResult(null)}
                            className="text-xs text-gray-500 hover:text-gray-900"
                        >
                            {text.close}
                        </button>
                    )}
                </div>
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

            {confirmingOverwrite && (
                <ConfirmDialog
                    title={text.translateFrom}
                    message={text.overwriteConfirm}
                    confirmLabel={text.translate}
                    strings={locale === 'no' ? nbConfirmDialogStrings : undefined}
                    onConfirm={() => { setConfirmingOverwrite(false); void runTranslation(active); }}
                    onClose={() => setConfirmingOverwrite(false)}
                />
            )}
        </div>
    );
}
