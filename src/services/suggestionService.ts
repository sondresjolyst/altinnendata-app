import axiosInstance from './axiosInstance';
import { request } from '@sjolystinnovation/app-kit/api';
import { REVALIDATE_TARGETS, revalidateTarget } from '@/lib/cacheTags';
import type { ArticleAdmin } from './articleService';
import type { BuildAdmin } from './buildService';
import type { FaqItemAdmin } from './faqService';

export type SuggestionStatus = 'pending' | 'approved' | 'rejected' | 'outdated';

/** The kinds of item a connected app can suggest changes to. */
export type SuggestionType = 'build' | 'article' | 'faq';

/** A change to a computer, an article or a question that a connected app has suggested, as the admin list shows it. */
export interface Suggestion {
    id: number;
    entityType: SuggestionType;
    entityId: number;
    /** The Norwegian title of the computer or article, or the Norwegian question. */
    title: string;
    slugOrAnchor: string;
    /** The app that made the suggestion, such as "Claude". */
    clientName: string;
    reason: string;
    status: SuggestionStatus;
    createdAt: string;
    decidedAt: string | null;
    /** Why the suggestion can no longer be approved. Set only when the status is `outdated`. */
    outdatedReason: string | null;
}

/** A suggestion with the item as approval would save it and the item as it is now, in the admin editor's shape. */
export type SuggestionDetail = { suggestion: Suggestion } & (
    | { entityType: 'build'; proposed: BuildAdmin; current: BuildAdmin }
    | { entityType: 'article'; proposed: ArticleAdmin; current: ArticleAdmin }
    | { entityType: 'faq'; proposed: FaqItemAdmin; current: FaqItemAdmin }
);

const BASE = '/admin/suggestions';

/** The public pages an approval of each kind of suggestion changes. */
const TARGETS = {
    build: REVALIDATE_TARGETS.builds,
    article: REVALIDATE_TARGETS.articles,
    faq: REVALIDATE_TARGETS.faq,
} as const;

/** The message of an approval that failed without a reason from the API. The page shows its own text for it. */
export const APPROVE_FALLBACK = 'Failed to approve suggestion';
/** The message of an approval of a suggestion or item that no longer exists. */
export const SUGGESTION_GONE = 'The suggestion or its item no longer exists';
// On a 5xx the body may come from a proxy, so only the fallback counts.
const APPROVE_ERRORS = { 404: SUGGESTION_GONE, 500: APPROVE_FALLBACK, 502: APPROVE_FALLBACK, 503: APPROVE_FALLBACK, 504: APPROVE_FALLBACK };

const SuggestionService = {
    /** The suggestions with `status` and of `type`, or all of them, newest first. */
    list: (status?: SuggestionStatus, type?: SuggestionType) =>
        request(
            () => axiosInstance.get<Suggestion[]>(BASE, { params: { ...(status ? { status } : {}), ...(type ? { type } : {}) } }),
            'Failed to load suggestions',
        ),

    /** How many suggestions of every kind wait for a decision. */
    count: async () => {
        const { pending } = await request(() => axiosInstance.get<{ pending: number }>(`${BASE}/count`), 'Failed to load the suggestion count');
        return pending;
    },

    get: (id: number) =>
        request(() => axiosInstance.get<SuggestionDetail>(`${BASE}/${id}`), 'Failed to load suggestion'),

    /**
     * Saves the suggested item, and clears the public pages that show it. A refusal throws with the API's
     * code: `suggestionOutdated`, `suggestionDecided` or `suggestionBusy`. Validation errors come as field errors.
     * Another refusal throws with the API's message, a missing suggestion or item with {@link SUGGESTION_GONE},
     * and anything else with {@link APPROVE_FALLBACK}.
     */
    approve: async (id: number) => {
        const suggestion = await request(() => axiosInstance.post<Suggestion>(`${BASE}/${id}/approve`), APPROVE_FALLBACK, APPROVE_ERRORS);
        // A kind of item this app does not know has no pages here to clear.
        if (Object.hasOwn(TARGETS, suggestion.entityType)) await revalidateTarget(TARGETS[suggestion.entityType]);
        return suggestion;
    },

    reject: (id: number) =>
        request(() => axiosInstance.post<Suggestion>(`${BASE}/${id}/reject`), 'Failed to reject suggestion'),
};

export default SuggestionService;
