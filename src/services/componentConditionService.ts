import axiosInstance from './axiosInstance';
import { request } from '@sjolystinnovation/app-kit/api';
import { REVALIDATE_TARGETS, revalidateTarget } from '@/lib/cacheTags';
import type { Locale } from '@/i18n/config';

export interface ComponentConditionTranslation {
    locale: string;
    name: string;
}

export interface ComponentCondition {
    id: number;
    key: string;
    /** Resolved for the requested locale, falling back to the default one. */
    name: string;
    sortOrder: number;
    translations: ComponentConditionTranslation[];
}

export interface ComponentConditionInput {
    key: string;
    sortOrder: number;
    translations: ComponentConditionTranslation[];
}

const ComponentConditionService = {
    list: (locale: Locale) =>
        request(() => axiosInstance.get<ComponentCondition[]>('/component-conditions', { params: { locale } }), 'Failed to load conditions'),

    create: (input: ComponentConditionInput) =>
        request(() => axiosInstance.post<ComponentCondition>('/component-conditions', input), 'Failed to create condition'),

    // An edit or a delete changes the build pages that show the entry. A new entry is on no build yet.
    update: async (id: number, input: ComponentConditionInput) => {
        const saved = await request(() => axiosInstance.put<ComponentCondition>(`/component-conditions/${id}`, input), 'Failed to update condition');
        await revalidateTarget(REVALIDATE_TARGETS.builds);
        return saved;
    },

    remove: async (id: number) => {
        await request(() => axiosInstance.delete(`/component-conditions/${id}`), 'Failed to delete condition');
        await revalidateTarget(REVALIDATE_TARGETS.builds);
    },
};

export default ComponentConditionService;
