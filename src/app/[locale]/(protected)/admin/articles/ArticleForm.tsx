"use client";

import { useEffect, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import { toast } from '@sjolystinnovation/app-kit/toast';
import { ArrowTopRightOnSquareIcon, EyeIcon, LanguageIcon, TrashIcon } from '@heroicons/react/24/outline';
import { apiFieldErrors } from '@sjolystinnovation/app-kit/api';
import { LocaleTabs } from '@sjolystinnovation/app-kit/admin';
import { nbConfirmDialogStrings } from '@sjolystinnovation/app-kit/locales/nb';
import { ImagePicker } from '@sjolystinnovation/app-kit/sections';
import { useFormDraft } from '@sjolystinnovation/app-kit/forms';
import { Alert, ConfirmDialog, fillTemplate, TextArea, TextInput, Toggle } from '@sjolystinnovation/app-kit/ui';
import ArticleService, { type ArticleAdmin, type ArticleInput, type ArticleSection } from '@/services/articleService';
import { translateArticle } from '@/lib/articleTranslation';
import { fetchImageDimensions } from '@/services/imageService';
import SectionsEditor, { sectionImages, sectionsEditorStrings } from '@/components/SectionsEditor';
import { DEFAULT_LOCALE, LOCALE_LABELS, LOCALES, localeHref, type Locale } from '@/i18n/config';
import { useDictionary } from '@/i18n/DictionaryProvider';
import { sessionConfig } from '@/lib/session';
import type { Section } from '@/types/content';
import ArticlePreview from './ArticlePreview';
import { articleEditors, BlockErrorsContext, MAX_BLOCKS, type BlockErrors } from './ArticleSectionEditors';
import { useFormErrors, type FormErrors } from './articleErrors';
import VersionHistory from '@/components/admin/VersionHistory';

const LIMITS = { title: 200, summary: 300, slug: 160 } as const;

/** The sticky alert's top, `top-20`, which clears the site navbar. */
const ALERT_TOP_PX = 80;
/** Space above a scrolled-to field for its label. */
const LABEL_ROOM_PX = 32;

interface Draft {
    title: string;
    summary: string;
    sections: ArticleSection[];
}

const emptyDraft = (): Draft => ({ title: '', summary: '', sections: [] });

const hasContent = (draft: Draft) => draft.title.trim() !== '' || draft.summary.trim() !== '' || draft.sections.length > 0;

/**
 * Gives the confirm button of a ConfirmDialog inside it the danger colour, through the button tokens
 * app-kit lets a scope override. The wrapper adds no box of its own.
 */
function Danger({ children }: { children: React.ReactNode }) {
    return (
        <div data-tone="danger" className="contents [--color-button-primary-bg:var(--color-red-600)] [--color-button-primary-text:var(--color-white)]">
            {children}
        </div>
    );
}

const isAbort = (err: unknown) => err instanceof DOMException && err.name === 'AbortError';

/** What the form edits, as the draft stores it and as the unsaved check compares it. */
interface FormValues {
    drafts: Record<Locale, Draft>;
    slug: string;
    coverImageId: string | null;
    published: boolean;
}

function valuesOf(article: ArticleAdmin | null): FormValues {
    return {
        drafts: Object.fromEntries(LOCALES.map(l => {
            const t = article?.translations.find(x => x.locale === l);
            return [l, t ? { title: t.title, summary: t.summary ?? '', sections: t.sections } : emptyDraft()];
        })) as Record<Locale, Draft>,
        slug: article?.slug ?? '',
        coverImageId: article?.coverImageId ?? null,
        published: article?.published ?? false,
    };
}

export default function ArticleForm({ article, onSaved, onClose, onDeleted }: {
    article: ArticleAdmin | null;
    /** Called after every save. The form stays open, now with the saved article. */
    onSaved: (article: ArticleAdmin) => void;
    onClose: () => void;
    onDeleted: () => void;
}) {
    const { dict, locale } = useDictionary();
    const text = dict.admin.articlesForm;

    const { data: session } = useSession();
    const [saved, setSaved] = useState<ArticleAdmin | null>(article);
    const [activeLocale, setActiveLocale] = useState<Locale>(DEFAULT_LOCALE);
    const [drafts, setDrafts] = useState(() => valuesOf(article).drafts);
    const [slug, setSlug] = useState(article?.slug ?? '');
    const [coverImageId, setCoverImageId] = useState<string | null>(article?.coverImageId ?? null);
    const [published, setPublished] = useState(article?.published ?? false);

    const values: FormValues = { drafts, slug, coverImageId, published };
    // The values as last saved, or as opened. The form is dirty while it differs from them.
    const [baseline, setBaseline] = useState(() => JSON.stringify(valuesOf(article)));
    const dirty = JSON.stringify(values) !== baseline;
    const [confirmingClose, setConfirmingClose] = useState(false);

    const draftStore = useFormDraft(sessionConfig, {
        owner: session?.user?.id,
        scope: `article:${saved?.id ?? 'new'}`,
        value: values,
    });

    const restoreDraft = () => {
        const stored = draftStore.pending;
        if (!stored) return;
        // A draft saved before a field was added lacks that key, and the field keeps what it has.
        if (stored.drafts !== undefined) setDrafts(stored.drafts);
        if (stored.slug !== undefined) setSlug(stored.slug);
        if (stored.coverImageId !== undefined) setCoverImageId(stored.coverImageId);
        if (stored.published !== undefined) setPublished(stored.published);
        draftStore.dismiss();
    };

    // The browser asks before the tab is closed or reloaded while the form has unsaved changes.
    useEffect(() => {
        if (!dirty) return;
        const warn = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            e.returnValue = '';
        };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);

    const close = () => {
        if (dirty) setConfirmingClose(true);
        else onClose();
    };
    const [saving, setSaving] = useState(false);
    const [previewing, setPreviewing] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);
    const errors = useFormErrors();
    const imageTexts = { imageGone: text.imageGone, imageRequired: text.imageRequired, coverGone: text.coverGone, coverRequired: text.coverRequired };

    // An image deleted from storage makes every save refuse, so the blocks that use one are marked
    // as soon as the form opens. A failed check marks nothing.
    useEffect(() => {
        if (!article) return;
        let current = true;
        const ids = [article.coverImageId, ...article.translations.flatMap(t => t.sections.map(s => (s.type === 'image' ? s.imageId : null)))].filter((id): id is string => id != null);
        fetchImageDimensions(ids)
            .then(found => {
                if (!current || !found) return;
                const gone = (id: string | null) => id != null && !(id in found);
                const marked: FormErrors = { form: {}, blocks: {} };
                if (gone(article.coverImageId)) marked.form.cover = text.coverGone;
                for (const t of article.translations) {
                    const target = LOCALES.find(l => l === t.locale);
                    if (!target) continue;
                    for (const s of t.sections) {
                        if (s.type !== 'image' || !gone(s.imageId)) continue;
                        marked.blocks[target] = { ...marked.blocks[target], [s.id]: { imageId: text.imageGone } };
                    }
                }
                if (errors.any(marked)) errors.merge(marked);
            })
            .catch(() => { /* Nothing is known, so nothing is marked. */ });
        return () => { current = false; };
        // Checks the article as it was loaded, once.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [article]);

    // The language being translated into, with how far it has come.
    const [progress, setProgress] = useState<{ target: Locale; done: number; total: number } | null>(null);
    const [translateResult, setTranslateResult] = useState<string | null>(null);
    const [confirmingOverwrite, setConfirmingOverwrite] = useState(false);
    const translation = useRef<AbortController | null>(null);

    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [deleting, setDeleting] = useState(false);

    // A translation still running when the form closes stops there.
    useEffect(() => () => translation.current?.abort(), []);

    // Bumped each time errors are shown, so the first marked field scrolls into view once the tab has switched.
    const [shownErrors, setShownErrors] = useState(0);
    const root = useRef<HTMLDivElement>(null);
    const alerts = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (shownErrors === 0) return;
        const target = root.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid]');
        if (!target) return;
        // The top lands below the sticky alert, with room for the label above a field.
        target.style.scrollMarginTop = `${ALERT_TOP_PX + (alerts.current?.offsetHeight ?? 0) + LABEL_ROOM_PX}px`;
        target.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    }, [shownErrors]);

    const draft = drafts[activeLocale];
    const patchDraft = (target: Locale, changes: Partial<Draft>) =>
        setDrafts(prev => ({ ...prev, [target]: { ...prev[target], ...changes } }));

    /** Shows the errors, on the tab of the first language that has one when the open tab has none. */
    const show = (found: FormErrors) => {
        errors.set(found);
        setPreviewing(false);
        const withErrors = LOCALES.filter(l => errors.inLocale(found, l));
        if (withErrors.length > 0 && !withErrors.includes(activeLocale)) setActiveLocale(withErrors[0]);
        // The alert at the top of the form stays in view below the navbar, so no toast is needed.
        setShownErrors(n => n + 1);
    };

    /** The languages saved: Norwegian always, English once anything is written in it. */
    const sentLocales = () => LOCALES.filter(l => l === DEFAULT_LOCALE || hasContent(drafts[l]));

    /** The checks the API makes, so the owner sees the field to fix instead of a refused save. */
    const check = (locales: Locale[]): FormErrors => {
        const found: FormErrors = { form: {}, blocks: {} };
        if (published && !coverImageId) found.form.cover = text.coverRequired;
        for (const l of locales) {
            const d = drafts[l];
            if (d.title.trim() === '') found.form[`${l}.title`] = text.titleRequired;
            if (published && d.summary.trim() === '') found.form[`${l}.summary`] = text.summaryRequired;
            if (d.sections.length > MAX_BLOCKS) found.form[`${l}.sections`] = fillTemplate(text.tooManySections, { max: String(MAX_BLOCKS) });
            const blocks: Record<string, BlockErrors> = {};
            for (const section of d.sections) {
                if (section.type !== 'image') continue;
                const own: BlockErrors = {};
                if (!section.imageId) own.imageId = text.imageRequired;
                if (section.alt.trim() === '') own.alt = text.altRequired;
                if (Object.keys(own).length > 0) blocks[section.id] = own;
            }
            if (Object.keys(blocks).length > 0) found.blocks[l] = blocks;
        }
        return found;
    };

    const save = async () => {
        const locales = sentLocales();
        const found = check(locales);
        if (errors.any(found)) {
            show(found);
            return;
        }

        const trimmedSlug = slug.trim();
        const input: ArticleInput = {
            // Blank, or the same as now, keeps the slug. On create the API makes one from the title.
            slug: saved && trimmedSlug !== '' && trimmedSlug !== saved.slug ? trimmedSlug : null,
            published,
            coverImageId,
            translations: locales.map(l => ({
                locale: l,
                title: drafts[l].title.trim(),
                summary: drafts[l].summary.trim(),
                sections: drafts[l].sections,
            })),
        };

        setSaving(true);
        setProblem(null);
        errors.set({ form: {}, blocks: {} });
        try {
            const result = saved ? await ArticleService.update(saved.id, input) : await ArticleService.create(input);
            setSaved(result);
            setSlug(result.slug);
            setPublished(result.published);
            setBaseline(JSON.stringify({ ...values, slug: result.slug, published: result.published }));
            draftStore.clear();
            toast.success(text.saved);
            onSaved(result);
        } catch (err) {
            showSaveError(err, locales, drafts);
        } finally {
            setSaving(false);
        }
    };

    /**
     * Shows a refused save in the form. `locales` are the languages in the order they were sent and
     * `sent` their blocks, so the API's indexes point at the right block.
     */
    const showSaveError = (err: unknown, locales: readonly Locale[], sent: Partial<Record<Locale, { sections: ArticleSection[] }>>) => {
        const fields = apiFieldErrors(err);
        if (fields && Object.keys(fields).length > 0) {
            show(errors.fromApi(fields, locales, sent, imageTexts));
            return;
        }
        const message = err instanceof Error ? err.message : text.saveFailed;
        // A 409 carries only its message: the slug is taken, or another save got there first.
        if (/slug/i.test(message)) show({ form: { slug: text.slugTaken }, blocks: {} });
        else if (/changed while saving/i.test(message)) setProblem(text.changed);
        else if (/image was deleted/i.test(message)) setProblem(text.imagesChanged);
        // Any other message is the service's English fallback or the API's own words.
        else setProblem(text.saveFailed);
    };

    const runTranslation = async (target: Locale) => {
        const controller = new AbortController();
        translation.current = controller;
        setProgress({ target, done: 0, total: 0 });
        setTranslateResult(null);
        try {
            const source = drafts[DEFAULT_LOCALE];
            const { result, failed, total } = await translateArticle(
                { locale: DEFAULT_LOCALE, ...source },
                DEFAULT_LOCALE,
                target,
                { onProgress: (done, total) => setProgress({ target, done, total }), signal: controller.signal },
            );
            // When nothing was translated the result is only the Norwegian, so what was there stays.
            if (total > 0 && failed === total) {
                setTranslateResult(text.translateFailed);
                return;
            }
            patchDraft(target, { title: result.title, summary: result.summary, sections: result.sections });
            setTranslateResult(failed > 0 ? fillTemplate(text.translatedPartly, { n: String(failed) }) : text.translated);
        } catch (err) {
            if (!isAbort(err)) setTranslateResult(text.translateFailed);
        } finally {
            translation.current = null;
            setProgress(null);
        }
    };

    const translate = () => {
        if (hasContent(draft)) setConfirmingOverwrite(true);
        else void runTranslation(activeLocale);
    };

    const remove = async () => {
        if (!saved) return;
        setDeleting(true);
        try {
            await ArticleService.remove(saved.id);
            toast.success(text.deleted);
            onDeleted();
        } catch {
            toast.error(text.deleteFailed);
            setDeleting(false);
        }
    };

    /** Loads a restored version into the form, as if it had just been saved. */
    const loadRestored = (result: ArticleAdmin) => {
        const next = valuesOf(result);
        setSaved(result);
        setDrafts(next.drafts);
        setSlug(next.slug);
        setCoverImageId(next.coverImageId);
        setPublished(next.published);
        setBaseline(JSON.stringify(next));
        errors.set({ form: {}, blocks: {} });
        setProblem(null);
        draftStore.clear();
        onSaved(result);
    };

    /** Saves the article as it was last saved, only no longer published. Edits in the form stay as they are. */
    const unpublish = async () => {
        if (!saved) return;
        setDeleting(true);
        try {
            const result = await ArticleService.update(saved.id, {
                slug: null,
                published: false,
                coverImageId: saved.coverImageId,
                translations: saved.translations,
            });
            setSaved(result);
            setPublished(false);
            // The form may still hold edits that were not part of this save.
            setBaseline(JSON.stringify(valuesOf(result)));
            setConfirmingDelete(false);
            toast.success(text.unpublished);
            onSaved(result);
        } catch (err) {
            // Shown in the form like a refused save, so the owner can fix it there.
            setConfirmingDelete(false);
            const sent = saved.translations.flatMap(t => LOCALES.filter(l => l === t.locale));
            const sections = Object.fromEntries(saved.translations.map(t => [t.locale, t])) as Partial<Record<Locale, { sections: ArticleSection[] }>>;
            showSaveError(err, sent, sections);
        } finally {
            setDeleting(false);
        }
    };

    const errorLocales = LOCALES.filter(l => errors.inLocale(errors.current, l));
    const dialogStrings = locale === 'no' ? nbConfirmDialogStrings : undefined;
    // The article in the admin's language when it has that translation, else in Norwegian.
    const viewLocale = saved?.translations.some(t => t.locale === locale) ? locale : DEFAULT_LOCALE;

    return (
        <div ref={root} className="space-y-6 rounded-2xl border border-gray-200 p-5">
            {draftStore.pending && (
                <Alert variant="warning">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>{dict.admin.draftFound}</span>
                        <span className="flex gap-3">
                            <button type="button" onClick={restoreDraft} className="font-semibold underline underline-offset-2">
                                {dict.admin.restoreDraft}
                            </button>
                            <button type="button" onClick={() => { draftStore.clear(); draftStore.dismiss(); }} className="underline underline-offset-2">
                                {dict.admin.discardDraft}
                            </button>
                        </span>
                    </div>
                </Alert>
            )}
            {(problem || errors.any(errors.current)) && (
                // Sticks below the site navbar, so it stays in view while the form scrolls to the marked field.
                <div ref={alerts} className="sticky top-20 z-30 space-y-2 shadow-sm">
                    {problem && <Alert variant="error">{problem}</Alert>}
                    {errors.any(errors.current) && (
                        <Alert variant="error">
                            <p>{text.errorsFound}</p>
                            {errors.current.form.general && <p className="mt-1">{errors.current.form.general}</p>}
                            {errorLocales.length > 0 && (
                                <p className="mt-1">{fillTemplate(text.errorsIn, { locales: errorLocales.map(l => LOCALE_LABELS[l]).join(', ') })}</p>
                            )}
                        </Alert>
                    )}
                </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
                <Toggle checked={published} onChange={setPublished} label={text.published} />
                <div className="flex flex-wrap items-center gap-2">
                    {saved?.published && (
                        <a
                            href={localeHref(viewLocale, `/articles/${saved.slug}`)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-gray-100 text-gray-700 font-medium px-3 py-1.5 text-xs hover:bg-gray-200"
                        >
                            <ArrowTopRightOnSquareIcon className="h-4 w-4" /> {text.view}
                        </a>
                    )}
                    <button
                        type="button"
                        aria-pressed={previewing}
                        onClick={() => setPreviewing(on => !on)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-gray-100 text-gray-700 font-medium px-3 py-1.5 text-xs hover:bg-gray-200 aria-pressed:bg-gray-900 aria-pressed:text-white"
                    >
                        <EyeIcon className="h-4 w-4" /> {text.preview}
                    </button>
                </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
                <div data-invalid={errors.current.form.cover ? true : undefined}>
                    <ImagePicker
                        imageId={coverImageId}
                        onChange={id => { setCoverImageId(id); errors.clearForm('cover'); }}
                        label={text.cover}
                        images={sectionImages}
                        strings={sectionsEditorStrings(locale)}
                    />
                    {errors.current.form.cover && <p className="mt-1 text-xs text-field-error">{errors.current.form.cover}</p>}
                </div>
                {saved && (
                    <div>
                        <TextInput
                            label={text.slug}
                            maxLength={LIMITS.slug}
                            value={slug}
                            error={errors.current.form.slug}
                            onChange={e => { setSlug(e.target.value); errors.clearForm('slug'); }}
                        />
                        <p className="mt-1 text-xs text-gray-500">{text.slugHelp}</p>
                    </div>
                )}
            </div>

            <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <LocaleTabs
                        locales={LOCALES}
                        labels={LOCALE_LABELS}
                        active={activeLocale}
                        onChange={setActiveLocale}
                        filled={Object.fromEntries(LOCALES.map(l => [l, drafts[l].title.trim() !== ''])) as Record<Locale, boolean>}
                        notFilled={dict.admin.notFilled}
                    />
                    {(progress || activeLocale !== DEFAULT_LOCALE) && (
                        <div className="flex flex-wrap items-center gap-2">
                            {progress ? (
                                <>
                                    <span className="text-sm text-gray-700">
                                        {progress.total > 0
                                            ? fillTemplate(text.translating, { done: String(progress.done), total: String(progress.total) })
                                            : dict.admin.translating}
                                        {progress.target !== activeLocale && ` (${LOCALE_LABELS[progress.target]})`}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => translation.current?.abort()}
                                        className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-900 hover:bg-gray-50"
                                    >
                                        {text.cancel}
                                    </button>
                                </>
                            ) : (
                                <button
                                    type="button"
                                    onClick={translate}
                                    disabled={!hasContent(drafts[DEFAULT_LOCALE])}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-gray-100 text-gray-700 font-medium px-3 py-1.5 text-xs hover:bg-gray-200 disabled:opacity-50"
                                >
                                    <LanguageIcon className="h-4 w-4" /> {text.translateFrom}
                                </button>
                            )}
                        </div>
                    )}
                </div>
                {activeLocale !== DEFAULT_LOCALE && translateResult && (
                    <p role="status" className="text-sm text-gray-600">{translateResult}</p>
                )}

                {previewing ? (
                    <ArticlePreview
                        locale={activeLocale}
                        title={draft.title}
                        summary={draft.summary}
                        coverImageId={coverImageId}
                        sections={draft.sections}
                    />
                ) : (
                    // Read-only while a translation into this language runs, so nothing typed is overwritten.
                    <fieldset disabled={progress?.target === activeLocale} className="min-w-0 space-y-4">
                        <TextInput
                            label={text.title}
                            maxLength={LIMITS.title}
                            value={draft.title}
                            error={errors.current.form[`${activeLocale}.title`]}
                            onChange={e => { patchDraft(activeLocale, { title: e.target.value }); errors.clearForm(`${activeLocale}.title`); }}
                        />
                        <TextArea
                            label={text.summary}
                            rows={2}
                            maxLength={LIMITS.summary}
                            value={draft.summary}
                            error={errors.current.form[`${activeLocale}.summary`]}
                            onChange={e => { patchDraft(activeLocale, { summary: e.target.value }); errors.clearForm(`${activeLocale}.summary`); }}
                        />

                        <div>
                            <h3 className="text-sm font-semibold text-gray-700 mb-2">{text.sections}</h3>
                            {errors.current.form[`${activeLocale}.sections`] && (
                                <p className="mb-2 text-sm text-red-600">{errors.current.form[`${activeLocale}.sections`]}</p>
                            )}
                            <BlockErrorsContext.Provider value={{ errors: errors.current.blocks[activeLocale] ?? {}, clear: (id, field) => errors.clearBlock(activeLocale, id, field) }}>
                                <SectionsEditor
                                    sections={draft.sections as Section[]}
                                    onChange={next => patchDraft(activeLocale, { sections: next as ArticleSection[] })}
                                    types={['text', 'image']}
                                    editors={articleEditors}
                                />
                            </BlockErrorsContext.Provider>
                            <p className="mt-2 text-xs text-gray-500">{text.sectionsHelp}</p>
                        </div>
                    </fieldset>
                )}
            </div>

            {saved && <VersionHistory<ArticleAdmin> kind="article" id={saved.id} dirty={dirty} onRestored={loadRestored} />}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 pt-4">
                <div>
                    {saved && (
                        <button
                            type="button"
                            onClick={() => setConfirmingDelete(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-red-600 hover:text-red-700 hover:bg-red-50"
                        >
                            <TrashIcon className="h-4 w-4" /> {text.delete}
                        </button>
                    )}
                </div>
                <div className="flex gap-2">
                    <button type="button" onClick={close} className="rounded-lg px-4 py-2 text-sm text-gray-600 hover:text-gray-900">
                        {text.close}
                    </button>
                    <button
                        type="button"
                        onClick={save}
                        disabled={saving || progress != null}
                        className="rounded-lg bg-primary text-primary-foreground font-semibold px-5 py-2 text-sm hover:brightness-95 disabled:opacity-60 transition"
                    >
                        {saving ? dict.common.saving : text.save}
                    </button>
                </div>
            </div>

            {confirmingOverwrite && (
                <ConfirmDialog
                    title={text.translateFrom}
                    message={text.overwriteConfirm}
                    confirmLabel={text.translate}
                    strings={dialogStrings}
                    onConfirm={() => { setConfirmingOverwrite(false); void runTranslation(activeLocale); }}
                    onClose={() => setConfirmingOverwrite(false)}
                />
            )}

            {confirmingClose && (
                <Danger>
                    <ConfirmDialog
                        title={text.unsavedTitle}
                        message={text.unsavedConfirm}
                        confirmLabel={text.closeWithoutSaving}
                        strings={dialogStrings}
                        onConfirm={() => { setConfirmingClose(false); onClose(); }}
                        onClose={() => setConfirmingClose(false)}
                    />
                </Danger>
            )}

            {confirmingDelete && saved && (
                <Danger>
                    <ConfirmDialog
                        title={text.deleteTitle}
                        message={text.deleteConfirm}
                        confirmLabel={text.deleteButton}
                        strings={dialogStrings}
                        busy={deleting}
                        onConfirm={() => void remove()}
                        onClose={() => setConfirmingDelete(false)}
                    >
                        {saved.published && (
                            <button
                                type="button"
                                disabled={deleting}
                                onClick={() => void unpublish()}
                                className="text-sm font-semibold text-gray-900 underline underline-offset-2 disabled:opacity-50"
                            >
                                {text.unpublishInstead}
                            </button>
                        )}
                    </ConfirmDialog>
                </Danger>
            )}
        </div>
    );
}
