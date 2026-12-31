import type { Locale } from '@/i18n/config';

/** The Norwegian standard VAT rate in basis points: 2500 is 25 %. */
export const VAT_RATE_BASIS_POINTS = 2500;

/** The VAT rate of a new order: the standard rate while the business is VAT registered, otherwise none, as the API sets it. */
export function vatRateFor(vatRegistered: boolean): number {
    return vatRegistered ? VAT_RATE_BASIS_POINTS : 0;
}

/**
 * The VAT part of an amount that includes VAT, rounded to whole øre with halves away from zero.
 * This is the API's formula, so the shop shows the VAT the order will get.
 */
export function vatPartInOre(grossInOre: number, basisPoints: number = VAT_RATE_BASIS_POINTS): number {
    const exact = (grossInOre * basisPoints) / (10000 + basisPoints);
    return Math.sign(exact) * Math.round(Math.abs(exact));
}

/** The VAT of an order: each line rounded on its own, then summed, as the API does it. */
export function vatOfLinesInOre(linesInOre: readonly number[], basisPoints: number = VAT_RATE_BASIS_POINTS): number {
    return linesInOre.reduce((sum, line) => sum + vatPartInOre(line, basisPoints), 0);
}

/** A rate in basis points as the language writes it: 2500 is "25 %" in Norwegian and "25%" in English. */
export function formatVatRate(basisPoints: number, locale: Locale): string {
    const percent = String(basisPoints / 100);
    return locale === 'en' ? `${percent}%` : `${percent.replace('.', ',')} %`;
}
