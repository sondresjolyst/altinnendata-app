import axiosInstance from './axiosInstance';
import { request } from '@sjolystinnovation/app-kit/api';
import { REVALIDATE_TARGETS, revalidateTarget } from '@/lib/cacheTags';
import type { Locale } from '@/i18n/config';

export interface CategoryTranslation {
    locale: string;
    name: string;
}

export interface ComponentCategory {
    id: number;
    key: string;
    name: string;
    sortOrder: number;
    translations: CategoryTranslation[];
}

/** A part's or a parts list line's text in a locale other than the default. A null field shows the default locale's text. */
export interface PartTranslation {
    locale: string;
    name: string | null;
    details: string | null;
}

export interface ComponentManufacturer {
    id: number;
    name: string;
}

export interface ComponentPart {
    id: number;
    categoryId: number;
    categoryKey: string;
    manufacturerId: number | null;
    manufacturerName: string | null;
    name: string;
    details: string | null;
    translations: PartTranslation[];
}

export interface CategoryTree extends Omit<ComponentCategory, 'translations'> {
    parts: ComponentPart[];
}

export interface CategoryInput {
    key: string;
    sortOrder: number;
    translations: CategoryTranslation[];
}

export interface PartInput {
    categoryId: number;
    manufacturerId: number | null;
    name: string;
    details: string | null;
    translations: PartTranslation[];
}

const ComponentService = {
    getTree: (locale: Locale) =>
        request(() => axiosInstance.get<CategoryTree[]>('/components/tree', { params: { locale } }), 'Failed to load components'),

    listCategories: (locale: Locale) =>
        request(() => axiosInstance.get<ComponentCategory[]>('/components/categories', { params: { locale } }), 'Failed to load categories'),

    // An edit or a delete changes the build pages that show the entry. A new one is on no build yet.
    createCategory: (input: CategoryInput) =>
        request(() => axiosInstance.post<ComponentCategory>('/components/categories', input), 'Failed to create category'),

    updateCategory: async (id: number, input: CategoryInput) => {
        const saved = await request(() => axiosInstance.put<ComponentCategory>(`/components/categories/${id}`, input), 'Failed to update category');
        await revalidateTarget(REVALIDATE_TARGETS.builds);
        return saved;
    },

    removeCategory: async (id: number) => {
        await request(() => axiosInstance.delete(`/components/categories/${id}`), 'Failed to delete category');
        await revalidateTarget(REVALIDATE_TARGETS.builds);
    },

    listManufacturers: () =>
        request(() => axiosInstance.get<ComponentManufacturer[]>('/components/manufacturers'), 'Failed to load manufacturers'),

    createManufacturer: (name: string) =>
        request(() => axiosInstance.post<ComponentManufacturer>('/components/manufacturers', { name }), 'Failed to create manufacturer'),

    renameManufacturer: async (id: number, name: string) => {
        const saved = await request(() => axiosInstance.put<ComponentManufacturer>(`/components/manufacturers/${id}`, { name }), 'Failed to rename manufacturer');
        await revalidateTarget(REVALIDATE_TARGETS.builds);
        return saved;
    },

    removeManufacturer: async (id: number) => {
        await request(() => axiosInstance.delete(`/components/manufacturers/${id}`), 'Failed to delete manufacturer');
        await revalidateTarget(REVALIDATE_TARGETS.builds);
    },

    listParts: (categoryId?: number) =>
        request(() => axiosInstance.get<ComponentPart[]>('/components/parts', { params: categoryId ? { categoryId } : {} }), 'Failed to load parts'),

    createPart: (input: PartInput) =>
        request(() => axiosInstance.post<ComponentPart>('/components/parts', input), 'Failed to create part'),

    updatePart: async (id: number, input: PartInput) => {
        const saved = await request(() => axiosInstance.put<ComponentPart>(`/components/parts/${id}`, input), 'Failed to update part');
        await revalidateTarget(REVALIDATE_TARGETS.builds);
        return saved;
    },

    removePart: async (id: number) => {
        await request(() => axiosInstance.delete(`/components/parts/${id}`), 'Failed to delete part');
        await revalidateTarget(REVALIDATE_TARGETS.builds);
    },
};

export default ComponentService;
