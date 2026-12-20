import axiosInstance from './axiosInstance';
import { request } from '@sjolystinnovation/app-kit/api';
import { REVALIDATE_TARGETS, revalidateTarget } from '@/lib/cacheTags';
import type { ArticleAdmin } from './articleService';
import type { FaqItemAdmin } from './faqService';
import type { BuildAdmin } from './buildService';

/** The kinds of item that keep versions. */
export type VersionKind = 'article' | 'faq' | 'build';

/** One saved version of an item, as the version list shows it. */
export interface VersionEntry {
    number: number;
    action: string;
    /** `admin` for a change in the admin site, `mcp` for a connected app. */
    source: string;
    clientName: string | null;
    createdAt: string;
    summary: string | null;
}

export interface VersionDetail extends VersionEntry {
    /** The item as it was, in the shape of its admin DTO. Read it with care. */
    snapshot: unknown;
}

/** A version with the item it belongs to, for the recent changes page. */
export interface ContentChange extends VersionEntry {
    entityType: string;
    entityId: number;
    title: string | null;
}

const PATHS: Record<VersionKind, string> = { article: 'articles', faq: 'faq', build: 'builds' };
const TARGETS = { article: REVALIDATE_TARGETS.articles, faq: REVALIDATE_TARGETS.faq, build: REVALIDATE_TARGETS.builds } as const;

/** The message of a restore that failed without a reason from the API. The editor shows its own text for it. */
export const RESTORE_FALLBACK = 'Failed to restore version';
// On a 5xx the body may come from a proxy, so only the fallback counts.
const SERVER_ERRORS = { 500: RESTORE_FALLBACK, 502: RESTORE_FALLBACK, 503: RESTORE_FALLBACK, 504: RESTORE_FALLBACK };

const base = (kind: VersionKind, id: number) => `/${PATHS[kind]}/${id}/versions`;

const VersionService = {
    list: (kind: VersionKind, id: number) =>
        request(() => axiosInstance.get<VersionEntry[]>(base(kind, id)), 'Failed to load versions'),

    get: (kind: VersionKind, id: number, number: number) =>
        request(() => axiosInstance.get<VersionDetail>(`${base(kind, id)}/${number}`), 'Failed to load version'),

    /**
     * Restores a version. Gives the item as it is now, and clears the public pages that show it. With `updatedAt`,
     * the form's copy of a computer, the API refuses with `buildChanged` when the computer was saved since.
     */
    restore: async <T extends ArticleAdmin | FaqItemAdmin | BuildAdmin>(kind: VersionKind, id: number, number: number, updatedAt?: string): Promise<T> => {
        const url = `${base(kind, id)}/${number}/restore`;
        const item = await request(
            () => updatedAt ? axiosInstance.post<T>(url, null, { params: { updatedAt } }) : axiosInstance.post<T>(url),
            RESTORE_FALLBACK, SERVER_ERRORS);
        await revalidateTarget(TARGETS[kind]);
        return item;
    },

    /** The latest changes across all items, newest first. */
    changes: (entityType?: VersionKind, take = 50) =>
        request(() => axiosInstance.get<ContentChange[]>('/content-changes', { params: { entityType, take } }), 'Failed to load changes'),
};

export default VersionService;
