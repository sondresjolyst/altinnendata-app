import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import SectionsEditor from '@/components/SectionsEditor';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import type { Locale } from '@/i18n/config';
import type { FaqItemAdmin } from '@/services/faqService';
import type { Section } from '@/types/content';

const listAll = vi.hoisted(() => vi.fn());
vi.mock('@/services/faqService', () => ({ default: { listAll } }));
vi.mock('@/services/imageService', () => ({ default: { upload: vi.fn() } }));

const item = (id: number, sortOrder: number, no: string, en: string, isPublished = true): FaqItemAdmin => ({
    id,
    anchor: `q-${id}`,
    sortOrder,
    isPublished,
    createdAt: '',
    updatedAt: '',
    translations: [
        { locale: 'no', question: no, answer: '' },
        { locale: 'en', question: en, answer: '' },
    ],
});

const faq: Section = { id: 'f1', type: 'faq', visible: true, heading: 'Spørsmål og svar', text: '', itemIds: [] };

let latest: Section[] = [];

function Harness({ initial, locale, contentLocale }: { initial: Section[]; locale: Locale; contentLocale?: Locale }) {
    const [sections, setSections] = useState(initial);
    return (
        <DictionaryProvider locale={locale}>
            <SectionsEditor
                sections={sections}
                onChange={next => {
                    latest = next;
                    setSections(next);
                }}
                contentLocale={contentLocale}
            />
        </DictionaryProvider>
    );
}

describe('FAQ section editor', () => {
    beforeEach(() => {
        latest = [];
        listAll.mockReset();
        listAll.mockResolvedValue([item(2, 1, 'Leverer dere?', 'Do you deliver?', false), item(1, 0, 'Hva betyr «Nesten Ny»?', 'What does "Nesten Ny" mean?')]);
    });

    it('lists the questions in the language of the tab being edited, not the admin language', async () => {
        render(<Harness initial={[faq]} locale="no" contentLocale="en" />);

        const boxes = await screen.findAllByRole('checkbox');
        expect(boxes.map(box => box.closest('label')?.textContent)).toEqual(['What does "Nesten Ny" mean?', 'Do you deliver?utkast']);
        expect(screen.getByRole('link', { name: 'Rediger spørsmålene' })).toHaveAttribute('href', '/no/admin/faq');
    });

    it('lists the questions in FAQ order in the editor language, with drafts marked', async () => {
        render(<Harness initial={[faq]} locale="en" />);

        const boxes = await screen.findAllByRole('checkbox');
        expect(boxes.map(box => box.closest('label')?.textContent)).toEqual(['What does "Nesten Ny" mean?', 'Do you deliver?draft']);
        expect(screen.getByText(/If you tick none, every published question shows/)).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Edit the questions' })).toHaveAttribute('href', '/en/admin/faq');
    });

    it('picks and unpicks questions', async () => {
        render(<Harness initial={[faq]} locale="no" />);

        fireEvent.click(await screen.findByRole('checkbox', { name: /Leverer dere/ }));
        expect(latest[0]).toMatchObject({ itemIds: [2] });

        fireEvent.click(screen.getByRole('checkbox', { name: /Nesten Ny/ }));
        expect(latest[0]).toMatchObject({ itemIds: [2, 1] });

        fireEvent.click(screen.getByRole('checkbox', { name: /Leverer dere/ }));
        expect(latest[0]).toMatchObject({ itemIds: [1] });
    });

    it('says so when the questions cannot be loaded', async () => {
        listAll.mockRejectedValue(new Error('offline'));
        render(<Harness initial={[faq]} locale="no" />);

        expect(await screen.findByText('Kunne ikke hente spørsmålene')).toBeInTheDocument();
        expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    });

    it('offers the FAQ section in the add list and adds it with every question', async () => {
        render(<Harness initial={[]} locale="no" />);

        fireEvent.change(screen.getByRole('combobox'), { target: { value: 'faq' } });
        expect(screen.getByRole('option', { name: 'Spørsmål' })).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /Legg til/ }));

        expect(latest).toHaveLength(1);
        expect(latest[0]).toMatchObject({ type: 'faq', heading: 'Spørsmål og svar', text: '', itemIds: [] });
        expect(await screen.findAllByRole('checkbox')).toHaveLength(2);
    });
});
