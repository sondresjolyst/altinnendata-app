import { SectionRenderer as BaseSectionRenderer, createTextRenderer, type SectionRenderFn } from '@sjolystinnovation/app-kit/sections';
import type { ImageDimensionsMap } from '@/services/imageService';
import type { ArticleSection } from '@/services/articleService';
import type { ImageSection } from '@/types/content';
import { localeHref, type Locale } from '@/i18n/config';

/** The text block as the front page draws it. `SectionRenderer` imports it from here. */
export const textRenderer = createTextRenderer({ bodyClassName: 'space-y-4 text-sm text-gray-700' });

/** The article body at a reading size, since an article is read rather than skimmed. */
const articleTextRenderer = createTextRenderer({ bodyClassName: 'space-y-5 text-base leading-7 text-gray-700' });

/** The article's column. The header, the cover and the call to action share it. */
const COLUMN = 'max-w-3xl mx-auto px-4 sm:px-6';
const COLUMN_SIZES = '(max-width: 768px) 100vw, 720px';

/** A text over the image, for the overlay layouts. */
function Scrim({ text }: { text: string }) {
    if (!text) return null;
    return (
        <div className="absolute inset-0 bg-black/40 flex items-center justify-center p-6">
            <p className="text-white font-black text-center text-2xl sm:text-3xl whitespace-pre-line wrap-anywhere">{text}</p>
        </div>
    );
}

/** Every image layout, kept inside the article column so no image is wider than the text. */
const articleImageRenderer: SectionRenderFn<ImageSection> = (section, { Image, imageDimensions }) => {
    if (section.imageId == null) return null;
    const layout = section.layout ?? 'standard';
    const intrinsic = imageDimensions[section.imageId];

    if (layout === 'overlay' || layout === 'overlayFull') {
        return (
            <section className={`${COLUMN} py-6`}>
                <div className="relative rounded-2xl overflow-hidden">
                    <Image imageId={section.imageId} alt={section.alt} sizes={COLUMN_SIZES} className="w-full h-[360px] object-cover rounded-2xl" />
                    <Scrim text={section.text} />
                </div>
            </section>
        );
    }

    if (layout === 'left' || layout === 'right') {
        return (
            <section className={`${COLUMN} py-6`}>
                <div className="grid sm:grid-cols-2 gap-6 items-center">
                    <Image
                        imageId={section.imageId}
                        alt={section.alt}
                        sizes="(max-width: 640px) 100vw, 360px"
                        width={intrinsic?.width}
                        height={intrinsic?.height}
                        className={`w-full h-auto rounded-2xl ${layout === 'right' ? 'sm:order-2' : ''}`}
                    />
                    {section.text && <p className="text-base leading-7 text-gray-700 whitespace-pre-line wrap-anywhere">{section.text}</p>}
                </div>
            </section>
        );
    }

    // Standard and full: as wide as the column, at the image's own ratio.
    return (
        <section className={`${COLUMN} py-6`}>
            <figure>
                <Image
                    imageId={section.imageId}
                    alt={section.alt}
                    sizes={COLUMN_SIZES}
                    width={intrinsic?.width}
                    height={intrinsic?.height}
                    className="w-full h-auto rounded-2xl"
                />
                {section.caption && <figcaption className="mt-2 text-center text-sm text-gray-500 wrap-anywhere">{section.caption}</figcaption>}
            </figure>
        </section>
    );
};

/**
 * Renders one article block. It holds only the text and image renderers, without the feed and
 * stats that fetch on the server, so the admin preview can render it in the browser.
 */
export default function ArticleSectionRenderer({
    section,
    locale,
    imageDimensions = {},
}: {
    section: ArticleSection;
    locale: Locale;
    imageDimensions?: ImageDimensionsMap;
}) {
    return (
        <BaseSectionRenderer
            section={section}
            renderers={{ text: articleTextRenderer, image: articleImageRenderer }}
            context={{ href: path => localeHref(locale, path), imageDimensions }}
        />
    );
}
