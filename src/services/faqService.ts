import axiosInstance from './axiosInstance';
import { request } from '@sjolystinnovation/app-kit/api';
import { REVALIDATE_TARGETS, revalidateTarget } from '@/lib/cacheTags';
import { publicGet, publicGetOptional } from '@/lib/publicApi';
import type { Locale } from '@/i18n/config';

/** One published question and answer in one language, as the public page shows it. */
export interface FaqItem {
    id: number;
    anchor: string;
    question: string;
    answer: string;
}

export interface FaqTranslation {
    locale: string;
    question: string;
    answer: string;
}

export interface FaqItemAdmin {
    id: number;
    anchor: string;
    sortOrder: number;
    isPublished: boolean;
    createdAt: string;
    updatedAt: string;
    translations: FaqTranslation[];
}

export interface FaqItemInput {
    anchor: string;
    isPublished: boolean;
    translations: FaqTranslation[];
    /** The `updatedAt` the form loaded. The API refuses an update with `faqChanged` when the item was saved since. */
    expectedUpdatedAt?: string;
}

/** The anchor's form: lowercase letters, digits and hyphens, with a letter or digit at both ends. */
export const ANCHOR_PATTERN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

/** Anchors the API refuses, because the page already uses them as element ids. */
export const RESERVED_ANCHORS: readonly string[] = ['main'];

/** The item the build pages link to from a "Nesten Ny" title. */
export const NESTEN_NY_ANCHOR = 'nesten-ny';

/** The published items in one language, for the public page. Tagged so an admin save clears it. */
export async function fetchPublicFaq(locale: Locale): Promise<FaqItem[]> {
    return await publicGet<FaqItem[]>(`/faq?locale=${locale}`, { tags: [REVALIDATE_TARGETS.faq] }) ?? [];
}

/** Whether the public FAQ in `locale` has an item with `anchor`. False when the FAQ cannot be fetched. */
export async function faqHasAnchor(locale: Locale, anchor: string): Promise<boolean> {
    try {
        const items = await publicGetOptional<FaqItem[]>(`/faq?locale=${locale}`, { tags: [REVALIDATE_TARGETS.faq] });
        return Array.isArray(items) && items.some(item => item.anchor === anchor);
    } catch {
        return false;
    }
}

/** An anchor made from a question: `Hva betyr «Nesten Ny»?` gives `hva-betyr-nesten-ny`. */
export function anchorFrom(question: string, max = 80): string {
    return question
        .toLowerCase()
        .replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a')
        .normalize('NFKD').replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, max)
        .replace(/-+$/, '');
}

/** The admin calls. */
const FaqService = {
    /** Every item, drafts included, with both languages. */
    listAll: () =>
        request(() => axiosInstance.get<FaqItemAdmin[]>('/faq/admin'), 'Failed to load FAQ'),

    create: async (input: FaqItemInput) => {
        const item = await request(() => axiosInstance.post<FaqItemAdmin>('/faq', input), 'Failed to create FAQ item');
        await revalidateTarget(REVALIDATE_TARGETS.faq);
        return item;
    },

    update: async (id: number, input: FaqItemInput) => {
        const item = await request(() => axiosInstance.put<FaqItemAdmin>(`/faq/${id}`, input), 'Failed to update FAQ item');
        await revalidateTarget(REVALIDATE_TARGETS.faq);
        return item;
    },

    remove: async (id: number) => {
        await request(() => axiosInstance.delete(`/faq/${id}`), 'Failed to delete FAQ item');
        await revalidateTarget(REVALIDATE_TARGETS.faq);
    },

    /** Sets the order of all items. `ids` holds every item once. Gives the list in its new order. */
    reorder: async (ids: number[]) => {
        const items = await request(() => axiosInstance.put<FaqItemAdmin[]>('/faq/order', { ids }), 'Failed to reorder FAQ');
        await revalidateTarget(REVALIDATE_TARGETS.faq);
        return items;
    },
};

export default FaqService;
