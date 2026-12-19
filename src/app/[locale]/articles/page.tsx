import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ContentImage } from '@sjolystinnovation/app-kit/ui';
import { JsonLd } from '@sjolystinnovation/app-kit/seo';
import type { ArticleSummary } from '@/services/articleService';
import { publicGet } from '@/lib/publicApi';
import { REVALIDATE_TARGETS } from '@/lib/cacheTags';
import { formatDate } from '@/lib/format';
import { DEFAULT_LOCALE, isLocale, localeHref, type Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import { pageMetadata, breadcrumbNode, itemListNode, absoluteLocaleUrl, localePath } from '@/lib/seo/site';

export const revalidate = 60;

/** A public article always has a publish date. The update date only stands in for the type's sake. */
const shownDate = (article: ArticleSummary) => article.publishedAt ?? article.updatedAt;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
    const { locale } = await params;
    if (!isLocale(locale)) return {};
    const dict = getDictionary(locale);

    return pageMetadata({
        locale,
        path: '/articles',
        title: dict.articles.title,
        description: dict.articles.intro,
    });
}

function ArticleCard({ article, locale }: { article: ArticleSummary; locale: Locale }) {
    const date = shownDate(article);

    return (
        <Link
            href={localeHref(locale, `/articles/${article.slug}`)}
            className="group flex h-full flex-col rounded-2xl border border-gray-200 overflow-hidden hover:shadow-lg hover:border-gray-300 transition"
        >
            <div className="aspect-video bg-gray-100 relative overflow-hidden flex items-center justify-center">
                {article.coverImageId ? (
                    <ContentImage
                        imageId={article.coverImageId}
                        alt=""
                        sizes="(max-width: 768px) 100vw, 400px"
                        className="h-full w-full object-cover motion-safe:group-hover:scale-105 motion-safe:transition-transform"
                    />
                ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-300 text-2xl font-black">
                        {article.title.slice(0, 2).toUpperCase()}
                    </div>
                )}
            </div>
            <div className="flex flex-1 flex-col p-4">
                <h2 className="font-bold text-gray-900 group-hover:text-gray-700 break-words">{article.title}</h2>
                {article.summary && <p className="text-sm text-gray-500 mt-1 line-clamp-3">{article.summary}</p>}
                <time dateTime={date} className="mt-auto pt-3 text-xs text-gray-500">{formatDate(date, locale)}</time>
            </div>
        </Link>
    );
}

export default async function ArticlesPage({ params }: { params: Promise<{ locale: string }> }) {
    const { locale } = await params;
    if (!isLocale(locale)) notFound();

    const dict = getDictionary(locale);
    const list = await publicGet<ArticleSummary[]>(`/articles?locale=${locale}`, { tags: [REVALIDATE_TARGETS.articles] }) ?? [];
    const articles = [...list].sort((a, b) => Date.parse(shownDate(b)) - Date.parse(shownDate(a)));
    // Most articles are written in Norwegian only, so an empty list in another language points there.
    const norwegian = articles.length === 0 && locale !== DEFAULT_LOCALE
        ? await publicGet<ArticleSummary[]>(`/articles?locale=${DEFAULT_LOCALE}`, { tags: [REVALIDATE_TARGETS.articles] }) ?? []
        : [];

    const pageUrl = absoluteLocaleUrl(locale, '/articles');

    return (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
            <JsonLd nodes={[
                breadcrumbNode([
                    { name: dict.nav.home, path: localePath(locale) },
                    { name: dict.articles.title },
                ], pageUrl),
                itemListNode(articles.map(article => localePath(locale, `/articles/${article.slug}`)), pageUrl),
            ]} />
            <h1 className="text-3xl font-black tracking-tight text-gray-900">{dict.articles.title}</h1>
            <p className="mt-2 text-gray-600 max-w-2xl">{dict.articles.intro}</p>

            {articles.length === 0 ? (
                <div className="mt-10 space-y-2">
                    <p className="text-gray-500">{dict.articles.empty}</p>
                    {norwegian.length > 0 && (
                        <p>
                            <Link href={localeHref(DEFAULT_LOCALE, '/articles')} hrefLang={DEFAULT_LOCALE} className="font-semibold text-gray-900 underline underline-offset-2 hover:text-gray-700">
                                {dict.articles.inNorwegian}
                            </Link>
                        </p>
                    )}
                </div>
            ) : (
                <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {articles.map(article => <ArticleCard key={article.id} article={article} locale={locale} />)}
                </div>
            )}
        </div>
    );
}
