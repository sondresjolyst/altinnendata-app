/** The Norwegian standard VAT rate in basis points: 2500 is 25 %. */
export const VAT_RATE_BASIS_POINTS = 2500;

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

/** A rate in basis points as an invoice writes it: 2500 is "25 %". */
export function formatVatRate(basisPoints: number): string {
    return `${String(basisPoints / 100).replace('.', ',')} %`;
}
