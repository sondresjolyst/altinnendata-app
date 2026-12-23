import axiosInstance from './axiosInstance';
import { request } from '@sjolystinnovation/app-kit/api';
import { REVALIDATE_TARGETS, revalidateTarget } from '@/lib/cacheTags';
import type { Locale } from '@/i18n/config';

export interface BuildClassTranslation {
    locale: string;
    name: string;
    description: string | null;
}

export interface BuildClass {
    id: number;
    key: string;
    /** Resolved for the requested locale, falling back to the default one. */
    name: string;
    description: string | null;
    sortOrder: number;
    translations: BuildClassTranslation[];
}

export interface BuildClassInput {
    key: string;
    sortOrder: number;
    translations: BuildClassTranslation[];
}

const BuildClassService = {
    list: (locale: Locale) =>
        request(() => axiosInstance.get<BuildClass[]>('/build-classes', { params: { locale } }), 'Failed to load classes'),

    create: (input: BuildClassInput) =>
        request(() => axiosInstance.post<BuildClass>('/build-classes', input), 'Failed to create class'),

    // An edit or a delete changes the build pages that show the entry. A new entry is on no build yet.
    update: async (id: number, input: BuildClassInput) => {
        const saved = await request(() => axiosInstance.put<BuildClass>(`/build-classes/${id}`, input), 'Failed to update class');
        await revalidateTarget(REVALIDATE_TARGETS.builds);
        return saved;
    },

    remove: async (id: number) => {
        await request(() => axiosInstance.delete(`/build-classes/${id}`), 'Failed to delete class');
        await revalidateTarget(REVALIDATE_TARGETS.builds);
    },
};

export default BuildClassService;
