import type { ArticleDetail } from '@/services/articleService';
import { contentImagePath } from '@sjolystinnovation/app-kit/ui';
import { absoluteUrl, SCHEMA_IDS } from '@/lib/seo/site';
import { LOCALE_TAGS, type Locale } from '@/i18n/config';
import { ref, type SchemaNode } from '@sjolystinnovation/app-kit/seo';

/** One article, written and published by the business. */
export function articleNode(article: ArticleDetail, locale: Locale, pageUrl: string): SchemaNode {
    return {
        '@type': 'Article',
        '@id': `${pageUrl}#article`,
        url: pageUrl,
        mainEntityOfPage: pageUrl,
        headline: article.title,
        ...(article.summary ? { description: article.summary } : {}),
        // Absolute: a consumer of the graph has no page to resolve against.
        ...(article.coverImageId ? { image: absoluteUrl(contentImagePath(article.coverImageId)) } : {}),
        datePublished: article.publishedAt,
        dateModified: article.updatedAt,
        inLanguage: LOCALE_TAGS[locale],
        author: ref(SCHEMA_IDS.organization),
        publisher: ref(SCHEMA_IDS.organization),
    };
}
