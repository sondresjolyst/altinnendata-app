"use client";

import { useEffect, useRef, useState } from 'react';
import { LanguageIcon } from '@heroicons/react/24/outline';
import { nbConfirmDialogStrings } from '@sjolystinnovation/app-kit/locales/nb';
import { ConfirmDialog, fillTemplate } from '@sjolystinnovation/app-kit/ui';
import { LOCALE_LABELS, type Locale } from '@/i18n/config';
import { useDictionary } from '@/i18n/DictionaryProvider';

/**
 * Translates and writes the result into the form. Gives the message to show when it is done, or
 * nothing. Throwing shows the error's message, or that the translation failed when it has none.
 * A run stopped by `signal` shows nothing.
 */
export type TranslateRun = (signal: AbortSignal, onProgress: (done: number, total: number) => void) => Promise<string | null | void>;

export interface TranslateRequest {
    /** The language the run writes into, when it writes into one. Progress names it on the other tabs. */
    target?: Locale;
    /** The language the run translates from, when the form locks the others while it runs. */
    source?: Locale;
    /** True when the run would replace text already written, so the admin is asked first. */
    willOverwrite: () => boolean;
    run: TranslateRun;
}

interface Progress {
    target?: Locale;
    source?: Locale;
    /** Whether a {@link TranslateButton} started the run, so focus moves only then. */
    fromButton: boolean;
    done: number;
    total: number;
}

const isAbort = (err: unknown) => err instanceof DOMException && err.name === 'AbortError';

/** The state of one form's translations, shared by its {@link TranslateButton} and {@link TranslateStatus}. */
export function useTranslator() {
    const { dict } = useDictionary();
    const [progress, setProgress] = useState<Progress | null>(null);
    const [result, setResult] = useState<string | null>(null);
    const [pending, setPending] = useState<{ request: TranslateRequest; fromButton: boolean } | null>(null);
    const controller = useRef<AbortController | null>(null);
    const mounted = useRef(true);

    // A translation still running when the form closes stops there.
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            controller.current?.abort();
        };
    }, []);

    const execute = async ({ target, source, run }: TranslateRequest, fromButton: boolean) => {
        const current = new AbortController();
        controller.current = current;
        setProgress({ target, source, fromButton, done: 0, total: 0 });
        setResult(null);
        try {
            const message = await run(current.signal, (done, total) => {
                if (mounted.current) setProgress({ target, source, fromButton, done, total });
            });
            if (mounted.current && !current.signal.aborted && message) setResult(message);
        } catch (err) {
            if (!mounted.current || current.signal.aborted || isAbort(err)) return;
            // The reason the API gave, when there is one.
            setResult(err instanceof Error && err.message.trim() !== '' ? err.message : dict.admin.articlesForm.translateFailed);
        } finally {
            if (controller.current === current) controller.current = null;
            if (mounted.current) setProgress(null);
        }
    };

    return {
        progress,
        result,
        pending,
        running: progress != null,
        /** The language being translated into, while a run that names one goes on. */
        runningTarget: progress?.target,
        /** The language being translated from, while a run that names one goes on. */
        runningSource: progress?.source,
        /** Whether a {@link TranslateButton} started the run going on. */
        startedByButton: progress?.fromButton ?? false,
        /** Asks first when the run would replace text, and runs it otherwise. */
        start(request: TranslateRequest, { fromButton = false } = {}) {
            if (controller.current) return;
            if (request.willOverwrite()) setPending({ request, fromButton });
            else void execute(request, fromButton);
        },
        confirm() {
            const current = pending;
            setPending(null);
            if (current) void execute(current.request, current.fromButton);
        },
        dismiss: () => setPending(null),
        cancel: () => controller.current?.abort(),
        clearResult: () => setResult(null),
    };
}

export type Translator = ReturnType<typeof useTranslator>;

/**
 * The translate button of an admin form. It turns into Cancel while a run goes on and asks before a run
 * replaces text already written. Render a {@link TranslateStatus} with it for the progress and the result.
 */
export function TranslateButton({ translator, label, target, source, willOverwrite, run, disabled = false, hidden = false }: {
    translator: Translator;
    label: string;
    target?: Locale;
    source?: Locale;
    willOverwrite: () => boolean;
    run: TranslateRun;
    disabled?: boolean;
    /** Hides the button while no run goes on. Cancel and the confirm still show. */
    hidden?: boolean;
}) {
    const { dict, locale } = useDictionary();
    const text = dict.admin.articlesForm;
    const button = useRef<HTMLButtonElement>(null);
    const cancel = useRef<HTMLButtonElement>(null);
    const wasRunning = useRef(false);
    const { running, startedByButton } = translator;

    // The button that started a run is replaced by Cancel, so focus follows it there and back.
    // A run started elsewhere, such as an import, leaves focus where it is.
    useEffect(() => {
        if (running && !wasRunning.current && startedByButton) cancel.current?.focus();
        if (!running && wasRunning.current && (document.activeElement == null || document.activeElement === document.body)) {
            button.current?.focus();
        }
        wasRunning.current = running;
    }, [running, startedByButton]);

    return (
        <>
            {running ? (
                <button
                    ref={cancel}
                    type="button"
                    onClick={translator.cancel}
                    className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-900 hover:bg-gray-50"
                >
                    {text.cancel}
                </button>
            ) : !hidden && (
                <button
                    ref={button}
                    type="button"
                    onClick={() => translator.start({ target, source, willOverwrite, run }, { fromButton: true })}
                    disabled={disabled}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gray-100 text-gray-700 font-medium px-3 py-1.5 text-xs hover:bg-gray-200 disabled:opacity-50"
                >
                    <LanguageIcon className="h-4 w-4" /> {label}
                </button>
            )}
            {translator.pending && (
                <ConfirmDialog
                    title={label}
                    message={text.overwriteConfirm}
                    confirmLabel={text.translate}
                    strings={locale === 'no' ? nbConfirmDialogStrings : undefined}
                    onConfirm={translator.confirm}
                    onClose={translator.dismiss}
                />
            )}
        </>
    );
}

/**
 * The progress and the result of a form's translations. Always rendered, so screen readers hear them
 * as the text changes. `target` is the language on screen. Progress into another one names it.
 */
export function TranslateStatus({ translator, target }: { translator: Translator; target?: Locale }) {
    const { dict } = useDictionary();
    const text = dict.admin.articlesForm;
    const { progress, result } = translator;
    const status = progress
        ? `${progress.total > 0
            ? fillTemplate(text.translating, { done: String(progress.done), total: String(progress.total) })
            : dict.admin.translating}${progress.target != null && progress.target !== target ? ` (${LOCALE_LABELS[progress.target]})` : ''}`
        : result ?? '';

    return (
        <div className={status ? 'mt-2 flex flex-wrap items-center gap-2' : 'flex'}>
            <p role="status" aria-live="polite" className={progress ? 'text-sm text-gray-700' : 'text-sm text-gray-600'}>
                {status}
            </p>
            {!progress && result && (
                <button
                    type="button"
                    onClick={translator.clearResult}
                    className="text-xs text-gray-500 hover:text-gray-900"
                >
                    {text.close}
                </button>
            )}
        </div>
    );
}
