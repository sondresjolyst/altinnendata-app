import { DEFAULT_LOCALE, LOCALES, type Locale } from '@/i18n/config';
import type { PartTranslation } from '@/services/componentService';

/** The name and details of a part or a parts list line in one locale, as the admin forms edit them. */
export interface PartText {
    name: string;
    details: string;
}

/** The text in the locales other than the default, keyed by locale. */
export type PartTexts = Partial<Record<Locale, PartText>>;

export const EMPTY_PART_TEXT: PartText = { name: '', details: '' };

/** The API's translations as the forms keep them. */
export function toPartTexts(translations: readonly PartTranslation[] | undefined): PartTexts {
    return Object.fromEntries(
        (translations ?? []).map(t => [t.locale, { name: t.name ?? '', details: t.details ?? '' }]),
    ) as PartTexts;
}

/**
 * The filled translations for the API, trimmed, one per locale other than the default. A blank field is sent as
 * null, so the default locale's text shows, and a locale with no text is left out. Without a name, only details
 * are sent, for a line that takes its name from the catalog.
 */
export function toPartTranslations(texts: PartTexts | undefined, { withName = true } = {}): PartTranslation[] {
    return LOCALES
        .filter(locale => locale !== DEFAULT_LOCALE)
        .map(locale => ({
            locale,
            name: withName ? texts?.[locale]?.name.trim() || null : null,
            details: texts?.[locale]?.details.trim() || null,
        }))
        .filter(t => t.name !== null || t.details !== null);
}
