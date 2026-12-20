import axiosInstance from './axiosInstance';
import publicClient from './publicClient';
import { formatApiError } from '@sjolystinnovation/app-kit/api';
import { REVALIDATE_TARGETS, revalidateTarget } from '@/lib/cacheTags';
import { Section } from '@/types/content';
import type { Locale } from '@/i18n/config';

/** The pages the admin builds from sections. Each key is also the cache target of its page. */
export type ContentPage = 'home' | 'about';

const ContentService = {
    /**
     * The saved sections. An empty list when none are saved yet, so the caller can start from its
     * defaults. Null when the load failed, so no editor saves its defaults over live content.
     */
    async getSections(page: ContentPage, locale: Locale): Promise<Section[] | null> {
        try {
            const response = await publicClient.get<Section[]>(`/content/${page}`, {
                params: { locale },
                validateStatus: status => (status >= 200 && status < 300) || status === 404,
            });
            if (response.status === 404) return [];
            return Array.isArray(response.data) ? response.data : null;
        } catch {
            return null;
        }
    },

    async updateSections(page: ContentPage, locale: Locale, sections: Section[]): Promise<Section[]> {
        try {
            const response = await axiosInstance.put<Section[]>(`/content/${page}`, sections, { params: { locale } });
            await revalidateTarget(REVALIDATE_TARGETS[page]);
            return response.data;
        } catch (error: unknown) {
            throw new Error(formatApiError(error, 'Failed to save content'));
        }
    },
};

export default ContentService;
