import { describe, it, expect } from 'vitest';
import { formatOre, formatPrice, formatPricePieces } from '@/lib/format';

describe('formatOre', () => {
    it('writes øre as grouped kroner, the way a price is shown', () => {
        expect(formatOre(1299000, 'no')).toMatch(/^12\s990\skr$|^kr\s12\s990$/);
        expect(formatOre(1299000, 'en')).toMatch(/12,990/);
    });

    it('keeps the øre when the amount is not whole kroner', () => {
        expect(formatOre(10050, 'no')).toMatch(/100,50/);
        expect(formatOre(10050, 'en')).toMatch(/100\.50/);
    });
});

describe('formatPricePieces', () => {
    it('splits between the amount and the currency but keeps the amount whole', () => {
        const no = formatPricePieces(12990, 'no');
        expect(no.join('')).toBe(formatPrice(12990, 'no'));
        expect(no).toHaveLength(2);
        expect(no[0]).toMatch(/^12\s990\s$/);
        expect(no[1]).toBe('kr');
        expect(formatPricePieces(12990, 'en')).toEqual(['NOK ', '12,990']);
    });
});
