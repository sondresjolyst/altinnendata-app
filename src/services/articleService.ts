import axios from 'axios';
import axiosInstance from './axiosInstance';
import { request } from '@sjolystinnovation/app-kit/api';
import type { SectionOf } from '@sjolystinnovation/app-kit/sections';
import { REVALIDATE_TARGETS, revalidateTarget } from '@/lib/cacheTags';
import { DEFAULT_LOCALE, type Locale } from '@/i18n/config';
import type { Section } from '@/types/content';

/** The section types an article body may hold. */
export type ArticleSection = SectionOf<Section, 'text'> | SectionOf<Section, 'image'>;

export interface ArticleSummary {
    id: number;
    slug: string;
    title: string;
    summary: string;
    coverImageId: string | null;
    publishedAt: string | null;
    updatedAt: string;
    published: boolean;
    locales: string[];
}

export interface ArticleDetail {
    id: number;
    slug: string;
    locale: string;
    title: string;
    summary: string;
    coverImageId: string | null;
    sections: ArticleSection[];
    publishedAt: string;
    updatedAt: string;
    locales: string[];
}

/** `found` carries the article, `moved` the current slug, `otherLocale` neither. */
export interface ArticleLookup {
    status: 'found' | 'moved' | 'otherLocale';
    slug: string | null;
    article: ArticleDetail | null;
}

export interface ArticleTranslation {
    locale: string;
    title: string;
    summary: string;
    sections: ArticleSection[];
}

export interface ArticleAdmin {
    id: number;
    slug: string;
    published: boolean;
    publishedAt: string | null;
    updatedAt: string;
    coverImageId: string | null;
    translations: ArticleTranslation[];
}

export interface ArticleInput {
    /** Blank keeps the current slug, or on create takes one from the Norwegian title. */
    slug: string | null;
    published: boolean;
    coverImageId: string | null;
    translations: ArticleTranslation[];
    /** The `updatedAt` the form loaded. The API refuses an update with `articleChanged` when the article was saved since. */
    expectedUpdatedAt?: string;
}

const publicClient = axios.create({ baseURL: process.env.NEXT_PUBLIC_API_URL });

const ArticleService = {
    list: (locale: Locale) =>
        request(() => publicClient.get<ArticleSummary[]>('/articles', { params: { locale } }), 'Failed to load articles'),

    /** Every article, drafts included, for the admin list. */
    listAll: () =>
        request(() => axiosInstance.get<ArticleSummary[]>('/articles', { params: { locale: DEFAULT_LOCALE, all: true } }), 'Failed to load articles'),

    /** The lookup for the slug, or null when there is no such article. */
    lookup: async (slug: string, locale: Locale) => {
        const found = await request(
            () => publicClient.get<ArticleLookup>(`/articles/${encodeURIComponent(slug)}`, { params: { locale }, validateStatus: status => status < 400 || status === 404 }).then(response => ({ data: response })),
            'Failed to load article',
        );
        return found.status === 404 ? null : found.data;
    },

    getForEdit: (id: number) =>
        request(() => axiosInstance.get<ArticleAdmin>(`/articles/${id}/edit`), 'Failed to load article'),

    create: async (input: ArticleInput) => {
        const article = await request(() => axiosInstance.post<ArticleAdmin>('/articles', input), 'Failed to create article');
        await revalidateTarget(REVALIDATE_TARGETS.articles);
        return article;
    },

    update: async (id: number, input: ArticleInput) => {
        const article = await request(() => axiosInstance.put<ArticleAdmin>(`/articles/${id}`, input), 'Failed to update article');
        await revalidateTarget(REVALIDATE_TARGETS.articles);
        return article;
    },

    remove: async (id: number) => {
        await request(() => axiosInstance.delete(`/articles/${id}`), 'Failed to delete article');
        await revalidateTarget(REVALIDATE_TARGETS.articles);
    },
};

export default ArticleService;
