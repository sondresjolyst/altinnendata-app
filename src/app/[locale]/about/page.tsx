import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import SectionRenderer from '@/components/SectionRenderer';
import { Section } from '@/types/content';
import { defaultAboutSections } from '@/lib/defaultSections';
import { publicGet } from '@/lib/publicApi';
import { fetchImageDimensions } from '@/services/imageService';
import { REVALIDATE_TARGETS } from '@/lib/cacheTags';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import { pageMetadata } from '@/lib/seo/site';

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
    const { locale } = await params;
    if (!isLocale(locale)) return {};
    const dict = getDictionary(locale);

    return pageMetadata({
        locale,
        path: '/about',
        title: dict.about.title,
        description: dict.about.description,
    });
}

export default async function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
    const { locale } = await params;
    if (!isLocale(locale)) notFound();

    const data = await publicGet<Section[]>(`/content/about?locale=${locale}`, { tags: [REVALIDATE_TARGETS.about] });
    const sections = data && data.length > 0 ? data : defaultAboutSections(locale);

    // Only image sections need dimensions. Every other image sits in a fixed-ratio box.
    const imageDimensions = await fetchImageDimensions(
        sections.filter(section => section.type === 'image').map(section => section.imageId),
        [REVALIDATE_TARGETS.about],
    ) ?? {};

    // The hero holds the page's h1. Without one, the page title stays as a heading for screen readers.
    const hasHero = sections.some(section => section.visible && section.type === 'hero');

    return (
        <div>
            {!hasHero && <h1 className="sr-only">{getDictionary(locale).about.title}</h1>}
            {sections.map(section => (
                <SectionRenderer key={section.id} section={section} locale={locale} imageDimensions={imageDimensions} />
            ))}
        </div>
    );
}
