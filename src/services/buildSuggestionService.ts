import axiosInstance from './axiosInstance';
import { request } from '@sjolystinnovation/app-kit/api';
import { REVALIDATE_TARGETS, revalidateTarget } from '@/lib/cacheTags';
import type { BuildAdmin } from './buildService';

export type SuggestionStatus = 'pending' | 'approved' | 'rejected' | 'outdated';

/** A change to a computer that a connected app has suggested, as the admin list shows it. */
export interface BuildSuggestion {
    id: number;
    buildId: number;
    buildTitle: string;
    buildSlug: string;
    /** The app that made the suggestion, such as "Claude". */
    clientName: string;
    reason: string;
    status: SuggestionStatus;
    createdAt: string;
    baseUpdatedAt: string;
    decidedAt: string | null;
    /** Why the suggestion can no longer be approved. Set only when the status is `outdated`. */
    outdatedReason: string | null;
}

/** A suggestion with the computer as approval would save it and the computer as it is now. */
export interface BuildSuggestionDetail {
    suggestion: BuildSuggestion;
    proposed: BuildAdmin;
    current: BuildAdmin;
}

const BASE = '/admin/build-suggestions';

/** The message of an approval that failed without a reason from the API. The page shows its own text for it. */
export const APPROVE_FALLBACK = 'Failed to approve suggestion';
/** The message of an approval of a suggestion or computer that no longer exists. */
export const SUGGESTION_GONE = 'The suggestion or its computer no longer exists';
// On a 5xx the body may come from a proxy, so only the fallback counts.
const APPROVE_ERRORS = { 404: SUGGESTION_GONE, 500: APPROVE_FALLBACK, 502: APPROVE_FALLBACK, 503: APPROVE_FALLBACK, 504: APPROVE_FALLBACK };

const BuildSuggestionService = {
    /** The suggestions with `status`, or all of them, newest first. */
    list: (status?: SuggestionStatus) =>
        request(() => axiosInstance.get<BuildSuggestion[]>(BASE, { params: status ? { status } : {} }), 'Failed to load suggestions'),

    /** How many suggestions wait for a decision. */
    count: async () => {
        const { pending } = await request(() => axiosInstance.get<{ pending: number }>(`${BASE}/count`), 'Failed to load the suggestion count');
        return pending;
    },

    get: (id: number) =>
        request(() => axiosInstance.get<BuildSuggestionDetail>(`${BASE}/${id}`), 'Failed to load suggestion'),

    /**
     * Saves the suggested computer, and clears the public pages that show it. A refusal throws with the API's
     * code: `suggestionOutdated` or `suggestionDecided`. Validation errors come as field errors. Another refusal
     * throws with the API's message, a missing suggestion or computer with {@link SUGGESTION_GONE}, and anything
     * else with {@link APPROVE_FALLBACK}.
     */
    approve: async (id: number) => {
        const suggestion = await request(() => axiosInstance.post<BuildSuggestion>(`${BASE}/${id}/approve`), APPROVE_FALLBACK, APPROVE_ERRORS);
        await revalidateTarget(REVALIDATE_TARGETS.builds);
        return suggestion;
    },

    reject: (id: number) =>
        request(() => axiosInstance.post<BuildSuggestion>(`${BASE}/${id}/reject`), 'Failed to reject suggestion'),
};

export default BuildSuggestionService;
