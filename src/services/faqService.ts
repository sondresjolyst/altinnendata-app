import axiosInstance from './axiosInstance';
import { request } from '@sjolystinnovation/app-kit/api';
import { REVALIDATE_TARGETS, revalidateTarget } from '@/lib/cacheTags';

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
}

/** The anchor's form: lowercase letters, digits and hyphens. */
export const ANCHOR_PATTERN = /^[a-z0-9-]+$/;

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

/** The admin calls. The public page reads `/faq?locale=` through `publicGet`. */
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
