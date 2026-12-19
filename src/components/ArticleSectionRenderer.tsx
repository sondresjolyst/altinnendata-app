import { SectionRenderer as BaseSectionRenderer, createTextRenderer } from '@sjolystinnovation/app-kit/sections';
import type { ImageDimensionsMap } from '@/services/imageService';
import type { ArticleSection } from '@/services/articleService';
import { localeHref, type Locale } from '@/i18n/config';

/** The text block as every page draws it. `SectionRenderer` uses it too, so an article looks the same in both. */
export const textRenderer = createTextRenderer({ bodyClassName: 'space-y-4 text-sm text-gray-700' });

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
    return <BaseSectionRenderer section={section} renderers={{ text: textRenderer }} context={{ href: path => localeHref(locale, path), imageDimensions }} />;
}
