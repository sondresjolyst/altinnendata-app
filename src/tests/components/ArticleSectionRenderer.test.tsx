import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import ArticleSectionRenderer from '@/components/ArticleSectionRenderer';
import type { ArticleSection } from '@/services/articleService';

const base = { id: 's1', visible: true };
const LAYOUTS = ['standard', 'left', 'right', 'full', 'overlay', 'overlayFull'] as const;

const image = (layout: (typeof LAYOUTS)[number]): ArticleSection =>
    ({ ...base, type: 'image', imageId: 'img', alt: `Bilde ${layout}`, caption: 'Bildetekst', layout, text: 'Tekst ved bildet' });

describe('ArticleSectionRenderer', () => {
    it('sets the article body at a reading size', () => {
        render(<ArticleSectionRenderer section={{ ...base, type: 'text', heading: 'Sjekk strømmen', body: 'Er kabelen i?' }} locale="no" />);

        const body = screen.getByText('Er kabelen i?').closest('div')!;
        expect(body).toHaveClass('text-base', 'leading-7');
        expect(body).not.toHaveClass('text-sm');
        expect(screen.getByRole('heading', { level: 2, name: 'Sjekk strømmen' })).toBeInTheDocument();
    });

    it.each(LAYOUTS)('keeps a %s image inside the article column', layout => {
        render(<ArticleSectionRenderer section={image(layout)} locale="no" imageDimensions={{ img: { width: 800, height: 600 } }} />);

        const img = screen.getByRole('img', { name: `Bilde ${layout}` });
        const section = img.closest('section')!;
        expect(section).toHaveClass('max-w-3xl', 'mx-auto', 'px-4', 'sm:px-6');
        expect(img).toHaveClass('rounded-2xl');
    });

    it.each(['left', 'right'] as const)('puts a %s image beside its text on wide screens and stacks it on phones', layout => {
        render(<ArticleSectionRenderer section={image(layout)} locale="no" />);

        const grid = screen.getByRole('img', { name: `Bilde ${layout}` }).parentElement!;
        expect(grid).toHaveClass('grid', 'sm:grid-cols-2');
        expect(grid).not.toHaveClass('grid-cols-2');
        expect(screen.getByText('Tekst ved bildet')).toBeInTheDocument();
    });

    it('keeps the caption under a standard image', () => {
        render(<ArticleSectionRenderer section={image('standard')} locale="no" imageDimensions={{ img: { width: 800, height: 600 } }} />);

        expect(screen.getByRole('img', { name: 'Bilde standard' })).toHaveAttribute('width', '800');
        expect(screen.getByText('Bildetekst').tagName).toBe('FIGCAPTION');
    });
});
