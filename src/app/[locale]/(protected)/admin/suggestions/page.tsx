"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from '@sjolystinnovation/app-kit/toast';
import { apiErrorCode, apiFieldErrors } from '@sjolystinnovation/app-kit/api';
import { Alert, fillTemplate } from '@sjolystinnovation/app-kit/ui';
import SuggestionService, {
    APPROVE_FALLBACK, SUGGESTION_GONE, type Suggestion, type SuggestionDetail, type SuggestionType,
} from '@/services/suggestionService';
import SuggestionDiff from '@/components/admin/SuggestionDiff';
import ArticleSuggestionDiff from '@/components/admin/ArticleSuggestionDiff';
import FaqSuggestionDiff from '@/components/admin/FaqSuggestionDiff';
import { localeHref } from '@/i18n/config';
import { useDictionary } from '@/i18n/DictionaryProvider';
import { formatDateTime } from '@/lib/format';

type Tab = 'pending' | 'decided';

const STATUS_TONES: Record<Suggestion['status'], string> = {
    pending: 'bg-amber-100 text-amber-800',
    approved: 'bg-emerald-100 text-emerald-800',
    rejected: 'bg-gray-100 text-gray-600',
    outdated: 'bg-gray-100 text-gray-600',
};

/** The editor of each kind of item, which opens the item named in `?edit=`. */
const EDITORS: Record<SuggestionType, string> = {
    build: '/admin/builds',
    article: '/admin/articles',
    faq: '/admin/faq',
};

type SuggestionText = ReturnType<typeof useDictionary>['dict']['admin']['suggestions'];

/** True for the kinds of item this page can show. The API may know more. */
const isKnown = (type: string): type is SuggestionType => Object.hasOwn(EDITORS, type);

/** The words for a kind of item, with the general words for a kind the page does not know. */
const typeText = (type: string, text: SuggestionText): { kind: string; approved: string; changed: string; open?: string } =>
    isKnown(type) ? text.types[type] : text.unknownType;

/** The text for an outdated reason. The API sends a code for the reasons it knows, and other text as it is. */
function outdatedText(reason: string, type: string, text: SuggestionText) {
    if (reason === 'changed') return typeText(type, text).changed;
    const reasons: Record<string, string> = text.outdatedReasons;
    return Object.hasOwn(reasons, reason) ? reasons[reason] : reason;
}

/** The changes of a suggestion, drawn for its kind of item. */
function Changes({ detail }: { detail: SuggestionDetail }) {
    switch (detail.entityType) {
        case 'article': return <ArticleSuggestionDiff current={detail.current} proposed={detail.proposed} />;
        case 'faq': return <FaqSuggestionDiff current={detail.current} proposed={detail.proposed} />;
        default: return <SuggestionDiff current={detail.current} proposed={detail.proposed} />;
    }
}

/** The title of the item, or the deleted label when the API sends none because the item was deleted. */
const titleOf = (suggestion: Suggestion, text: SuggestionText) => suggestion.title || text.deletedTitle;

/** How an approve or reject that the API refused ended, for the page to report and reload. */
type Refusal = { kind: 'outdated'; suggestion: Suggestion; message: string } | { kind: 'decided' };

function SuggestionCard({ suggestion, onDone, onRefused }: {
    suggestion: Suggestion;
    /** Reloads the list. Settles when the reload has finished, whether it worked or not. */
    onDone: () => Promise<void>;
    onRefused: (refusal: Refusal) => Promise<void>;
}) {
    const { locale, dict } = useDictionary();
    const text = dict.admin.suggestions;
    const pending = suggestion.status === 'pending';
    const known = isKnown(suggestion.entityType);
    const kind = typeText(suggestion.entityType, text);
    const [detail, setDetail] = useState<SuggestionDetail | null>(null);
    const [detailFailed, setDetailFailed] = useState(false);
    const [busy, setBusy] = useState(false);
    // The API's reasons when it refused to save the suggested computer. The suggestion stays waiting.
    const [errors, setErrors] = useState<string[]>([]);

    useEffect(() => {
        if (!pending || !known) return;
        let current = true;
        SuggestionService.get(suggestion.id)
            .then(found => { if (current) setDetail(found); })
            .catch(() => { if (current) setDetailFailed(true); });
        return () => { current = false; };
    }, [pending, known, suggestion.id]);

    /** Handles a refusal both actions share, giving its reload. Null when it is not one of them. */
    const refused = (err: unknown) => {
        const code = apiErrorCode(err);
        if (code === 'suggestionOutdated') {
            return onRefused({ kind: 'outdated', suggestion, message: err instanceof Error ? err.message : '' });
        }
        if (code === 'suggestionDecided') {
            return onRefused({ kind: 'decided' });
        }
        return null;
    };

    // After a decision, or a refusal that decided the suggestion, the buttons stay off until the reload has
    // finished. It normally takes the card away. A card still there after it gets working buttons again.
    const approve = async () => {
        setBusy(true);
        setErrors([]);
        try {
            await SuggestionService.approve(suggestion.id);
        } catch (err) {
            const message = err instanceof Error ? err.message : '';
            // A deleted suggestion or item: the reload takes the card away.
            const reload = refused(err) ?? (message === SUGGESTION_GONE ? onDone() : null);
            if (reload) {
                await reload;
                setBusy(false);
                return;
            }
            setBusy(false);
            // The item was saved at the same moment. The suggestion still waits, so the admin can try again.
            if (apiErrorCode(err) === 'suggestionBusy') {
                toast.error(text.approveFailed);
                return;
            }
            const fieldErrors = apiFieldErrors(err);
            if (fieldErrors) setErrors([...new Set(Object.values(fieldErrors).flat())]);
            // The API's reason, such as a class, condition or part that was deleted since.
            else if (message && message !== APPROVE_FALLBACK) setErrors([message]);
            else toast.error(text.approveFailed);
            return;
        }
        toast.success(kind.approved);
        await onDone();
        setBusy(false);
    };

    const reject = async () => {
        setBusy(true);
        setErrors([]);
        try {
            await SuggestionService.reject(suggestion.id);
        } catch (err) {
            const reload = refused(err);
            if (reload) {
                await reload;
                setBusy(false);
                return;
            }
            setBusy(false);
            toast.error(text.rejectFailed);
            return;
        }
        toast.success(text.rejected);
        await onDone();
        setBusy(false);
    };

    const titleId = `suggestion-${suggestion.id}-title`;

    return (
        <article id={`suggestion-${suggestion.id}`} aria-labelledby={titleId} className="scroll-mt-24 rounded-2xl border border-gray-200 px-5 py-4">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wide text-gray-500">{kind.kind}</p>
                    <h3 id={titleId} className="font-bold text-gray-900 break-words">{titleOf(suggestion, text)}</h3>
                    <p className="text-sm text-gray-500">
                        <span>{fillTemplate(text.byline, { client: suggestion.clientName, time: formatDateTime(suggestion.createdAt, locale) })}</span>
                        {known && kind.open && suggestion.title !== '' && (
                            <>
                                {' · '}
                                <Link href={localeHref(locale, `${EDITORS[suggestion.entityType]}?edit=${suggestion.entityId}`)} className="text-gray-900 underline underline-offset-2">
                                    {kind.open}
                                </Link>
                            </>
                        )}
                    </p>
                </div>
                <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS_TONES[suggestion.status]}`}>
                    {text.status[suggestion.status] ?? suggestion.status}
                </span>
            </div>

            <p className="my-3 rounded-xl bg-gray-50 px-4 py-2.5 text-sm text-gray-700 break-words">
                <span className="font-bold text-gray-900">{text.reason}</span> {suggestion.reason}
            </p>

            {suggestion.status === 'outdated' && (
                <p className="text-sm text-gray-500">
                    {suggestion.outdatedReason ? `${outdatedText(suggestion.outdatedReason, suggestion.entityType, text)} ` : ''}
                    {fillTemplate(text.askAgain, { client: suggestion.clientName })}
                </p>
            )}

            {pending && (
                <>
                    {!known ? (
                        <p className="text-sm text-gray-500">{text.cannotShow}</p>
                    ) : detail ? (
                        <Changes detail={detail} />
                    ) : detailFailed ? (
                        <p className="text-sm text-red-700">{text.detailFailed}</p>
                    ) : (
                        <p className="text-sm text-gray-500">{dict.common.loading}</p>
                    )}
                    {errors.length > 0 && (
                        <Alert variant="error" className="mt-3">
                            <p>{fillTemplate(text.invalid, { client: suggestion.clientName })}</p>
                            <ul className="mt-1 list-disc pl-5">
                                {errors.map(message => <li key={message}>{message}</li>)}
                            </ul>
                        </Alert>
                    )}
                    <div className="mt-3 flex justify-end gap-2.5">
                        <button
                            type="button"
                            onClick={() => void reject()}
                            disabled={busy}
                            className="rounded-lg border border-gray-300 bg-white px-3.5 py-1.5 text-sm font-semibold text-gray-900 hover:bg-gray-50 disabled:opacity-50"
                        >
                            {text.reject}
                        </button>
                        <button
                            type="button"
                            onClick={() => void approve()}
                            disabled={busy}
                            className="rounded-lg border border-gray-900 bg-gray-900 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-50"
                        >
                            {text.approve}
                        </button>
                    </div>
                </>
            )}
        </article>
    );
}

export default function AdminSuggestionsPage() {
    const { dict } = useDictionary();
    const text = dict.admin.suggestions;
    const [tab, setTab] = useState<Tab>('pending');
    const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
    const [count, setCount] = useState<number | null>(null);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    const [notice, setNotice] = useState<{ variant: 'warning' | 'info'; message: string } | null>(null);
    // Each load counts up, so the answer of an older one is dropped.
    const run = useRef(0);

    const load = useCallback((which: Tab): Promise<void> => {
        const mine = ++run.current;
        SuggestionService.count()
            .then(pending => { if (mine === run.current) setCount(pending); })
            .catch(() => { /* The tab works without the number. */ });
        return SuggestionService.list(which === 'pending' ? 'pending' : undefined)
            .then(list => {
                if (mine !== run.current) return;
                setSuggestions(which === 'pending' ? list : list.filter(s => s.status !== 'pending'));
                setFailed(false);
            })
            .catch(() => { if (mine === run.current) setFailed(true); })
            .finally(() => { if (mine === run.current) setLoading(false); });
    }, []);

    useEffect(() => {
        void load('pending');
        // Drops the answers that arrive after the page is gone. The ref object never changes, only its count.
        const loads = run;
        return () => { loads.current++; };
    }, [load]);

    // A link from the build editor names one suggestion in the address. The cards are drawn after the list
    // loads, so the browser could not scroll to it on arrival.
    const scrolled = useRef(false);
    useEffect(() => {
        if (loading || scrolled.current || !window.location.hash) return;
        scrolled.current = true;
        document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView?.({ block: 'start' });
    }, [loading, suggestions]);

    const show = (next: Tab) => {
        if (next === tab) return;
        setTab(next);
        setNotice(null);
        setLoading(true);
        void load(next);
    };

    const done = () => {
        setNotice(null);
        return load(tab);
    };

    const refused = async (refusal: Refusal) => {
        if (refusal.kind === 'decided') {
            setNotice({ variant: 'info', message: text.decided });
            return load(tab);
        }
        const { suggestion } = refusal;
        const reloaded = load(tab);
        // The reason as the suggestion now holds it, or the API's message when it cannot be read again.
        const reason = await SuggestionService.get(suggestion.id)
            .then(found => found.suggestion.outdatedReason ?? refusal.message)
            .catch(() => refusal.message);
        setNotice({
            variant: 'warning',
            message: fillTemplate(text.outdated, { title: titleOf(suggestion, text), reason: outdatedText(reason, suggestion.entityType, text), client: suggestion.clientName }).replace(/ {2,}/g, ' '),
        });
        await reloaded;
    };

    const tabClass = (active: boolean) =>
        `rounded-full border px-3.5 py-1 text-sm font-semibold ${active ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 text-gray-700 hover:bg-gray-50'}`;

    return (
        <div className="space-y-4">
            {/* The admin shell already shows the page title. */}
            <p className="text-sm text-gray-600">{text.lead}</p>

            <div className="flex gap-2">
                <button type="button" aria-pressed={tab === 'pending'} onClick={() => show('pending')} className={tabClass(tab === 'pending')}>
                    {count == null ? text.tabPending : fillTemplate(text.tabPendingCount, { n: String(count) })}
                </button>
                <button type="button" aria-pressed={tab === 'decided'} onClick={() => show('decided')} className={tabClass(tab === 'decided')}>
                    {text.tabDecided}
                </button>
            </div>

            {notice && <Alert variant={notice.variant}>{notice.message}</Alert>}

            {loading ? (
                <p className="text-gray-500">{dict.common.loading}</p>
            ) : failed ? (
                <p className="text-red-700">{text.loadFailed}</p>
            ) : suggestions.length === 0 ? (
                <p className="text-gray-500">{tab === 'pending' ? text.noPending : text.noDecided}</p>
            ) : (
                <div className="space-y-3.5">
                    {suggestions.map(suggestion => (
                        <SuggestionCard key={suggestion.id} suggestion={suggestion} onDone={done} onRefused={refused} />
                    ))}
                </div>
            )}
        </div>
    );
}
