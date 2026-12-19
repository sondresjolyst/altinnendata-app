"use client";

import { ContentImage } from '@sjolystinnovation/app-kit/ui';
import ArticleSectionRenderer from '@/components/ArticleSectionRenderer';
import type { ArticleSection } from '@/services/articleService';
import type { Locale } from '@/i18n/config';

/** The article as the public page draws it, from what is in the form now. Hidden blocks are left out there too. */
export default function ArticlePreview({ locale, title, summary, coverImageId, sections }: {
    locale: Locale;
    title: string;
    summary: string;
    coverImageId: string | null;
    sections: ArticleSection[];
}) {
    return (
        <article data-testid="article-preview" lang={locale} className="rounded-2xl border border-gray-200 bg-white py-8">
            <header className="max-w-3xl mx-auto px-4 sm:px-6">
                {coverImageId && (
                    <ContentImage imageId={coverImageId} alt="" sizes="(max-width: 768px) 100vw, 768px" className="mb-6 w-full aspect-[16/9] rounded-2xl object-cover" />
                )}
                <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-gray-900 break-words">{title}</h1>
                {summary && <p className="mt-3 text-lg text-gray-600 wrap-anywhere">{summary}</p>}
            </header>
            {sections.map(section => <ArticleSectionRenderer key={section.id} section={section} locale={locale} />)}
        </article>
    );
}
