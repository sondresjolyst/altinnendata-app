import { Suspense } from 'react';
import { CheckIcon } from '@heroicons/react/24/outline';
import { ContentImage } from '@sjolystinnovation/app-kit/ui';
import {
    SectionRenderer as BaseSectionRenderer,
    createContactRenderer,
    createImageRenderer,
    type FeatureSection,
    type SectionRenderFn,
    type SectionRenderers,
} from '@sjolystinnovation/app-kit/sections';
import type { ImageDimensionsMap } from '@/services/imageService';
import type { HeroSection, ImageSection, Section } from '@/types/content';
import FeaturedBuilds from './FeaturedBuilds';
import ContactForm from './ContactForm';
import StatsBand from './StatsBand';
import FaqSection from './FaqSection';
import { textRenderer as text } from './sectionText';
import { localeHref, type Locale } from '@/i18n/config';

// The hero needs a definite width. Without it, the minimum height widens it through the aspect ratio past the viewport.
// Only the image layer clips and the text block sets the minimum height, so a long word wraps and the hero grows with it.
const hero: SectionRenderFn<HeroSection> = (section, { href, Link }) => (
    <section className="relative isolate bg-gray-900 flex items-center w-full aspect-square sm:aspect-[3/2] lg:aspect-[12/5] xl:aspect-[16/5]">
        <div className="absolute inset-0 -z-10 overflow-hidden">
            <ContentImage
                imageId={section.backgroundImageId}
                fallbackSrc="/hero.jpg"
                alt=""
                aria-hidden
                priority
                sizes="100vw"
                className="absolute inset-0 h-full w-full object-cover object-[50%_20%] sm:object-[50%_12%]"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/65 to-black/45 sm:bg-gradient-to-r sm:from-black/80 sm:via-black/60 sm:to-black/30" />
        </div>
        <div className="w-full min-w-0 max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-20 flex flex-col justify-center sm:min-h-[420px]">
            <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white max-w-3xl whitespace-pre-line break-words drop-shadow">{section.heading}</h1>
            {section.subheading && <p className="mt-4 sm:mt-5 text-base sm:text-lg text-white/85 max-w-xl whitespace-pre-line wrap-anywhere">{section.subheading}</p>}
            <div className="mt-6 sm:mt-8 flex flex-wrap gap-3">
                {section.primaryLabel && (
                    <Link href={href(section.primaryHref || '#')} className="rounded-lg bg-primary text-primary-foreground font-semibold px-[24px] py-3 wrap-anywhere hover:brightness-95 transition">
                        {section.primaryLabel}
                    </Link>
                )}
                {section.secondaryLabel && (
                    <Link href={href(section.secondaryHref || '#')} className="rounded-lg bg-white/10 text-white font-semibold px-[24px] py-3 wrap-anywhere ring-1 ring-white/40 backdrop-blur hover:bg-white/20 transition">
                        {section.secondaryLabel}
                    </Link>
                )}
            </div>
        </div>
    </section>
);

// The card fills the same column as the text and the questions, so the sections line up.
const feature: SectionRenderFn<FeatureSection> = section => (
    <section className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        {section.heading && <h2 className="text-2xl font-bold text-gray-900 mb-6 break-words">{section.heading}</h2>}
        <div className="rounded-2xl border border-gray-200 p-6">
            {section.text && <p className="text-gray-600 wrap-anywhere">{section.text}</p>}
            <ul className="mt-4 first:mt-0 space-y-2">
                {section.bullets.filter(Boolean).map((item, i) => (
                    <li key={i} className="flex items-start gap-2 text-gray-700 wrap-anywhere">
                        <CheckIcon className="h-5 w-5 mt-0.5 text-gray-900 shrink-0" />
                        {item}
                    </li>
                ))}
            </ul>
        </div>
    </section>
);

const sharedImage = createImageRenderer();

/**
 * Beside a text, the photo and the text share the column of the other sections. The heading sits
 * right above the text, and the photo keeps its ratio up to 560px tall. Every other layout is the
 * shared one.
 */
const image: SectionRenderFn<ImageSection> = (section, context) => {
    if (section.imageId == null || (section.layout !== 'left' && section.layout !== 'right')) return sharedImage(section, context);
    const { Image, imageDimensions } = context;
    const size = imageDimensions[section.imageId];
    // Sections saved before the heading existed have none.
    const heading = section.heading ?? '';
    return (
        <section className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
            <div className="grid sm:grid-cols-2 gap-8 items-center">
                <Image
                    imageId={section.imageId}
                    alt={section.alt}
                    sizes="(max-width: 640px) 100vw, 360px"
                    width={size?.width}
                    height={size?.height}
                    className={`w-full h-auto rounded-2xl sm:max-h-[560px] sm:w-auto sm:max-w-full sm:justify-self-center ${section.layout === 'right' ? 'sm:order-2' : ''}`.trim()}
                />
                {(heading || section.text) && (
                    <div className="min-w-0">
                        {heading && <h2 className="text-2xl font-bold text-gray-900 mb-4 break-words">{heading}</h2>}
                        {section.text && <p className="text-gray-700 leading-relaxed whitespace-pre-line wrap-anywhere">{section.text}</p>}
                    </div>
                )}
            </div>
        </section>
    );
};

const contact = createContactRenderer({
    className: 'scroll-mt-20 bg-gray-50 border-t border-gray-200',
    form: (
        <Suspense fallback={null}>
            <ContactForm />
        </Suspense>
    ),
});

function renderers(locale: Locale): SectionRenderers<Section> {
    return {
        hero,
        text,
        feature,
        image,
        contact,
        feed: section => <FeaturedBuilds locale={locale} heading={section.heading} limit={section.limit} availability={section.availability ?? 'all'} />,
        stats: section => <StatsBand section={section} locale={locale} />,
        faq: section => <FaqSection section={section} locale={locale} />,
    };
}

export default function SectionRenderer({
    section,
    locale,
    imageDimensions = {},
}: {
    section: Section;
    locale: Locale;
    /** Intrinsic dimensions by image id, for the layouts that let an image keep its aspect ratio. */
    imageDimensions?: ImageDimensionsMap;
}) {
    return <BaseSectionRenderer section={section} renderers={renderers(locale)} context={{ href: path => localeHref(locale, path), imageDimensions }} />;
}
