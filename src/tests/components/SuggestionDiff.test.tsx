import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import SuggestionDiff from '@/components/admin/SuggestionDiff';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { getDictionary } from '@/i18n/dictionaries';
import { wordDiff } from '@/lib/wordDiff';
import type { BuildAdmin, BuildComponent } from '@/services/buildService';

const dict = getDictionary('no');
const text = dict.admin.suggestions;

const part = (overrides: Partial<BuildComponent>): BuildComponent => ({
    id: 0,
    componentPartId: null,
    componentCategoryId: 1,
    categoryKey: 'gpu',
    categoryName: 'Skjermkort',
    manufacturerName: null,
    name: 'RTX 3070',
    details: null,
    condition: { id: 1, key: 'used', name: 'Brukt' },
    sortOrder: 0,
    translations: [],
    ...overrides,
});

const build = (overrides: Partial<BuildAdmin> = {}): BuildAdmin => ({
    id: 7,
    slug: 'gaming-pc',
    category: 'gaming',
    availability: 'Available',
    buildClass: { id: 2, key: 'mid', name: 'Mellomklasse', description: null },
    priceNok: 14990,
    builtOn: '2026-11-01',
    soldOn: null,
    coverImageId: 'a',
    finnUrl: null,
    published: true,
    sortOrder: 0,
    translations: [{ locale: 'no', title: 'Gaming-PC', summary: 'Rask maskin', description: 'Maskinen har et RTX 3070 skjermkort.' }],
    components: [part({ id: 11 })],
    imageIds: ['a', 'b'],
    createdAt: '2026-11-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    conditions: [],
    allPartsHaveCondition: true,
    ...overrides,
});

const view = (current: BuildAdmin, proposed: BuildAdmin) =>
    render(<DictionaryProvider locale="no"><SuggestionDiff current={current} proposed={proposed} /></DictionaryProvider>);

const row = (label: string) => screen.getByRole('rowheader', { name: label }).closest('tr')!;

describe('wordDiff', () => {
    it('marks the words that were removed and added', () => {
        expect(wordDiff('et RTX 3070 kort', 'et RTX 3070 Ti kort')).toEqual([
            { type: 'same', text: 'et RTX 3070 ' },
            { type: 'ins', text: 'Ti ' },
            { type: 'same', text: 'kort' },
        ]);
        expect(wordDiff('rask PC', 'treg PC')).toEqual([
            { type: 'del', text: 'rask' },
            { type: 'ins', text: 'treg' },
            { type: 'same', text: ' PC' },
        ]);
    });

    it('keeps the word marks in a long text with a small change', () => {
        const words = Array.from({ length: 1400 }, (_, i) => `ord${i}`);
        const before = words.join(' ');
        const after = words.map((word, i) => (i === 700 ? 'nytt' : word)).join(' ');
        expect(before.length).toBeGreaterThan(8000);

        const parts = wordDiff(before, after);
        expect(parts.filter(part => part.type !== 'same')).toEqual([{ type: 'del', text: 'ord700' }, { type: 'ins', text: 'nytt' }]);
        expect(parts.filter(part => part.type !== 'ins').map(part => part.text).join('')).toBe(before);
        expect(parts.filter(part => part.type !== 'del').map(part => part.text).join('')).toBe(after);
    });
});

describe('SuggestionDiff', () => {
    it('shows only the fields that differ, with the value now and the suggested value', () => {
        view(build(), build({ priceNok: 13490, finnUrl: 'https://www.finn.no/1' }));

        const price = row(text.fields.price);
        expect(within(price).getByText('14 990 kr')).toBeInTheDocument();
        expect(within(price).getByText('13 490 kr')).toBeInTheDocument();
        const finn = row(text.fields.finnUrl);
        expect(within(finn).getByText(text.empty)).toBeInTheDocument();
        expect(within(finn).getByText('https://www.finn.no/1')).toBeInTheDocument();
        expect(screen.getAllByRole('rowheader')).toHaveLength(2);
    });

    it('names each scalar the way the editor does', () => {
        view(build(), build({
            availability: 'Sold',
            soldOn: '2026-12-19',
            published: false,
            category: 'office',
            buildClass: { id: 3, key: 'high', name: 'Høy klasse', description: null },
            builtOn: null,
            sortOrder: 4,
        }));

        expect(within(row(text.fields.availability)).getByText('Solgt')).toBeInTheDocument();
        expect(within(row(text.fields.published)).getByText(text.no)).toBeInTheDocument();
        expect(within(row(text.fields.category)).getByText('Kontor')).toBeInTheDocument();
        expect(within(row(text.fields.buildClass)).getByText('Høy klasse')).toBeInTheDocument();
        expect(within(row(text.fields.builtOn)).getByText(text.empty)).toBeInTheDocument();
        expect(within(row(text.fields.soldOn)).getByText('19. desember 2026')).toBeInTheDocument();
        expect(within(row(text.fields.sortOrder)).getByText('4')).toBeInTheDocument();
    });

    it('marks the words that changed in a text, per language', () => {
        const current = build({
            translations: [
                { locale: 'no', title: 'Gaming-PC', summary: 'Rask maskin', description: 'Maskinen har et RTX 3070 skjermkort.' },
                { locale: 'en', title: 'Gaming PC', summary: null, description: null },
            ],
        });
        view(current, build({
            translations: [
                { locale: 'no', title: 'Gaming-PC', summary: 'Rask maskin', description: 'Maskinen har et RTX 3070 Ti skjermkort.' },
                { locale: 'en', title: 'Gaming PC', summary: null, description: 'A fast PC.' },
            ],
        }));

        const no = row('Beskrivelse (norsk)');
        expect(no.querySelector('ins')).toHaveTextContent('Ti');
        expect(no).toHaveTextContent('Maskinen har et RTX 3070 Ti skjermkort.');
        const en = row('Beskrivelse (engelsk)');
        expect(within(en).getByText(text.empty)).toBeInTheDocument();
        expect(within(en).getByText('A fast PC.')).toBeInTheDocument();
        expect(screen.queryByRole('rowheader', { name: 'Tittel (norsk)' })).not.toBeInTheDocument();
    });

    it('lists the parts that were changed, added and removed', () => {
        const current = build({
            components: [
                part({ id: 11 }),
                part({ id: 12, categoryKey: 'ram', categoryName: 'Minne', name: '16 GB DDR4', sortOrder: 1 }),
                part({ id: 13, categoryKey: 'psu', categoryName: 'Strømforsyning', name: 'Corsair 650 W', sortOrder: 2 }),
            ],
        });
        view(current, build({
            components: [
                part({ name: 'RTX 3070 Ti' }),
                part({ categoryKey: 'ram', categoryName: 'Minne', name: '16 GB DDR4', sortOrder: 1 }),
                part({ categoryKey: 'wifi', categoryName: 'Wi-Fi-kort', name: 'Intel AX210', sortOrder: 2 }),
            ],
        }));

        const parts = row(text.fields.parts);
        const changed = within(parts).getByText(text.partChanged).parentElement!;
        expect(changed).toHaveTextContent('Skjermkort');
        expect(changed.querySelector('del')).toHaveTextContent('RTX 3070 (brukt)');
        expect(changed.querySelector('ins')).toHaveTextContent('RTX 3070 Ti (brukt)');
        expect(within(parts).getByText(text.partAdded).parentElement!.querySelector('ins')).toHaveTextContent('Wi-Fi-kort, Intel AX210 (brukt)');
        expect(within(parts).getByText(text.partRemoved).parentElement!.querySelector('del')).toHaveTextContent('Strømforsyning, Corsair 650 W (brukt)');
        expect(parts).not.toHaveTextContent('16 GB DDR4');
    });

    it('shows unrelated lines without a category as removed and added, not changed', () => {
        const free = (name: string) => part({ componentCategoryId: null, categoryKey: null, categoryName: null, condition: null, name });
        view(build({ components: [free('RGB-vifter')] }), build({ components: [free('Ekstra SSD-brakett')] }));

        const parts = row(text.fields.parts);
        expect(within(parts).queryByText(text.partChanged)).not.toBeInTheDocument();
        expect(within(parts).getByText(text.partRemoved).parentElement!.querySelector('del')).toHaveTextContent('RGB-vifter');
        expect(within(parts).getByText(text.partAdded).parentElement!.querySelector('ins')).toHaveTextContent('Ekstra SSD-brakett');
    });

    it('reports a new part order next to other part changes', () => {
        const a = part({ id: 11 });
        const b = part({ id: 12, categoryKey: 'ram', categoryName: 'Minne', name: '16 GB DDR4', sortOrder: 1 });
        const added = part({ categoryKey: 'wifi', categoryName: 'Wi-Fi-kort', name: 'Intel AX210', sortOrder: 2 });
        view(build({ components: [a, b] }), build({ components: [{ ...b, id: 0, sortOrder: 0 }, { ...a, id: 0, sortOrder: 1 }, added] }));

        const parts = row(text.fields.parts);
        expect(within(parts).getByText(text.partAdded)).toBeInTheDocument();
        expect(within(parts).getByText(text.partsReordered)).toBeInTheDocument();
    });

    it('says when the parts only moved', () => {
        const a = part({ id: 11 });
        const b = part({ id: 12, categoryKey: 'ram', categoryName: 'Minne', name: '16 GB DDR4', sortOrder: 1 });
        view(build({ components: [a, b] }), build({ components: [{ ...b, id: 0, sortOrder: 0 }, { ...a, id: 0, sortOrder: 1 }] }));
        expect(within(row(text.fields.parts)).getByText(text.partsReordered)).toBeInTheDocument();
    });

    it('shows a change in the order or number of images', () => {
        const { unmount } = view(build(), build({ imageIds: ['b', 'a'] }));
        const reordered = row(text.fields.images);
        expect(reordered).toHaveTextContent(`2 bilder, ${text.imagesReordered}`);
        unmount();

        view(build(), build({ imageIds: ['a', 'b', 'c'] }));
        const images = row(text.fields.images);
        expect(within(images).getByText('2 bilder')).toBeInTheDocument();
        expect(within(images).getByText('3 bilder')).toBeInTheDocument();
        expect(within(images).getAllByRole('img')).toHaveLength(5);
    });

    it('says when nothing changes', () => {
        view(build(), build({ id: 7 }));
        expect(screen.getByText(text.noChanges)).toBeInTheDocument();
        expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });
});
