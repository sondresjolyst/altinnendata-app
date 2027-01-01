import { type Locale } from '@/i18n/config';

const INTL_LOCALES: Record<Locale, string> = {
    no: 'nb-NO',
    en: 'en-GB',
};

/** The BCP 47 tag numbers and dates are written in for `locale`. */
export const intlLocale = (locale: Locale): string => INTL_LOCALES[locale];

const priceFormat = (locale: Locale) => new Intl.NumberFormat(INTL_LOCALES[locale], {
    style: 'currency',
    currency: 'NOK',
    maximumFractionDigits: 0,
});

export function formatPrice(amountNok: number, locale: Locale): string {
    return priceFormat(locale).format(amountNok);
}

/** `formatPrice` split where a narrow screen may break the line: between the amount and the currency, never inside the amount. */
export function formatPricePieces(amountNok: number, locale: Locale): string[] {
    const pieces = [''];
    for (const part of priceFormat(locale).formatToParts(amountNok)) {
        pieces[pieces.length - 1] += part.value;
        if (part.type === 'literal' && part.value.trim() === '') pieces.push('');
    }
    return pieces;
}

export function formatDate(iso: string, locale: Locale): string {
    return new Intl.DateTimeFormat(INTL_LOCALES[locale], { dateStyle: 'long' }).format(new Date(iso));
}

/** An amount in øre as a price, grouped the way the rest of the site writes prices. */
export function formatOre(ore: number, locale: Locale): string {
    if (ore % 100 === 0) return formatPrice(ore / 100, locale);
    return new Intl.NumberFormat(INTL_LOCALES[locale], { style: 'currency', currency: 'NOK' }).format(ore / 100);
}

/** A date with the time of day, as the version lists write it. */
export function formatDateTime(iso: string, locale: Locale): string {
    return new Intl.DateTimeFormat(INTL_LOCALES[locale], { dateStyle: 'long', timeStyle: 'short' }).format(new Date(iso));
}
