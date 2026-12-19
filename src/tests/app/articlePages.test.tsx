import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { notFound, permanentRedirect, redirect } from 'next/navigation';
import ArticlePage, { generateMetadata } from '@/app/[locale]/articles/[slug]/page';
import ArticlesPage from '@/app/[locale]/articles/page';
import Navbar from '@/app/[locale]/navbar';
import Footer from '@/app/[locale]/footer';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { publicGet, publicGetOptional } from '@/lib/publicApi';
import type { Locale } from '@/i18n/config';
import type { CompanyInfo } from '@/lib/companyInfo';
import type { ArticleDetail, ArticleLookup, ArticleSection, ArticleSummary } from '@/services/articleService';

vi.mock('@/lib/publicApi', () => ({ publicGet: vi.fn(), publicGetOptional: vi.fn() }));
vi.mock('next/navigation', () => ({
    notFound: vi.fn(() => { throw new Error('NEXT_NOT_FOUND'); }),
    redirect: vi.fn((path: string) => { throw new Error(`NEXT_REDIRECT ${path}`); }),
    permanentRedirect: vi.fn((path: string) => { throw new Error(`NEXT_PERMANENT_REDIRECT ${path}`); }),
    usePathname: () => '/no',
}));
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }), signOut: vi.fn() }));
vi.mock('@sjolystinnovation/app-kit/branding', () => ({ useBranding: () => ({ logoUrl: null }) }));

const text = (id: string, heading: string, body: string): ArticleSection =>
    ({ id, type: 'text', visible: true, heading, body }) as ArticleSection;

const image = (id: string, imageId: string, alt: string): ArticleSection =>
    ({ id, type: 'image', visible: true, imageId, alt, caption: '', layout: 'standard', text: '' }) as ArticleSection;

const article = (overrides: Partial<ArticleDetail> = {}): ArticleDetail => ({
    id: 1,
    slug: 'pc-starter-ikke',
    locale: 'no',
    title: 'PC-en starter ikke',
    summary: 'Slik finner du feilen.',
    coverImageId: 'cover',
    sections: [text('s1', 'Sjekk strømmen', 'Er kabelen i?')],
    publishedAt: '2026-03-01T10:00:00Z',
    updatedAt: '2026-03-01T10:00:00Z',
    locales: ['no'],
    ...overrides,
});

const found = (detail: ArticleDetail): ArticleLookup => ({ status: 'found', slug: detail.slug, article: detail });

/** Answers the lookup, and measures every image except those in `missing`. */
function mockApi(lookup: ArticleLookup | null, missing: string[] = []) {
    vi.mocked(publicGet).mockResolvedValue(lookup);
    vi.mocked(publicGetOptional).mockImplementation(async (path: string) => {
        const ids = decodeURIComponent(path.split('ids=')[1] ?? '').split(',');
        return ids.filter(id => !missing.includes(id)).map(id => ({ id, width: 800, height: 600 }));
    });
}

const params = (locale = 'no', slug = 'pc-starter-ikke') => ({ params: Promise.resolve({ locale, slug }) });

beforeEach(() => {
    vi.mocked(publicGet).mockReset();
    vi.mocked(publicGetOptional).mockReset();
});

describe('article page', () => {
    it('renders the title, date, cover, summary and sections of a found article', async () => {
        mockApi(found(article()));
        render(await ArticlePage(params()));

        expect(screen.getByRole('heading', { level: 1, name: 'PC-en starter ikke' })).toBeInTheDocument();
        expect(screen.getByText(/Publisert/)).toHaveTextContent('1. mars 2026');
        expect(screen.queryByText(/Oppdatert/)).not.toBeInTheDocument();
        expect(screen.getByRole('img', { name: 'PC-en starter ikke' })).toHaveAttribute('src', expect.stringContaining('/content-images/cover'));
        expect(screen.getByText('Slik finner du feilen.')).toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 2, name: 'Sjekk strømmen' })).toBeInTheDocument();
        expect(vi.mocked(publicGet)).toHaveBeenCalledWith('/articles/pc-starter-ikke?locale=no', { tags: ['articles'] });
    });

    it('shows the updated date once it is more than a day after publishing', async () => {
        mockApi(found(article({ updatedAt: '2026-03-10T10:00:00Z' })));
        render(await ArticlePage(params()));

        expect(screen.getByText(/Oppdatert/)).toHaveTextContent('10. mars 2026');
    });

    it('ends with links to the builds and the contact page', async () => {
        mockApi(found(article()));
        render(await ArticlePage(params()));

        const cta = screen.getByText('Trenger du en PC? Se maskinene våre eller ta kontakt.').closest('aside')!;
        expect(within(cta).getByRole('link', { name: 'Datamaskiner' })).toHaveAttribute('href', '/no/builds');
        expect(within(cta).getByRole('link', { name: 'Kontakt' })).toHaveAttribute('href', '/no/contact');
    });

    it('skips an image section whose image is gone and renders the rest', async () => {
        mockApi(found(article({
            sections: [
                text('s1', 'Før', 'Første del'),
                image('s2', 'deleted', 'Slettet bilde'),
                image('s3', 'kept', 'Hovedkort'),
                text('s4', 'Etter', 'Siste del'),
            ],
        })), ['deleted']);
        render(await ArticlePage(params()));

        expect(screen.queryByRole('img', { name: 'Slettet bilde' })).not.toBeInTheDocument();
        expect(screen.getByRole('img', { name: 'Hovedkort' })).toHaveAttribute('width', '800');
        expect(screen.getByRole('heading', { name: 'Før' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Etter' })).toBeInTheDocument();
    });

    it('keeps the cover and every image when the sizes cannot be fetched', async () => {
        vi.mocked(publicGet).mockResolvedValue(found(article({
            sections: [image('s2', 'first', 'Første bilde'), image('s3', 'second', 'Andre bilde')],
        })));
        vi.mocked(publicGetOptional).mockResolvedValue(null);
        render(await ArticlePage(params()));

        for (const name of ['PC-en starter ikke', 'Første bilde', 'Andre bilde']) {
            expect(screen.getByRole('img', { name })).not.toHaveAttribute('width');
        }
    });

    it('drops a deleted cover from the page and from the structured data', async () => {
        mockApi(found(article()), ['cover']);
        const { container } = render(await ArticlePage(params()));

        expect(screen.queryByRole('img', { name: 'PC-en starter ikke' })).not.toBeInTheDocument();
        const json = container.querySelector('script[type="application/ld+json"]')?.textContent ?? '';
        expect(json).toContain('"@type":"Article"');
        expect(json).not.toContain('/content-images/cover');
    });

    it('sends a moved article to its current slug for good', async () => {
        mockApi({ status: 'moved', slug: 'ny-slug', article: null });

        await expect(ArticlePage(params('en', 'gammel'))).rejects.toThrow();
        expect(permanentRedirect).toHaveBeenCalledWith('/en/articles/ny-slug');
    });

    it('sends an article without this translation to the article list', async () => {
        mockApi({ status: 'otherLocale', slug: 'pc-starter-ikke', article: null });

        await expect(ArticlePage(params('en'))).rejects.toThrow();
        expect(redirect).toHaveBeenCalledWith('/en/articles');
        expect(permanentRedirect).not.toHaveBeenCalled();
    });

    it('is not found when there is no such article', async () => {
        mockApi(null);

        await expect(ArticlePage(params())).rejects.toThrow('NEXT_NOT_FOUND');
        expect(notFound).toHaveBeenCalled();
    });

    it('emits Article and breadcrumb structured data', async () => {
        mockApi(found(article()));
        const { container } = render(await ArticlePage(params()));

        const json = container.querySelector('script[type="application/ld+json"]')?.textContent ?? '';
        expect(json).toContain('"@type":"Article"');
        expect(json).toContain('"@type":"BreadcrumbList"');
    });
});

describe('article metadata', () => {
    it('lists hreflang only for the locales the article exists in, as an article with its cover', async () => {
        mockApi(found(article({ updatedAt: '2026-03-10T10:00:00Z' })));
        const meta = await generateMetadata(params());

        expect(meta.title).toBe('PC-en starter ikke');
        expect(meta.description).toBe('Slik finner du feilen.');
        expect(meta.alternates?.canonical).toBe('/no/articles/pc-starter-ikke');
        expect(meta.alternates?.languages).toEqual({
            no: '/no/articles/pc-starter-ikke',
            'x-default': '/no/articles/pc-starter-ikke',
        });
        expect(meta.openGraph).toMatchObject({
            type: 'article',
            publishedTime: '2026-03-01T10:00:00Z',
            modifiedTime: '2026-03-10T10:00:00Z',
            images: ['/content-images/cover'],
        });
    });

    it('is empty for an article that is not found here', async () => {
        mockApi({ status: 'moved', slug: 'ny-slug', article: null });

        expect(await generateMetadata(params())).toEqual({});
    });
});

const summary = (slug: string, title: string, publishedAt: string): ArticleSummary => ({
    id: slug.length,
    slug,
    title,
    summary: `Om ${title}`,
    coverImageId: null,
    publishedAt,
    updatedAt: publishedAt,
    published: true,
    locales: ['no'],
});

describe('articles list page', () => {
    it('lists the articles newest first, linking each one', async () => {
        vi.mocked(publicGet).mockResolvedValue([
            summary('eldre', 'Eldre artikkel', '2026-01-01T00:00:00Z'),
            summary('nyere', 'Nyere artikkel', '2026-04-01T00:00:00Z'),
        ]);
        render(await ArticlesPage({ params: Promise.resolve({ locale: 'no' }) }));

        expect(screen.getByRole('heading', { level: 1, name: 'Artikler' })).toBeInTheDocument();
        const titles = screen.getAllByRole('heading', { level: 2 }).map(heading => heading.textContent);
        expect(titles).toEqual(['Nyere artikkel', 'Eldre artikkel']);
        expect(screen.getByRole('link', { name: /Nyere artikkel/ })).toHaveAttribute('href', '/no/articles/nyere');
        expect(vi.mocked(publicGet)).toHaveBeenCalledWith('/articles?locale=no', { tags: ['articles'] });
    });

    it('says so when there are no articles', async () => {
        vi.mocked(publicGet).mockResolvedValue([]);
        render(await ArticlesPage({ params: Promise.resolve({ locale: 'en' }) }));

        expect(screen.getByText('No articles yet.')).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: 'Our articles are in Norwegian.' })).not.toBeInTheDocument();
    });

    it('points an empty English list at the Norwegian articles', async () => {
        vi.mocked(publicGet).mockImplementation(async (path: string) =>
            path.includes('locale=no') ? [summary('treg-pc', 'Treg PC', '2026-04-01T00:00:00Z')] : []);
        render(await ArticlesPage({ params: Promise.resolve({ locale: 'en' }) }));

        expect(screen.getByRole('link', { name: 'Our articles are in Norwegian.' })).toHaveAttribute('href', '/no/articles');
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

describe('navigation', () => {
    it.each([['no', 'Artikler'], ['en', 'Articles']] as [Locale, string][])('links the articles in %s from the navbar and the footer', (locale, label) => {
        render(
            <DictionaryProvider locale={locale}>
                <Navbar />
                <Footer company={company} />
            </DictionaryProvider>,
        );

        const links = screen.getAllByRole('link', { name: label });
        expect(links.length).toBeGreaterThanOrEqual(2);
        for (const link of links) expect(link).toHaveAttribute('href', `/${locale}/articles`);
    });
});
