import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { JsonLd } from '@sjolystinnovation/app-kit/seo';
import { fetchPublicFaq } from '@/services/faqService';
import { isLocale, LOCALES } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import { pageMetadata, breadcrumbNode, absoluteLocaleUrl, localePath } from '@/lib/seo/site';
import { faqPageNode } from '@/lib/seo/schema/faq';

export const revalidate = 60;

/** A blank line starts a new paragraph. A single line break stays a line break. */
const paragraphs = (answer: string) => answer.split(/\n\s*\n/).map(p => p.trim()).filter(p => p !== '');

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
    const { locale } = await params;
    if (!isLocale(locale)) return {};
    const dict = getDictionary(locale);
    const lists = await Promise.all(LOCALES.map(async l => [l, await fetchPublicFaq(l)] as const));
    const filled = lists.filter(([, items]) => items.length > 0).map(([l]) => l);
    const empty = !filled.includes(locale);

    const metadata = pageMetadata({
        locale,
        path: '/faq',
        title: dict.faq.title,
        description: dict.faq.intro,
        // Only the languages with questions, so no empty page is offered as a translation. An empty
        // page names only itself, which matches the filled pages leaving it out.
        locales: empty ? [locale] : filled,
    });
    // An empty page stays out of search results until it has questions.
    return empty ? { ...metadata, robots: { index: false, follow: true } } : metadata;
}

export default async function FaqPage({ params }: { params: Promise<{ locale: string }> }) {
    const { locale } = await params;
    if (!isLocale(locale)) notFound();

    const dict = getDictionary(locale);
    const items = await fetchPublicFaq(locale);
    const pageUrl = absoluteLocaleUrl(locale, '/faq');

    return (
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
            <JsonLd nodes={[
                breadcrumbNode([
                    { name: dict.nav.home, path: localePath(locale) },
                    { name: dict.faq.title },
                ], pageUrl),
                ...(items.length > 0 ? [faqPageNode(items, locale, pageUrl)] : []),
            ]} />
            <h1 className="text-3xl font-black tracking-tight text-gray-900">{dict.faq.title}</h1>
            <p className="mt-2 text-gray-600">{dict.faq.intro}</p>

            {items.length === 0 ? (
                <p className="mt-10 text-gray-500">{dict.faq.empty}</p>
            ) : (
                <div className="mt-10 space-y-4">
                    {items.map(item => (
                        // scroll-mt keeps the question clear of the sticky navbar when the page opens at its anchor.
                        <section key={item.id} id={item.anchor} className="scroll-mt-24 rounded-2xl border border-gray-200 p-5 sm:p-6">
                            <h2 className="text-lg font-bold text-gray-900 break-words">{item.question}</h2>
                            <div className="mt-2 space-y-3 text-gray-700 leading-relaxed">
                                {paragraphs(item.answer).map((text, n) => (
                                    <p key={n} className="whitespace-pre-line break-words">{text}</p>
                                ))}
                            </div>
                        </section>
                    ))}
                </div>
            )}
        </div>
    );
}
