import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect, redirect } from 'next/navigation';
import { ContentImage, contentImagePath } from '@sjolystinnovation/app-kit/ui';
import { JsonLd } from '@sjolystinnovation/app-kit/seo';
import ArticleSectionRenderer from '@/components/ArticleSectionRenderer';
import type { ArticleLookup } from '@/services/articleService';
import { fetchImageDimensions } from '@/services/imageService';
import { publicGet } from '@/lib/publicApi';
import { slugSegment } from '@/lib/slug';
import { REVALIDATE_TARGETS } from '@/lib/cacheTags';
import { formatDate } from '@/lib/format';
import { isLocale, localeHref, LOCALES, type Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import { pageMetadata, breadcrumbNode, absoluteLocaleUrl, localePath } from '@/lib/seo/site';
import { articleNode } from '@/lib/seo/schema/article';

export const revalidate = 60;

const DAY_MS = 24 * 60 * 60 * 1000;

const lookupArticle = (slug: string, locale: Locale) =>
    publicGet<ArticleLookup>(`/articles/${slugSegment(slug)}?locale=${locale}`, { tags: [REVALIDATE_TARGETS.articles] });

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
    const { locale, slug } = await params;
    if (!isLocale(locale)) return {};

    // A moved or untranslated article redirects, so only a found one has metadata of its own.
    const article = (await lookupArticle(slug, locale))?.article;
    if (!article) return {};

    return pageMetadata({
        locale,
        path: `/articles/${article.slug}`,
        title: article.title,
        description: article.summary || undefined,
        images: article.coverImageId ? [contentImagePath(article.coverImageId)] : undefined,
        locales: LOCALES.filter(l => article.locales.includes(l)),
        article: { publishedTime: article.publishedAt, modifiedTime: article.updatedAt },
    });
}

export default async function ArticlePage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
    const { locale, slug } = await params;
    if (!isLocale(locale)) notFound();

    const lookup = await lookupArticle(slug, locale);
    if (lookup?.status === 'moved' && lookup.slug) {
        permanentRedirect(localeHref(locale, `/articles/${encodeURIComponent(lookup.slug)}`));
    }
    // Not permanent: a translation may be added later.
    if (lookup?.status === 'otherLocale') redirect(localeHref(locale, '/articles'));
    const article = lookup?.status === 'found' ? lookup.article : null;
    if (!article) notFound();

    const measured = await fetchImageDimensions(
        [article.coverImageId, ...article.sections.map(section => (section.type === 'image' ? section.imageId : null))],
        [REVALIDATE_TARGETS.articles],
    );
    // The API cannot measure a deleted image, so an image it left out would show broken. When the
    // request itself failed, nothing is known, so every image stays and loads without a reserved size.
    const exists = (id: string | null): id is string => id != null && (measured == null || measured[id] != null);
    const sections = article.sections.filter(section => section.type !== 'image' || exists(section.imageId));
    const coverId = exists(article.coverImageId) ? article.coverImageId : null;
    const cover = coverId != null ? measured?.[coverId] : undefined;
    const imageDimensions = measured ?? {};

    const dict = getDictionary(locale);
    const pageUrl = absoluteLocaleUrl(locale, `/articles/${article.slug}`);
    const updated = Date.parse(article.updatedAt) - Date.parse(article.publishedAt) > DAY_MS;

    return (
        <article className="pb-16">
            <JsonLd nodes={[
                articleNode({ ...article, coverImageId: coverId }, locale, pageUrl),
                breadcrumbNode([
                    { name: dict.nav.home, path: localePath(locale) },
                    { name: dict.articles.title, path: localePath(locale, '/articles') },
                    { name: article.title },
                ], pageUrl),
            ]} />

            <header className="max-w-3xl mx-auto px-4 sm:px-6 pt-10">
                <Link href={localeHref(locale, '/articles')} className="text-sm font-semibold text-gray-500 hover:text-gray-900">
                    ← {dict.articles.title}
                </Link>

                <h1 className="mt-6 text-3xl sm:text-4xl font-black tracking-tight text-gray-900 break-words">{article.title}</h1>

                <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-500">
                    <span>
                        {dict.articles.published} <time dateTime={article.publishedAt}>{formatDate(article.publishedAt, locale)}</time>
                    </span>
                    {updated && (
                        <span>
                            {dict.articles.updated} <time dateTime={article.updatedAt}>{formatDate(article.updatedAt, locale)}</time>
                        </span>
                    )}
                </p>

                {coverId != null && (
                    <ContentImage
                        imageId={coverId}
                        alt={article.title}
                        priority
                        sizes="(max-width: 768px) 100vw, 768px"
                        width={cover?.width}
                        height={cover?.height}
                        className="mt-8 w-full h-auto max-h-[70vh] rounded-2xl object-cover"
                    />
                )}

                {article.summary && <p className="mt-8 text-lg text-gray-700 leading-relaxed">{article.summary}</p>}
            </header>

            {sections.map(section => (
                <ArticleSectionRenderer key={section.id} section={section} locale={locale} imageDimensions={imageDimensions} />
            ))}

            <aside className="max-w-3xl mx-auto px-4 sm:px-6 mt-4">
                <div className="rounded-2xl border border-gray-200 bg-gray-50 p-6">
                    <p className="font-semibold text-gray-900">{dict.articles.cta}</p>
                    <div className="mt-4 flex flex-wrap gap-3">
                        <Link
                            href={localeHref(locale, '/builds')}
                            className="rounded-lg bg-primary text-primary-foreground font-semibold px-[24px] py-3 wrap-anywhere hover:brightness-95 transition"
                        >
                            {dict.nav.builds}
                        </Link>
                        <Link
                            href={localeHref(locale, '/contact')}
                            className="rounded-lg border border-gray-300 bg-white text-gray-900 font-semibold px-[24px] py-3 wrap-anywhere hover:bg-gray-50 transition"
                        >
                            {dict.nav.contact}
                        </Link>
                    </div>
                </div>
            </aside>
        </article>
    );
}
