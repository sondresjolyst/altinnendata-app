import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import FaqSuggestionDiff from '@/components/admin/FaqSuggestionDiff';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { getDictionary } from '@/i18n/dictionaries';
import type { FaqItemAdmin, FaqTranslation } from '@/services/faqService';

const text = getDictionary('no').admin.suggestions;

const no = (overrides: Partial<FaqTranslation> = {}): FaqTranslation =>
    ({ locale: 'no', question: 'Hvor lang garanti får jeg?', answer: 'Du får 6 måneders garanti.', ...overrides });
const en = (overrides: Partial<FaqTranslation> = {}): FaqTranslation =>
    ({ locale: 'en', question: 'How long is the warranty?', answer: 'You get 6 months.', ...overrides });

const item = (translations: FaqTranslation[]): FaqItemAdmin => ({
    id: 4,
    anchor: 'garanti',
    sortOrder: 0,
    isPublished: true,
    createdAt: '2026-11-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    translations,
});

const view = (current: FaqItemAdmin, proposed: FaqItemAdmin, locale: 'no' | 'en' = 'no') =>
    render(<DictionaryProvider locale={locale}><FaqSuggestionDiff current={current} proposed={proposed} /></DictionaryProvider>);

describe('FaqSuggestionDiff', () => {
    it('marks the added words of the answer and leaves out the question that did not change', () => {
        view(item([no()]), item([no({ answer: 'Du får 6 måneders garanti. I tillegg har du reklamasjonsrett.' })]));

        const answer = screen.getByRole('row', { name: /^Svar \(norsk\)/ });
        expect(within(answer).getByText('I tillegg har du reklamasjonsrett.', { exact: false }).tagName).toBe('INS');
        expect(screen.queryByRole('row', { name: /^Spørsmål/ })).not.toBeInTheDocument();
    });

    it('shows the question and the answer per language', () => {
        view(
            item([no(), en()]),
            item([no({ question: 'Hvor lang garanti gir dere?' }), en({ answer: 'You get 12 months.' })]),
        );

        expect(within(screen.getByRole('row', { name: /^Spørsmål \(norsk\)/ })).getByText('dere?').tagName).toBe('INS');
        expect(within(screen.getByRole('row', { name: /^Svar \(engelsk\)/ })).getByText('12').tagName).toBe('INS');
        expect(screen.queryByRole('row', { name: /^Svar \(norsk\)/ })).not.toBeInTheDocument();
    });

    it('shows an added translation as empty before', () => {
        view(item([no()]), item([no(), en()]));
        const row = screen.getByRole('row', { name: /^Spørsmål \(engelsk\)/ });
        expect(within(row).getByText(text.empty)).toBeInTheDocument();
        expect(within(row).getByText('How long is the warranty?')).toBeInTheDocument();
    });

    it('says when nothing changed, in English too', () => {
        view(item([no()]), item([no()]), 'en');
        expect(screen.getByText('The suggestion changes nothing.')).toBeInTheDocument();
    });
});
