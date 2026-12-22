import { describe, it, expect } from 'vitest';
import { formatVatRate, vatOfLinesInOre, vatPartInOre } from '@/lib/vat';

describe('vatPartInOre', () => {
    it('takes a fifth of an amount that includes 25 % VAT', () => {
        expect(vatPartInOre(999000)).toBe(199800);
        expect(vatPartInOre(30000)).toBe(6000);
        expect(vatPartInOre(0)).toBe(0);
    });

    it('rounds to whole øre', () => {
        // 1 øre holds 0.2 øre of VAT and 3 øre holds 0.6.
        expect(vatPartInOre(1)).toBe(0);
        expect(vatPartInOre(3)).toBe(1);
        expect(vatPartInOre(-3)).toBe(-1);
    });

    it('rounds an exact half away from zero', () => {
        // At 100 % the VAT is half the amount, so 5 øre holds 2.5 øre of VAT.
        expect(vatPartInOre(5, 10000)).toBe(3);
        expect(vatPartInOre(-5, 10000)).toBe(-3);
    });
});

describe('vatOfLinesInOre', () => {
    it('rounds each line before summing', () => {
        // Each line alone is 0.6 Ã¸re and rounds to 1. Summed first it would be 1.2 and round to 1.
        expect(vatOfLinesInOre([3, 3])).toBe(2);
        expect(vatOfLinesInOre([999000, 30000])).toBe(205800);
    });
});

describe('formatVatRate', () => {
    it('writes the rate the Norwegian way, with a space and a decimal comma', () => {
        expect(formatVatRate(2500, 'no')).toBe('25 %');
        expect(formatVatRate(1250, 'no')).toBe('12,5 %');
    });

    it('writes the rate the English way, with no space and a decimal point', () => {
        expect(formatVatRate(2500, 'en')).toBe('25%');
        expect(formatVatRate(1250, 'en')).toBe('12.5%');
    });
});
