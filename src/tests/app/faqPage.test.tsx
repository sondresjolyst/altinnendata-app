import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import FaqPage, { generateMetadata } from '@/app/[locale]/faq/page';
import Navbar from '@/app/[locale]/navbar';
import Footer from '@/app/[locale]/footer';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { publicGet } from '@/lib/publicApi';
import { COMPANY } from '@/lib/company';
import type { Locale } from '@/i18n/config';
import type { CompanyInfo } from '@/lib/companyInfo';
import type { FaqItem } from '@/services/faqService';

vi.mock('@/lib/publicApi', () => ({ publicGet: vi.fn(), publicGetOptional: vi.fn() }));
vi.mock('next/navigation', () => ({
    notFound: vi.fn(() => { throw new Error('NEXT_NOT_FOUND'); }),
    usePathname: () => '/no',
}));
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }), signOut: vi.fn() }));
vi.mock('@sjolystinnovation/app-kit/branding', () => ({ useBranding: () => ({ logoUrl: null }) }));

const items: FaqItem[] = [
    { id: 1, anchor: 'nesten-ny', question: 'Hva betyr «Nesten Ny»?', answer: 'Første avsnitt.\n\nAndre avsnitt.' },
    { id: 2, anchor: 'garanti', question: 'Får jeg garanti?', answer: 'Ja.' },
];

/** Answers each locale with its own list. */
function mockFaq(byLocale: Partial<Record<Locale, FaqItem[]>>) {
    vi.mocked(publicGet).mockImplementation(async (path: string) => {
        const locale = /locale=(\w+)/.exec(path)?.[1] as Locale;
        return byLocale[locale] ?? [];
    });
}

const params = (locale = 'no') => ({ params: Promise.resolve({ locale }) });

beforeEach(() => vi.mocked(publicGet).mockReset());

describe('FAQ page', () => {
    it('shows each item as a section with its anchor, the question as a heading and the answer in paragraphs', async () => {
        mockFaq({ no: items });
        const { container } = render(await FaqPage(params()));

        expect(screen.getByRole('heading', { level: 1, name: 'Spørsmål og svar' })).toBeInTheDocument();
        const section = container.querySelector('section#nesten-ny')!;
        expect(section).not.toBeNull();
        expect(section.className).toMatch(/scroll-mt-/);
        expect(section.querySelector('h2')).toHaveTextContent('Hva betyr «Nesten Ny»?');
        expect([...section.querySelectorAll('p')].map(p => p.textContent)).toEqual(['Første avsnitt.', 'Andre avsnitt.']);
        expect(container.querySelector('section#garanti h2')).toHaveTextContent('Får jeg garanti?');
        expect(vi.mocked(publicGet)).toHaveBeenCalledWith('/faq?locale=no', { tags: ['faq'] });
    });

    it('keeps the order the API gives', async () => {
        mockFaq({ no: [items[1], items[0]] });
        render(await FaqPage(params()));

        expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual(['Får jeg garanti?', 'Hva betyr «Nesten Ny»?']);
    });

    it('shows the English heading on the English page', async () => {
        mockFaq({ en: [{ id: 1, anchor: 'nesten-ny', question: 'What does "Nesten Ny" mean?', answer: 'A mix.' }] });
        render(await FaqPage(params('en')));

        expect(screen.getByRole('heading', { level: 1, name: 'Questions and answers' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 2, name: 'What does "Nesten Ny" mean?' })).toBeInTheDocument();
    });

    it('says so when there are no questions', async () => {
        mockFaq({});
        const { container } = render(await FaqPage(params()));

        expect(screen.getByText('Ingen spørsmål ennå.')).toBeInTheDocument();
        expect(container.querySelector('script[type="application/ld+json"]')?.textContent).not.toContain('FAQPage');
    });

    it('describes the questions for search engines', async () => {
        mockFaq({ no: items });
        const { container } = render(await FaqPage(params()));
        const json = container.querySelector('script[type="application/ld+json"]')?.textContent ?? '';
        const graph = JSON.parse(json)['@graph'] as { '@type': string; mainEntity?: unknown[] }[];
        const faq = graph.find(node => node['@type'] === 'FAQPage');

        expect(faq?.mainEntity).toEqual([
            {
                '@type': 'Question',
                name: 'Hva betyr «Nesten Ny»?',
                url: `${COMPANY.url}/no/faq#nesten-ny`,
                acceptedAnswer: { '@type': 'Answer', text: 'Første avsnitt.\n\nAndre avsnitt.' },
            },
            {
                '@type': 'Question',
                name: 'Får jeg garanti?',
                url: `${COMPANY.url}/no/faq#garanti`,
                acceptedAnswer: { '@type': 'Answer', text: 'Ja.' },
            },
        ]);
    });

    it('rejects an unknown locale', async () => {
        await expect(FaqPage(params('de'))).rejects.toThrow('NEXT_NOT_FOUND');
    });

    it('offers only the languages that have questions as alternates', async () => {
        mockFaq({ no: items });
        const meta = await generateMetadata(params());

        expect(meta.title).toEqual(expect.stringContaining('Spørsmål og svar'));
        expect(meta.alternates?.canonical).toBe('/no/faq');
        expect(meta.alternates?.languages).toEqual({ no: '/no/faq', 'x-default': '/no/faq' });
        expect(meta.robots).not.toEqual(expect.objectContaining({ index: false }));
    });

    it('keeps a language without questions out of search results and names only itself', async () => {
        mockFaq({ no: items });
        const meta = await generateMetadata(params('en'));

        expect(meta.robots).toEqual({ index: false, follow: true });
        expect(meta.alternates?.canonical).toBe('/en/faq');
        expect(meta.alternates?.languages).toEqual({ en: '/en/faq' });
    });

    it('indexes both languages when both have questions', async () => {
        mockFaq({ no: items, en: items });
        const meta = await generateMetadata(params('en'));

        expect(meta.robots).not.toEqual(expect.objectContaining({ index: false }));
        expect(meta.alternates?.languages).toEqual({ no: '/no/faq', en: '/en/faq', 'x-default': '/no/faq' });
    });
});

const company: CompanyInfo = {
    name: 'Altinnendata',
    legalName: 'ALTINNENDATA AS',
    orgNumber: '',
    vatRegistered: false,
    address: '',
    streetAddress: '',
    postalCode: '',
    addressLocality: '',
    addressRegion: '',
    email: '',
    phone: '',
};

describe('FAQ navigation', () => {
    it.each([['no', 'Spørsmål og svar'], ['en', 'FAQ']] as [Locale, string][])('links the FAQ in %s from the navbar and the footer, after the articles', (locale, label) => {
        render(
            <DictionaryProvider locale={locale}>
                <Navbar />
                <Footer company={company} />
            </DictionaryProvider>,
        );

        const links = screen.getAllByRole('link', { name: label });
        expect(links.length).toBeGreaterThanOrEqual(2);
        for (const link of links) {
            expect(link).toHaveAttribute('href', `/${locale}/faq`);
            const before = link.previousElementSibling;
            expect(before).toHaveAttribute('href', `/${locale}/articles`);
        }
    });
});
