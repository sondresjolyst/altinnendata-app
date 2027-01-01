import { Fragment } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronDownIcon } from '@heroicons/react/24/outline';
import BuildGallery from '@/components/BuildGallery';
import VatIncluded from '@/components/VatIncluded';
import SaleInfo from '@/components/SaleInfo';
import { Markdown } from '@sjolystinnovation/app-kit/markdown';
import { coverImageSrc } from '@/services/buildService';
import BuyButton from '@/components/shop/BuyButton';
import ViewContentPixel from '@/components/shop/ViewContentPixel';
import { vatRateFor } from '@/lib/vat';
import BuildPagesCheck from '@/components/BuildPagesCheck';
import type { ShopConfig } from '@/services/shopService';
import { publicGetOptional } from '@/lib/publicApi';
import { fetchPublicBuild } from '@/lib/publicBuild';
import { getCompanyInfo } from '@/lib/companyInfo';
import { REVALIDATE_TARGETS } from '@/lib/cacheTags';
import { formatDate, formatPricePieces } from '@/lib/format';
import { isLocale, localeHref } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import { pageMetadata, breadcrumbNode, absoluteLocaleUrl, localePath } from '@/lib/seo/site';
import { JsonLd } from '@sjolystinnovation/app-kit/seo';
import { productNode } from '@/lib/seo/schema/product';
import { faqHasAnchor, NESTEN_NY_ANCHOR } from '@/services/faqService';

export const revalidate = 60;

// The page renders dynamically, so what it shows is the data cache entry of its build read. The stale check in
// /api/shop/held compares that entry with the live build, which holds only while the page is not prerendered.

/** Most build titles say "Nesten Ny", which the FAQ explains. */
const NESTEN_NY = /nesten[\s-]*ny/i;

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
    const { locale, slug } = await params;
    if (!isLocale(locale)) return {};

    const build = await fetchPublicBuild(slug, locale);
    if (!build) return {};

    return pageMetadata({
        locale,
        path: `/builds/${slug}`,
        title: build.title,
        description: build.summary ?? undefined,
        images: build.coverImageId ? [coverImageSrc(build)!] : undefined,
    });
}

export default async function BuildPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
    const { locale, slug } = await params;
    if (!isLocale(locale)) notFound();

    const build = await fetchPublicBuild(slug, locale);
    if (!build) notFound();

    // A failed fetch means no buy button, never a failed page.
    const [shop, company] = await Promise.all([
        publicGetOptional<ShopConfig>(`/shop/config?locale=${locale}`, { tags: [REVALIDATE_TARGETS.shop] }),
        getCompanyInfo(),
    ]);

    // Links only to an answer that is published in this language. A failed fetch means no link.
    const explainNestenNy = NESTEN_NY.test(build.title) && await faqHasAnchor(locale, NESTEN_NY_ANCHOR);

    const dict = getDictionary(locale);
    const status = build.availability.toLowerCase() as 'available' | 'reserved' | 'sold';
    const statusTone = {
        available: 'bg-emerald-100 text-emerald-800',
        reserved: 'bg-amber-100 text-amber-800',
        sold: 'bg-gray-200 text-gray-700',
    }[status];

    const gallery = build.imageIds;
    const pageUrl = absoluteLocaleUrl(locale, `/builds/${slug}`);

    return (
        <article className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
            <JsonLd nodes={[
                productNode(build, locale, pageUrl),
                breadcrumbNode([
                    { name: dict.nav.home, path: localePath(locale) },
                    { name: dict.builds.title, path: localePath(locale, '/builds') },
                    { name: build.title },
                ], pageUrl),
            ]} />
            <ViewContentPixel slug={build.slug} priceNok={build.priceNok} vatBasisPoints={vatRateFor(company.vatRegistered)} title={build.title} />
            <BuildPagesCheck slug={build.slug} />
            <Link href={localeHref(locale, '/builds')} className="text-sm font-semibold text-gray-500 hover:text-gray-900">
                ← {dict.builds.title}
            </Link>

            <div className="mt-6 grid gap-10 lg:grid-cols-2">
                <BuildGallery imageIds={gallery} alt={build.title} />

                <div className="min-w-0">
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusTone}`}>
                        {dict.builds.availability[status]}
                    </span>

                    <h1 className="mt-3 text-3xl sm:text-4xl font-black tracking-tight text-gray-900 break-words">{build.title}</h1>

                    {explainNestenNy && (
                        <Link
                            href={localeHref(locale, `/faq#${NESTEN_NY_ANCHOR}`)}
                            className="mt-2 inline-block text-sm font-medium text-gray-600 underline underline-offset-2 hover:text-gray-900"
                        >
                            {dict.builds.nestenNy}
                        </Link>
                    )}

                    {build.summary && <p className="mt-3 text-gray-600 wrap-break-word">{build.summary}</p>}

                    {build.priceNok != null && (
                        <p className="mt-6 text-3xl font-extrabold text-gray-900">
                            {formatPricePieces(build.priceNok, locale).map((piece, i) => (
                                <Fragment key={i}>{i > 0 && <wbr />}{piece}</Fragment>
                            ))}
                            {/* A sold build was sold before VAT registration, so the note would mislead there. */}
                            {company.vatRegistered && status !== 'sold' && <VatIncluded locale={locale} />}
                        </p>
                    )}

                    {status === 'available' && <SaleInfo locale={locale} delivery={shop?.delivery} />}

                    {/* The class name carries its own wording, so it stands on its own rather than behind a label. */}
                    {build.buildClass && (
                        <div className="mt-4">
                            <p className="font-bold text-gray-900">{build.buildClass.name}</p>
                            {build.buildClass.description && (
                                <p className="mt-0.5 text-sm text-gray-600">{build.buildClass.description}</p>
                            )}
                        </div>
                    )}

                    <dl className="mt-6 space-y-1 text-sm text-gray-500">
                        {build.builtOn && (
                            <div className="flex gap-2">
                                <dt>{dict.builds.builtOn}:</dt>
                                <dd className="text-gray-900">{formatDate(build.builtOn, locale)}</dd>
                            </div>
                        )}
                        {build.category && (
                            <div className="flex gap-2">
                                <dt>{dict.builds.category.label}:</dt>
                                <dd className="text-gray-900">
                                    {dict.builds.category[build.category as keyof typeof dict.builds.category] ?? build.category}
                                </dd>
                            </div>
                        )}
                    </dl>

                    <div className="mt-8 flex flex-wrap gap-3">
                        <Link
                            href={localeHref(locale, `/contact?build=${build.slug}`)}
                            className="rounded-lg border border-gray-900 bg-gray-900 text-white font-semibold px-6 py-3 hover:bg-gray-800 transition"
                        >
                            {status === 'sold' ? dict.builds.askSimilar : dict.builds.askAbout}
                        </Link>
                        <BuyButton build={build} mode={shop?.buyButton} hasDelivery={(shop?.delivery.length ?? 0) > 0} locale={locale} />
                        {build.finnUrl && (
                            <a
                                href={build.finnUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded-lg border border-gray-300 text-gray-900 font-semibold px-6 py-3 hover:bg-gray-50 transition"
                            >
                                {dict.builds.seeOnFinn}
                            </a>
                        )}
                    </div>

                </div>
            </div>

            {build.components.length > 0 && (
                <details open className="group mt-12 max-w-3xl rounded-2xl border border-gray-200 bg-white">
                    {/* The chevron shows it folds; the default marker is hidden because it does not. */}
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 text-lg font-bold text-gray-900 marker:content-none [&::-webkit-details-marker]:hidden">
                        <h2 className="min-w-0 break-words hyphens-auto">{dict.builds.specs}</h2>
                        <ChevronDownIcon aria-hidden className="h-5 w-5 shrink-0 text-gray-500 transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="overflow-x-auto">
                        <table className="w-full border-t border-gray-200 text-sm">
                            <tbody className="divide-y divide-gray-200">
                                {build.components.map(component => (
                                    <tr key={component.id}>
                                        <th scope="row" className="w-32 px-4 py-2.5 text-left align-top font-medium text-gray-500 sm:w-48 sm:px-5">
                                            {component.categoryName ?? component.categoryKey ?? ''}
                                            {component.condition && <span className="font-normal"> ({component.condition.name})</span>}
                                        </th>
                                        <td className="px-4 py-2.5 text-gray-900 sm:px-5">
                                            {component.name}
                                            {component.details && <span className="whitespace-pre-line text-gray-500"> — {component.details}</span>}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </details>
            )}

            {build.description && build.description !== build.summary && (
                <section className="mt-12 max-w-3xl">
                    <h2 className="text-lg font-bold text-gray-900">{dict.builds.description}</h2>
                    <div className="mt-3 space-y-4 text-sm text-gray-700">
                        <Markdown>{build.description}</Markdown>
                    </div>
                </section>
            )}
        </article>
    );
}
