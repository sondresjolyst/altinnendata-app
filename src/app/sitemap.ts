import { MetadataRoute } from 'next';
import { publicGet, publicGetWithMeta } from '@/lib/publicApi';
import { REVALIDATE_TARGETS } from '@/lib/cacheTags';
import { BuildSummary } from '@/services/buildService';
import type { ArticleSummary } from '@/services/articleService';
import type { FaqItem } from '@/services/faqService';
import { Section } from '@/types/content';
import { LegalPage } from '@/services/legalService';
import { LOCALES, type Locale } from '@/i18n/config';
import { latest, parseTimestamp } from '@sjolystinnovation/app-kit/seo';
import { localeEntries, site } from '@/lib/seo/site';

export const revalidate = 3600;

type Listed = { slug: string; updatedAt: string };
type ByLocale<T> = Partial<Record<Locale, T[]>>;

/** When the newest item in a locale changed, to date the index page that lists them. */
const newest = (lists: ByLocale<Listed>) => (locale: Locale) =>
    latest((lists[locale] ?? []).map(item => parseTimestamp(item.updatedAt)));

/** One entry per item and locale, so the sitemap only claims translations that exist. */
function itemEntries(base: string, lists: ByLocale<Listed>): MetadataRoute.Sitemap {
    const find = (locale: Locale, slug: string) => (lists[locale] ?? []).find(item => item.slug === slug);
    const slugs = [...new Set(LOCALES.flatMap(locale => (lists[locale] ?? []).map(item => item.slug)))];

    return slugs.flatMap(slug => localeEntries(`${base}/${slug}`, {
        locales: LOCALES.filter(locale => find(locale, slug) != null),
        lastModified: locale => parseTimestamp(find(locale, slug)?.updatedAt),
    }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const builds = await site.forEachLocale(locale =>
        publicGet<BuildSummary[]>(`/builds?locale=${locale}`, { tags: [REVALIDATE_TARGETS.builds] })
            .then(list => list ?? []));

    const articles = await site.forEachLocale(locale =>
        publicGet<ArticleSummary[]>(`/articles?locale=${locale}`, { tags: [REVALIDATE_TARGETS.articles] })
            .then(list => list ?? []));

    const faq = await site.forEachLocale(locale =>
        publicGet<FaqItem[]>(`/faq?locale=${locale}`, { tags: [REVALIDATE_TARGETS.faq] })
            .then(list => list ?? []));

    const legal = await site.legalEntries({
        updatedAt: async (key, locale) =>
            (await publicGet<LegalPage>(`/content/legal/${key}?locale=${locale}`, { tags: [REVALIDATE_TARGETS.legal] }))?.updatedAt,
    });

    // The sections carry no timestamp of their own; the API reports it in the response header.
    const home = await site.forEachLocale(locale =>
        publicGetWithMeta<Section[]>(`/content/home?locale=${locale}`, { tags: [REVALIDATE_TARGETS.home] })
            .then(response => response?.lastModified ?? undefined));

    const about = await site.forEachLocale(locale =>
        publicGetWithMeta<Section[]>(`/content/about?locale=${locale}`, { tags: [REVALIDATE_TARGETS.about] })
            .then(response => response?.lastModified ?? undefined));

    return [
        ...localeEntries('', { lastModified: locale => home[locale] }),
        ...localeEntries('/builds', { lastModified: newest(builds) }),
        // Only the languages with a published article, so no empty list is offered to search engines.
        ...localeEntries('/articles', {
            locales: LOCALES.filter(locale => (articles[locale] ?? []).length > 0),
            lastModified: newest(articles),
        }),
        // The FAQ items carry no timestamp in the public list, so the page goes undated.
        ...localeEntries('/faq', { locales: LOCALES.filter(locale => (faq[locale] ?? []).length > 0) }),
        ...localeEntries('/about', { lastModified: locale => about[locale] }),
        ...localeEntries('/contact'),
        ...legal,
        ...itemEntries('/builds', builds),
        ...itemEntries('/articles', articles),
    ];
}
