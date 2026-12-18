import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import BuyLoading from '@/app/[locale]/builds/[slug]/buy/loading';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import type { Locale } from '@/i18n/config';

const renderIn = (locale: Locale) => render(<DictionaryProvider locale={locale}><BuyLoading /></DictionaryProvider>);

describe('buy page loading state', () => {
    it.each([
        ['no', 'Laster kjøpssiden…'],
        ['en', 'Loading checkout…'],
    ] as const)('announces the checkout as loading in %s', (locale, text) => {
        renderIn(locale);
        const status = screen.getByRole('status');

        expect(status).toHaveTextContent(text);
        // A busy ancestor would let screen readers hold the announcement back.
        expect(status.closest('[aria-busy]')).toBeNull();
    });

    it('hides the placeholder blocks from screen readers and pulses only without reduced motion', () => {
        const { container } = renderIn('no');
        const blocks = container.querySelectorAll('.bg-gray-200');

        expect(blocks.length).toBeGreaterThan(0);
        blocks.forEach(block => {
            expect(block.closest('[aria-hidden="true"]')).not.toBeNull();
            expect(block).toHaveClass('motion-safe:animate-pulse');
            expect(block).not.toHaveClass('animate-pulse');
        });
    });
});
