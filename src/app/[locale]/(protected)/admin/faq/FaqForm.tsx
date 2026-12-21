"use client";

import { useEffect, useId, useRef, useState } from 'react';
import { toast } from '@sjolystinnovation/app-kit/toast';
import { TrashIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { apiErrorCode, apiFieldErrors } from '@sjolystinnovation/app-kit/api';
import { LocaleTabs } from '@sjolystinnovation/app-kit/admin';
import { nbConfirmDialogStrings } from '@sjolystinnovation/app-kit/locales/nb';
import { Alert, ConfirmDialog, fillTemplate, TextArea, TextInput, Toggle } from '@sjolystinnovation/app-kit/ui';
import FaqService, { anchorFrom, ANCHOR_PATTERN, NESTEN_NY_ANCHOR, RESERVED_ANCHORS, type FaqItemAdmin, type FaqItemInput } from '@/services/faqService';
import { DEFAULT_LOCALE, LOCALE_LABELS, LOCALES, type Locale } from '@/i18n/config';
import { useDictionary } from '@/i18n/DictionaryProvider';
import VersionHistory from '@/components/admin/VersionHistory';
import SuggestionNotice from '@/components/admin/SuggestionNotice';
import Danger from '@/components/admin/Danger';
import { TranslateButton, TranslateStatus, useTranslator, type TranslateRun } from '@/components/admin/TranslateButton';

const LIMITS = { anchor: 80, question: 200, answer: 4000 } as const;

interface Draft {
    question: string;
    answer: string;
}

/** What the form edits, as the unsaved check compares it. */
interface FormValues {
    drafts: Record<Locale, Draft>;
    anchor: string;
    published: boolean;
}

const hasContent = (draft: Draft) => draft.question.trim() !== '' || draft.answer.trim() !== '';

function valuesOf(item: FaqItemAdmin | null): FormValues {
    return {
        drafts: Object.fromEntries(LOCALES.map(l => {
            const t = item?.translations.find(x => x.locale === l);
            return [l, { question: t?.question ?? '', answer: t?.answer ?? '' }];
        })) as Record<Locale, Draft>,
        anchor: item?.anchor ?? '',
        published: item?.isPublished ?? false,
    };
}

// Translations[1].Question, as the API names the field of a language in the order it was sent.
const TRANSLATION_KEY = /^translations\[(\d+)\]\.(question|answer)$/i;

/** Asks the translate route for the question and answer in `to`. Gives null when it failed. */
async function translatePair(texts: [string, string], to: Locale, signal: AbortSignal): Promise<[string, string] | null> {
    const response = await fetch('/api/translate/texts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: DEFAULT_LOCALE, to, texts }),
        signal,
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { texts?: unknown };
    return Array.isArray(body.texts) && body.texts.length === 2 ? (body.texts as [string, string]) : null;
}

export default function FaqForm({ item, takenAnchors, onSaved, onRestored, onClose, onDeleted }: {
    item: FaqItemAdmin | null;
    /** The anchors of the other items, so a clash shows before the save. */
    takenAnchors: string[];
    onSaved: (item: FaqItemAdmin) => void;
    /** Called after a version is restored. The form stays open with the restored item. */
    onRestored?: (item: FaqItemAdmin) => void;
    onClose: () => void;
    onDeleted: () => void;
}) {
    const { dict, locale } = useDictionary();
    const text = dict.admin.faq;
    const shared = dict.admin.articlesForm;
    const headingId = useId();
    const dialog = useRef<HTMLDialogElement>(null);

    const [activeLocale, setActiveLocale] = useState<Locale>(DEFAULT_LOCALE);
    const [drafts, setDrafts] = useState(() => valuesOf(item).drafts);
    const [anchor, setAnchor] = useState(item?.anchor ?? '');
    // A new item takes its anchor from the Norwegian question until the anchor is edited by hand.
    const [anchorEdited, setAnchorEdited] = useState(item != null);
    const [published, setPublished] = useState(item?.isPublished ?? false);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [problem, setProblem] = useState<string | null>(null);
    // The item's updatedAt as last loaded, saved or restored. A save sends it, so one made from an outdated form is refused.
    const [loadedAt, setLoadedAt] = useState(item?.updatedAt);
    const [saving, setSaving] = useState(false);

    const [baseline, setBaseline] = useState(() => JSON.stringify(valuesOf(item)));
    const dirty = JSON.stringify({ drafts, anchor, published } satisfies FormValues) !== baseline;
    const [confirmingClose, setConfirmingClose] = useState(false);
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const translator = useTranslator();

    useEffect(() => {
        const element = dialog.current;
        const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        element?.showModal();
        return () => {
            if (element?.open) element.close();
            if (opener?.isConnected) opener.focus();
        };
    }, []);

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

    const clearError = (key: string) => setErrors(prev => {
        if (!(key in prev)) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
    });

    const patchDraft = (target: Locale, changes: Partial<Draft>) => {
        setDrafts(prev => ({ ...prev, [target]: { ...prev[target], ...changes } }));
        if (target === DEFAULT_LOCALE && changes.question !== undefined && !anchorEdited) {
            setAnchor(anchorFrom(changes.question, LIMITS.anchor));
            clearError('anchor');
        }
    };

    /** Shows the errors, on the tab of the first language that has one when the open tab has none. */
    const show = (found: Record<string, string>) => {
        setErrors(found);
        const withErrors = LOCALES.filter(l => Object.keys(found).some(key => key.startsWith(`${l}.`)));
        if (withErrors.length > 0 && !withErrors.includes(activeLocale)) setActiveLocale(withErrors[0]);
    };

    /** The languages saved: Norwegian always, English once anything is written in it. */
    const sentLocales = () => LOCALES.filter(l => l === DEFAULT_LOCALE || hasContent(drafts[l]));

    /** The checks the API makes, so the owner sees the field to fix instead of a refused save. */
    const check = (locales: Locale[]): Record<string, string> => {
        const found: Record<string, string> = {};
        const trimmed = anchor.trim();
        if (trimmed === '') found.anchor = text.anchorRequired;
        else if (!ANCHOR_PATTERN.test(trimmed)) found.anchor = text.anchorInvalid;
        else if (RESERVED_ANCHORS.includes(trimmed)) found.anchor = text.anchorReserved;
        else if (takenAnchors.includes(trimmed)) found.anchor = text.anchorTaken;
        for (const l of locales) {
            if (drafts[l].question.trim() === '') found[`${l}.question`] = text.questionRequired;
            if (drafts[l].answer.trim() === '') found[`${l}.answer`] = text.answerRequired;
        }
        return found;
    };

    /** Maps the API's field errors back to the form. `Translations[i]` is `locales[i]`. */
    const fromApi = (fields: Record<string, string[]>, locales: readonly Locale[]) => {
        const found: Record<string, string> = {};
        const general: string[] = [];
        for (const [key, messages] of Object.entries(fields)) {
            const message = messages.join(' ');
            const match = TRANSLATION_KEY.exec(key);
            const target = match ? locales[Number(match[1])] : undefined;
            if (/^anchor$/i.test(key)) found.anchor = message;
            else if (match && target) found[`${target}.${match[2].toLowerCase()}`] = message;
            else general.push(message);
        }
        if (general.length > 0) found.general = general.join(' ');
        return found;
    };

    const save = async () => {
        const locales = sentLocales();
        const found = check(locales);
        if (Object.keys(found).length > 0) {
            show(found);
            return;
        }

        const input: FaqItemInput = {
            anchor: anchor.trim(),
            isPublished: published,
            translations: locales.map(l => ({ locale: l, question: drafts[l].question.trim(), answer: drafts[l].answer.trim() })),
            ...(item && loadedAt ? { expectedUpdatedAt: loadedAt } : {}),
        };

        setSaving(true);
        setProblem(null);
        setErrors({});
        try {
            const result = item ? await FaqService.update(item.id, input) : await FaqService.create(input);
            setLoadedAt(result.updatedAt);
            toast.success(text.saved);
            onSaved(result);
        } catch (err) {
            const fields = apiFieldErrors(err);
            const message = err instanceof Error ? err.message : '';
            if (apiErrorCode(err) === 'faqChanged') {
                // The form stays as it is, so nothing typed is lost.
                setProblem(dict.admin.faqChanged);
                toast.error(dict.admin.faqChanged);
            } else if (fields && Object.keys(fields).length > 0) show(fromApi(fields, locales));
            // A 409 carries only its message: the anchor is taken, or another save got there first.
            else if (/anchor/i.test(message)) show({ anchor: text.anchorTaken });
            else if (/changed while saving/i.test(message)) setProblem(text.changed);
            else setProblem(text.saveFailed);
        } finally {
            setSaving(false);
        }
    };

    /** Loads a restored version into the form, as if it had just been saved. */
    const loadRestored = (result: FaqItemAdmin) => {
        const next = valuesOf(result);
        setDrafts(next.drafts);
        setAnchor(next.anchor);
        setAnchorEdited(true);
        setPublished(next.published);
        setBaseline(JSON.stringify(next));
        setLoadedAt(result.updatedAt);
        setErrors({});
        setProblem(null);
        onRestored?.(result);
    };

    const runTranslation = (target: Locale): TranslateRun => async signal => {
        const source = drafts[DEFAULT_LOCALE];
        // A request that fails says so in the form's own words. Only Cancel stops without a word.
        const result = await translatePair([source.question, source.answer], target, signal).catch(err => {
            if (signal.aborted) throw err;
            return null;
        });
        if (!result) return shared.translateFailed;
        setDrafts(prev => ({ ...prev, [target]: { question: result[0], answer: result[1] } }));
        clearError(`${target}.question`);
        clearError(`${target}.answer`);
        return shared.translated;
    };

    const remove = async () => {
        if (!item) return;
        setDeleting(true);
        try {
            await FaqService.remove(item.id);
            toast.success(text.deleted);
            onDeleted();
        } catch {
            toast.error(text.deleteFailed);
            setDeleting(false);
        }
    };

    const draft = drafts[activeLocale];
    const dialogStrings = locale === 'no' ? nbConfirmDialogStrings : undefined;
    const errorLocales = LOCALES.filter(l => Object.keys(errors).some(key => key.startsWith(`${l}.`)));
    const hasErrors = Object.keys(errors).length > 0;

    return (
        <dialog
            ref={dialog}
            aria-labelledby={headingId}
            onCancel={e => {
                // Escape goes through the unsaved check like the close button.
                e.preventDefault();
                if (!saving && !deleting) close();
            }}
            onClose={e => {
                // A browser may close the dialog on a repeated Escape even though cancel was prevented.
                // It opens again, so the form and the unsaved check stay in view.
                const element = e.currentTarget;
                if (element.open || !element.isConnected) return;
                element.showModal();
                if (!saving && !deleting) close();
            }}
            className="m-auto w-full max-w-2xl rounded-2xl p-0 shadow-xl backdrop:bg-black/40"
        >
            <div className="max-h-[90vh] overflow-y-auto p-6 space-y-5">
                <div className="flex items-center justify-between gap-3">
                    <h2 id={headingId} className="font-bold text-gray-900">{item ? text.editItem : text.newItem}</h2>
                    <button type="button" onClick={close} disabled={saving} aria-label={shared.close} className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-100 disabled:opacity-50">
                        <XMarkIcon className="h-5 w-5" />
                    </button>
                </div>

                <SuggestionNotice type="faq" id={item?.id} />

                {(problem || hasErrors) && (
                    <div className="space-y-2">
                        {problem && <Alert variant="error">{problem}</Alert>}
                        {hasErrors && (
                            <Alert variant="error">
                                <p>{text.errorsFound}</p>
                                {errors.general && <p className="mt-1">{errors.general}</p>}
                                {errorLocales.length > 0 && (
                                    <p className="mt-1">{fillTemplate(shared.errorsIn, { locales: errorLocales.map(l => LOCALE_LABELS[l]).join(', ') })}</p>
                                )}
                            </Alert>
                        )}
                    </div>
                )}

                <Toggle checked={published} onChange={setPublished} label={text.published} />

                <div>
                    <TextInput
                        label={text.anchor}
                        maxLength={LIMITS.anchor}
                        value={anchor}
                        error={errors.anchor}
                        onChange={e => { setAnchor(e.target.value.toLowerCase()); setAnchorEdited(true); clearError('anchor'); }}
                    />
                    <p className="mt-1 text-xs text-gray-500">
                        {fillTemplate(text.anchorHelp, { path: `/faq#${anchor.trim() || '…'}` })}
                    </p>
                    {item?.anchor === NESTEN_NY_ANCHOR && (
                        <p className="mt-1 text-xs text-gray-500">{text.nestenNyNote}</p>
                    )}
                </div>

                <div className="space-y-4">
                    <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <LocaleTabs
                                locales={LOCALES}
                                labels={LOCALE_LABELS}
                                active={activeLocale}
                                onChange={setActiveLocale}
                                filled={Object.fromEntries(LOCALES.map(l => [l, drafts[l].question.trim() !== ''])) as Record<Locale, boolean>}
                                notFilled={dict.admin.notFilled}
                            />
                            <TranslateButton
                                translator={translator}
                                label={shared.translateFrom}
                                target={activeLocale}
                                hidden={activeLocale === DEFAULT_LOCALE}
                                disabled={!hasContent(drafts[DEFAULT_LOCALE])}
                                willOverwrite={() => hasContent(drafts[activeLocale])}
                                run={runTranslation(activeLocale)}
                            />
                        </div>
                        <TranslateStatus translator={translator} target={activeLocale} />
                    </div>

                    {/* Read-only while the translation runs, so nothing typed is overwritten. */}
                    <fieldset disabled={translator.runningTarget === activeLocale} className="min-w-0 space-y-4">
                        <TextInput
                            label={text.question}
                            maxLength={LIMITS.question}
                            value={draft.question}
                            error={errors[`${activeLocale}.question`]}
                            onChange={e => { patchDraft(activeLocale, { question: e.target.value }); clearError(`${activeLocale}.question`); }}
                        />
                        <div>
                            <TextArea
                                label={text.answer}
                                rows={8}
                                maxLength={LIMITS.answer}
                                value={draft.answer}
                                error={errors[`${activeLocale}.answer`]}
                                onChange={e => { patchDraft(activeLocale, { answer: e.target.value }); clearError(`${activeLocale}.answer`); }}
                            />
                            <p className="mt-1 text-xs text-gray-500">{text.answerHelp}</p>
                        </div>
                    </fieldset>
                </div>

                {item && <VersionHistory<FaqItemAdmin> kind="faq" id={item.id} dirty={dirty} onRestored={loadRestored} />}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 pt-4">
                    <div>
                        {item && (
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
                        <button type="button" onClick={close} disabled={saving} className="rounded-lg px-4 py-2 text-sm text-gray-600 hover:text-gray-900 disabled:opacity-50">
                            {shared.close}
                        </button>
                        <button
                            type="button"
                            onClick={save}
                            disabled={saving || translator.running}
                            className="rounded-lg bg-primary text-primary-foreground font-semibold px-5 py-2 text-sm hover:brightness-95 disabled:opacity-60 transition"
                        >
                            {saving ? dict.common.saving : text.save}
                        </button>
                    </div>
                </div>
            </div>

            {confirmingClose && (
                <Danger>
                    <ConfirmDialog
                        title={shared.unsavedTitle}
                        message={shared.unsavedConfirm}
                        confirmLabel={shared.closeWithoutSaving}
                        strings={dialogStrings}
                        onConfirm={() => { setConfirmingClose(false); onClose(); }}
                        onClose={() => setConfirmingClose(false)}
                    />
                </Danger>
            )}

            {confirmingDelete && item && (
                <Danger>
                    <ConfirmDialog
                        title={text.deleteTitle}
                        message={text.deleteConfirm}
                        confirmLabel={shared.deleteButton}
                        strings={dialogStrings}
                        busy={deleting}
                        onConfirm={() => void remove()}
                        onClose={() => setConfirmingDelete(false)}
                    />
                </Danger>
            )}
        </dialog>
    );
}
