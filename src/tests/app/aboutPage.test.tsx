import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import AboutPage, { generateMetadata } from '@/app/[locale]/about/page';
import { publicGet, publicGetOptional } from '@/lib/publicApi';
import type { Section } from '@/types/content';

vi.mock('@/lib/publicApi', () => ({ publicGet: vi.fn(), publicGetOptional: vi.fn() }));
vi.mock('@/components/ContactForm', () => ({ default: () => <form aria-label="contact form" /> }));
// The FAQ section is an async server component, tested on its own.
vi.mock('@/components/FaqSection', () => ({
    default: ({ section }: { section: { itemIds: number[] } }) => <div data-testid="faq-section">{section.itemIds.length === 0 ? 'all' : section.itemIds.join(',')}</div>,
}));

const params = (locale: string) => ({ params: Promise.resolve({ locale }) });

beforeEach(() => {
    vi.mocked(publicGet).mockReset();
    vi.mocked(publicGetOptional).mockResolvedValue(null);
});

describe('about page', () => {
    it('reads the about sections with the about tag', async () => {
        vi.mocked(publicGet).mockResolvedValue([
            { id: 't1', type: 'text', visible: true, heading: 'Hvem vi er', body: 'Litt om oss.' },
        ] as Section[]);
        render(await AboutPage(params('no')));

        expect(publicGet).toHaveBeenCalledWith('/content/about?locale=no', { tags: ['about'] });
        expect(screen.getByRole('heading', { level: 2, name: 'Hvem vi er' })).toBeInTheDocument();
        // No hero, so the page title is the h1 for screen readers.
        expect(screen.getByRole('heading', { level: 1, name: 'Om oss' })).toHaveClass('sr-only');
    });

    it('leaves the h1 to the hero when the page has one', async () => {
        vi.mocked(publicGet).mockResolvedValue([
            { id: 'h1', type: 'hero', visible: true, heading: 'Velkommen', subheading: '', primaryLabel: '', primaryHref: '', secondaryLabel: '', secondaryHref: '', backgroundImageId: null },
        ] as Section[]);
        render(await AboutPage(params('no')));

        expect(screen.getAllByRole('heading', { level: 1 }).map(h => h.textContent)).toEqual(['Velkommen']);
    });

    it.each([
        ['no', 'Om oss', ['Om oss', 'Derfor velger kunder oss', 'Klar for en ny maskin?', 'Be om tilbud']],
        ['en', 'About us', ['About us', 'Why customers choose us', 'Ready for a new machine?', 'Ask for a quote']],
    ] as const)('shows the default page until the admin saves one (%s)', async (locale, title, headings) => {
        // The API answers 404 until it serves the about key, which publicGet gives as null.
        vi.mocked(publicGet).mockResolvedValue(null);
        render(await AboutPage(params(locale)));

        expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
        expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual(headings);
        expect(screen.getByTestId('faq-section')).toHaveTextContent('all');
        // The bio is a note to the owner, hidden until they write it.
        expect(screen.queryByText(/Skriv noen linjer|Write a few lines/)).not.toBeInTheDocument();
        expect(screen.queryByText(/Hvem står bak|Who is behind it/)).not.toBeInTheDocument();
    });

    it('shows the default page when no sections are saved', async () => {
        vi.mocked(publicGet).mockResolvedValue([]);
        render(await AboutPage(params('no')));

        expect(screen.getByRole('heading', { level: 2, name: 'Derfor velger kunder oss' })).toBeInTheDocument();
    });

    it('still shows an image section when its size cannot be fetched', async () => {
        vi.mocked(publicGet).mockResolvedValue([
            { id: 'i1', type: 'image', visible: true, imageId: 'photo', alt: 'Verkstedet', caption: '', layout: 'standard', text: '' },
        ] as Section[]);
        render(await AboutPage(params('no')));

        expect(publicGetOptional).toHaveBeenCalledWith('/content-images/dimensions?ids=photo', { tags: ['about'] });
        expect(screen.getByRole('img', { name: 'Verkstedet' })).not.toHaveAttribute('width');
    });

    it.each([
        ['no', 'Om oss'],
        ['en', 'About us'],
    ] as const)('titles the page and points the canonical at it (%s)', async (locale, title) => {
        const metadata = await generateMetadata(params(locale));

        expect(metadata.title).toBe(title);
        expect(metadata.alternates?.canonical).toBe(`/${locale}/about`);
        expect(metadata.alternates?.languages).toEqual({
            no: '/no/about',
            en: '/en/about',
            'x-default': '/no/about',
        });
    });
});
