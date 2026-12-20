import { ChevronDownIcon } from '@heroicons/react/24/outline';
import { publicGetOptional } from '@/lib/publicApi';
import { REVALIDATE_TARGETS } from '@/lib/cacheTags';
import type { FaqItem } from '@/services/faqService';
import type { Locale } from '@/i18n/config';
import type { FaqSection as FaqSectionData } from '@/types/content';
import { FaqAnswer } from './FaqItems';

/**
 * The picked questions in FAQ order, or every published question when none are picked. A picked
 * question that is no longer published is left out. Without any question left, nothing renders.
 * Each question opens its answer. The answers stay in the HTML while closed.
 */
export default async function FaqSection({ section, locale }: { section: FaqSectionData; locale: Locale }) {
    const published = await publicGetOptional<FaqItem[]>(`/faq?locale=${locale}`, { tags: [REVALIDATE_TARGETS.faq] });
    if (!Array.isArray(published)) return null;

    const picked = new Set(section.itemIds ?? []);
    const items = picked.size === 0 ? published : published.filter(item => picked.has(item.id));
    if (items.length === 0) return null;

    return (
        <section className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
            {section.heading && <h2 className="text-2xl font-bold text-gray-900 mb-4 break-words">{section.heading}</h2>}
            {section.text && <p className="text-gray-600 mb-6 whitespace-pre-line wrap-anywhere">{section.text}</p>}
            <div className="space-y-4">
                {items.map(item => (
                    <details key={item.id} className="group rounded-2xl border border-gray-200">
                        {/* The chevron shows it folds, so the default marker is hidden. */}
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-5 sm:px-6 marker:content-none [&::-webkit-details-marker]:hidden">
                            <h3 className="text-lg font-bold text-gray-900 break-words">{item.question}</h3>
                            <ChevronDownIcon aria-hidden className="h-5 w-5 shrink-0 text-gray-500 transition-transform group-open:rotate-180" />
                        </summary>
                        <FaqAnswer answer={item.answer} className="px-5 pb-5 sm:px-6 sm:pb-6 space-y-3 text-gray-700 leading-relaxed" />
                    </details>
                ))}
            </div>
        </section>
    );
}
