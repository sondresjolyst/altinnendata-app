import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import ArticleSuggestionDiff from '@/components/admin/ArticleSuggestionDiff';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { getDictionary } from '@/i18n/dictionaries';
import type { ArticleAdmin, ArticleSection, ArticleTranslation } from '@/services/articleService';

const text = getDictionary('no').admin.suggestions;

const textBlock = (id: string, heading: string, body: string, visible = true): ArticleSection =>
    ({ id, type: 'text', visible, heading, body });
const imageBlock = (id: string, alt: string, visible = true): ArticleSection =>
    ({ id, type: 'image', visible, imageId: `img-${id}`, alt, caption: '', layout: 'standard', text: '' });

const translation = (overrides: Partial<ArticleTranslation> = {}): ArticleTranslation => ({
    locale: 'no',
    title: 'Slik velger du skjermkort',
    summary: 'Skjermkort fra 3000 til 8000 kroner.',
    sections: [
        textBlock('a', 'Budsjett', 'RTX 4060 koster 3500 kr.\n\n## Ytelse\nHolder til 1080p.'),
        imageBlock('b', 'Skjermkort på et bord'),
        textBlock('c', 'Utkast', 'Skjult tekst.', false),
    ],
    ...overrides,
});

const article = (overrides: Partial<ArticleAdmin> = {}): ArticleAdmin => ({
    id: 12,
    slug: 'skjermkort',
    published: true,
    publishedAt: '2026-11-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    coverImageId: 'cover-1',
    translations: [translation()],
    ...overrides,
});

const view = (current: ArticleAdmin, proposed: ArticleAdmin, locale: 'no' | 'en' = 'no') =>
    render(<DictionaryProvider locale={locale}><ArticleSuggestionDiff current={current} proposed={proposed} /></DictionaryProvider>);

const row = (label: string) => screen.getByRole('row', { name: new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) });

describe('ArticleSuggestionDiff', () => {
    it('marks the changed words of the summary and leaves out the fields that did not change', () => {
        view(article(), article({ translations: [translation({ summary: 'Skjermkort fra 2500 til 8000 kroner.' })] }));

        const summary = row('Ingress (norsk)');
        expect(within(summary).getByText('3000').tagName).toBe('DEL');
        expect(within(summary).getByText('2500').tagName).toBe('INS');
        expect(screen.queryByRole('row', { name: /^Tittel/ })).not.toBeInTheDocument();
        expect(screen.queryByRole('row', { name: /^Tekst/ })).not.toBeInTheDocument();
        expect(screen.queryByRole('row', { name: /^Forsidebilde/ })).not.toBeInTheDocument();
    });

    it('shows the title and the English fields per language', () => {
        const en = (title: string) => translation({ locale: 'en', title, summary: 'Cards.', sections: [] });
        view(
            article({ translations: [translation(), en('How to pick a card')] }),
            article({ translations: [translation({ title: 'Slik velger du skjermkort i 2027' }), en('How to pick a graphics card')] }),
        );

        expect(within(row('Tittel (norsk)')).getByText('i 2027').tagName).toBe('INS');
        expect(within(row('Tittel (engelsk)')).getByText('graphics', { exact: false }).tagName).toBe('INS');
    });

    it('shows the body as text with bold headings, image lines and word marks, without hidden blocks', () => {
        const sections = [
            textBlock('a', 'Budsjett', 'RTX 4060 koster 3000 kr.\n\n## Ytelse\nHolder til 1080p.\n\nRTX 5060 er raskere.'),
            imageBlock('b', 'Skjermkort på et bord'),
            textBlock('c', 'Utkast', 'Skjult tekst.', false),
        ];
        view(article(), article({ translations: [translation({ sections })] }));

        const body = row('Tekst (norsk)');
        expect(within(body).getByText('3500').tagName).toBe('DEL');
        expect(within(body).getByText('3000').tagName).toBe('INS');
        expect(within(body).getByText('RTX 5060 er raskere.', { exact: false }).tagName).toBe('INS');
        expect(within(body).getByText('Budsjett').closest('strong')).not.toBeNull();
        expect(within(body).getByText('Ytelse').closest('strong')).not.toBeNull();
        expect(body).not.toHaveTextContent('##');
        expect(within(body).getByText('Bilde: Skjermkort på et bord')).toBeInTheDocument();
        expect(body).not.toHaveTextContent('Skjult tekst');
        expect(body).not.toHaveTextContent('Utkast');
    });

    it('shows nothing for a change to a hidden block only', () => {
        const sections = [...translation().sections.slice(0, 2), textBlock('c', 'Utkast', 'Endret skjult tekst.', false)];
        view(article(), article({ translations: [translation({ sections })] }));

        expect(screen.queryByRole('row', { name: /^Tekst/ })).not.toBeInTheDocument();
        expect(screen.getByText(text.noChanges)).toBeInTheDocument();
    });

    it('shows a moved hidden block as a change at its old and new place, without its content', () => {
        const [first, second, hidden] = translation().sections;
        view(article(), article({ translations: [translation({ sections: [hidden, first, second] })] }));

        const body = row('Tekst (norsk)');
        const marks = within(body).getAllByText(text.hiddenBlock);
        expect(marks.map(mark => mark.closest('del, ins')?.tagName)).toEqual(['INS', 'DEL']);
        expect(body).not.toHaveTextContent('Skjult tekst');
        expect(body).not.toHaveTextContent('Utkast');
    });

    it('shows a hidden block that stays in place as a muted line when the body changes', () => {
        const sections = [textBlock('a', 'Budsjett', 'RTX 4060 koster 3000 kr.\n\n## Ytelse\nHolder til 1080p.'), ...translation().sections.slice(1)];
        view(article(), article({ translations: [translation({ sections })] }));

        const mark = within(row('Tekst (norsk)')).getByText(text.hiddenBlock);
        expect(mark.closest('del, ins')).toBeNull();
        expect(mark.closest('.text-gray-500')).not.toBeNull();
    });

    it('shows the cover image before and after', () => {
        view(article({ coverImageId: null }), article({ coverImageId: 'cover-2' }));

        const cover = row('Forsidebilde');
        expect(within(cover).getByText(text.empty)).toBeInTheDocument();
        expect(within(cover).getByRole('img').getAttribute('src')).toContain('cover-2');
    });

    it('shows a plain line replaced by a heading without the line marks', () => {
        const sections = (body: string) => [textBlock('a', '', body)];
        view(
            article({ translations: [translation({ sections: sections('Gammel tekst her.') })] }),
            article({ translations: [translation({ sections: sections('## Ny overskrift') })] }),
        );

        const body = row('Tekst (norsk)');
        expect(body.textContent).not.toMatch(/[\uE000\uE001]/);
        expect(within(body).getByText('overskrift').tagName).toBe('INS');
        expect(within(body).getByText('overskrift').closest('strong')).not.toBeNull();
        expect(within(body).getByText('Gjort om til overskrift')).toBeInTheDocument();
    });

    it('shows a heading turned into plain text and back as a change', () => {
        const sections = (body: string) => [textBlock('a', '', body)];
        const heading = article({ translations: [translation({ sections: sections('## Ytelse\nHolder til 1080p.') })] });
        const plain = article({ translations: [translation({ sections: sections('Ytelse\nHolder til 1080p.') })] });

        const { unmount } = view(heading, plain);
        let body = row('Tekst (norsk)');
        expect(within(body).getByText('Ikke lenger overskrift')).toBeInTheDocument();
        expect(within(body).getByText('Ytelse').closest('strong')).toBeNull();
        expect(body.textContent).not.toMatch(/[\uE000\uE001]/);
        unmount();

        view(plain, heading);
        body = row('Tekst (norsk)');
        expect(within(body).getByText('Gjort om til overskrift')).toBeInTheDocument();
        expect(within(body).getByText('Ytelse').closest('strong')).not.toBeNull();
    });

    it('shows an image without alt text as Bilde', () => {
        const sections = (body: string) => [textBlock('a', '', body), imageBlock('b', '')];
        view(
            article({ translations: [translation({ sections: sections('Før.') })] }),
            article({ translations: [translation({ sections: sections('Etter.') })] }),
        );

        const body = row('Tekst (norsk)');
        expect(within(body).getByText('Bilde')).toBeInTheDocument();
        expect(body).not.toHaveTextContent('Bilde:');
    });

    it('renders in English', () => {
        const sections = [textBlock('a', 'Budsjett', 'Ny tekst.'), imageBlock('b', 'Skjermkort på et bord')];
        view(article(), article({ translations: [translation({ sections })] }), 'en');
        const body = screen.getByRole('row', { name: /^Text \(Norwegian\)/ });
        expect(within(body).getByText('Image: Skjermkort på et bord')).toBeInTheDocument();
    });
});
