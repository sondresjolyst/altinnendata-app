import type { Locale } from '@/i18n/config';
import type { ArticleSection, ArticleTranslation } from '@/services/articleService';
import { translateCollected, type Collect, type TranslateOptions } from '@/lib/batchTranslation';

export type ArticleTranslationInput = ArticleTranslation;
export type TranslateArticleOptions = TranslateOptions;

/** Copies a section and collects its text fields. Ids, types, visibility, image ids and layouts stay as they are. */
function copySection(section: ArticleSection, collect: Collect): ArticleSection {
    const copy = { ...section };
    if (copy.type === 'text') {
        collect(copy.heading, text => { copy.heading = text; });
        collect(copy.body, text => { copy.body = text; });
    } else {
        collect(copy.alt, text => { copy.alt = text; });
        collect(copy.caption, text => { copy.caption = text; });
        collect(copy.text, text => { copy.text = text; });
    }
    return copy;
}

/**
 * Translates the title, the summary and the text of every section with {@link translateCollected}.
 * Empty or missing texts are not sent and not counted.
 */
export function translateArticle(
    source: ArticleTranslationInput,
    from: Locale,
    to: Locale,
    options: TranslateArticleOptions,
): Promise<{ result: ArticleTranslationInput; failed: number; total: number }> {
    return translateCollected(
        collect => {
            const result: ArticleTranslationInput = { ...source, locale: to };
            collect(source.title, text => { result.title = text; });
            collect(source.summary, text => { result.summary = text; });
            result.sections = source.sections.map(section => copySection(section, collect));
            return result;
        },
        from,
        to,
        options,
    );
}
