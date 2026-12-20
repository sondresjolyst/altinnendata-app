import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import FaqSection from '@/components/FaqSection';
import { publicGetOptional } from '@/lib/publicApi';
import type { FaqSection as FaqSectionData } from '@/types/content';

vi.mock('@/lib/publicApi', () => ({ publicGet: vi.fn(), publicGetOptional: vi.fn() }));

const published = [
    { id: 1, anchor: 'nesten-ny', question: 'Hva betyr «Nesten Ny»?', answer: 'Nye og brukte deler.' },
    { id: 2, anchor: 'levering', question: 'Leverer dere?', answer: 'Ja.' },
    { id: 3, anchor: 'garanti', question: 'Har maskinene garanti?', answer: 'Første avsnitt.\n\nAndre avsnitt.' },
];

const section = (itemIds: number[]): FaqSectionData => ({ id: 'f1', type: 'faq', visible: true, heading: 'Spørsmål og svar', text: 'Det kundene spør om.', itemIds });

const questions = () => screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent);

describe('FaqSection', () => {
    beforeEach(() => vi.mocked(publicGetOptional).mockResolvedValue(published));

    it('shows every published question in FAQ order when none are picked', async () => {
        render((await FaqSection({ section: section([]), locale: 'no' }))!);

        expect(publicGetOptional).toHaveBeenCalledWith('/faq?locale=no', { tags: ['faq'] });
        expect(screen.getByRole('heading', { level: 2, name: 'Spørsmål og svar' })).toBeInTheDocument();
        expect(screen.getByText('Det kundene spør om.')).toBeInTheDocument();
        expect(questions()).toEqual(['Hva betyr «Nesten Ny»?', 'Leverer dere?', 'Har maskinene garanti?']);
        expect(screen.getByText('Andre avsnitt.')).toBeInTheDocument();
    });

    it('shows only the picked questions, in FAQ order', async () => {
        render((await FaqSection({ section: section([3, 1]), locale: 'no' }))!);

        expect(questions()).toEqual(['Hva betyr «Nesten Ny»?', 'Har maskinene garanti?']);
    });

    it('folds each question, closed at first, with the answer still in the markup', async () => {
        const { container } = render((await FaqSection({ section: section([]), locale: 'no' }))!);

        const folds = [...container.querySelectorAll('details')];
        expect(folds).toHaveLength(3);
        for (const fold of folds) expect(fold).not.toHaveAttribute('open');
        expect(folds.map(fold => fold.querySelector('summary')?.textContent)).toEqual(['Hva betyr «Nesten Ny»?', 'Leverer dere?', 'Har maskinene garanti?']);
        expect(folds[2].querySelector('summary')!.nextElementSibling).toHaveTextContent('Første avsnitt.Andre avsnitt.');
    });

    it('puts each question in the summary that opens its fold, with no link and no id', async () => {
        const { container } = render((await FaqSection({ section: section([1, 2]), locale: 'en' }))!);

        for (const fold of container.querySelectorAll('details')) expect(fold.firstElementChild?.tagName).toBe('SUMMARY');
        expect(container.querySelector('a')).toBeNull();
        expect(container.querySelector('[id]')).toBeNull();
    });

    it('leaves out a picked question that is no longer published', async () => {
        render((await FaqSection({ section: section([2, 99]), locale: 'no' }))!);

        expect(questions()).toEqual(['Leverer dere?']);
    });

    it('renders nothing when no picked question is left', async () => {
        expect(await FaqSection({ section: section([99]), locale: 'no' })).toBeNull();
    });

    it('renders nothing when there are no published questions', async () => {
        vi.mocked(publicGetOptional).mockResolvedValue([]);

        expect(await FaqSection({ section: section([]), locale: 'no' })).toBeNull();
    });

    it('renders nothing when the FAQ cannot be fetched', async () => {
        vi.mocked(publicGetOptional).mockResolvedValue(null);

        expect(await FaqSection({ section: section([]), locale: 'no' })).toBeNull();
    });
});
