import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { resetTestMocks, toastSpies } from '@sjolystinnovation/app-kit/testing';
import AdminArticlesPage from '@/app/[locale]/(protected)/admin/articles/page';
import AdminOverview from '@/app/[locale]/(protected)/admin/page';
import AdminLayout from '@/app/[locale]/(protected)/admin/layout';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { getDictionary } from '@/i18n/dictionaries';
import type { ArticleAdmin, ArticleSummary } from '@/services/articleService';

const dict = getDictionary('no');
const text = dict.admin.articlesForm;

const articles = vi.hoisted(() => ({ listAll: vi.fn(), getForEdit: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() }));
const admin = vi.hoisted(() => ({ getStats: vi.fn() }));
const shell = vi.hoisted(() => ({ tabs: [] as { href: string; label: string }[] }));

vi.mock('next-auth/react', async () => (await import('@sjolystinnovation/app-kit/testing')).nextAuthMock());
vi.mock('sonner', async () => (await import('@sjolystinnovation/app-kit/testing')).toastMock());
vi.mock('next/navigation', async () => (await import('@sjolystinnovation/app-kit/testing')).nextNavigationMock());
vi.mock('@/services/articleService', () => ({ default: articles }));
vi.mock('@/services/adminService', () => ({ default: admin }));
vi.mock('@/services/enquiryService', () => ({ default: { count: async () => 0 } }));
vi.mock('@/services/imageService', () => ({ default: { upload: vi.fn() }, fetchImageDimensions: async () => null }));
vi.mock('@/lib/articleTranslation', () => ({ translateArticle: vi.fn() }));
vi.mock('@sjolystinnovation/app-kit/admin', async importOriginal => ({
    ...(await importOriginal<object>()),
    AdminShell: ({ tabs }: { tabs: { href: string; label: string }[] }) => {
        shell.tabs = tabs;
        return null;
    },
}));

const summary = (overrides: Partial<ArticleSummary>): ArticleSummary => ({
    id: 1,
    slug: 'treg-pc',
    title: 'Treg PC',
    summary: '',
    coverImageId: null,
    publishedAt: null,
    updatedAt: '2026-12-18T10:00:00Z',
    published: false,
    locales: ['no'],
    ...overrides,
});

const full: ArticleAdmin = {
    id: 2,
    slug: 'bla-skjerm',
    published: true,
    publishedAt: '2026-12-18T10:00:00Z',
    updatedAt: '2026-12-18T10:00:00Z',
    coverImageId: 'c',
    translations: [{ locale: 'no', title: 'Blå skjerm', summary: 'S', sections: [] }],
};

const withLocale = (node: React.ReactNode) => <DictionaryProvider locale="no">{node}</DictionaryProvider>;

describe('the admin articles page', () => {
    beforeEach(() => {
        resetTestMocks();
        Object.values(articles).forEach(fn => fn.mockReset());
        admin.getStats.mockReset();
        articles.listAll.mockResolvedValue([summary({}), summary({ id: 2, slug: 'bla-skjerm', title: 'Blå skjerm', published: true })]);
    });

    it('lists every article and marks the drafts', async () => {
        render(withLocale(<AdminArticlesPage />));
        const draft = (await screen.findByText('Treg PC')).closest('li')!;
        expect(within(draft).getByText(dict.admin.draftTag)).toBeInTheDocument();
        expect(within(draft).getByText(/\/treg-pc/)).toBeInTheDocument();
        const live = screen.getByText('Blå skjerm').closest('li')!;
        expect(within(live).queryByText(dict.admin.draftTag)).not.toBeInTheDocument();
    });

    it('leaves the heading to the admin shell', async () => {
        render(withLocale(<AdminArticlesPage />));
        await screen.findByText('Treg PC');
        expect(screen.queryByRole('heading', { name: dict.admin.articles })).not.toBeInTheDocument();
    });

    it('opens an article for editing', async () => {
        articles.getForEdit.mockResolvedValue(full);
        render(withLocale(<AdminArticlesPage />));
        const row = (await screen.findByText('Blå skjerm')).closest('li')!;
        fireEvent.click(within(row).getByTitle(dict.common.edit));

        expect(await screen.findByDisplayValue('Blå skjerm')).toBeInTheDocument();
        expect(articles.getForEdit).toHaveBeenCalledWith(2);
    });

    it('opens an empty form for a new article', async () => {
        render(withLocale(<AdminArticlesPage />));
        fireEvent.click(await screen.findByRole('button', { name: text.newArticle }));
        expect(screen.getByLabelText(text.title)).toHaveValue('');
    });

    it('has a tab after the builds', () => {
        render(withLocale(<AdminLayout>{null}</AdminLayout>));
        const labels = shell.tabs.map(tab => tab.label);
        expect(labels.indexOf(dict.admin.articles)).toBe(labels.indexOf(dict.admin.builds) + 1);
        expect(shell.tabs.find(tab => tab.label === dict.admin.articles)?.href).toBe('/no/admin/articles');
    });

    it('has a card on the overview with the number of articles', async () => {
        admin.getStats.mockResolvedValue({ articles: 4 });
        render(withLocale(<AdminOverview />));
        const link = screen.getByRole('link', { name: new RegExp(dict.admin.articles) });
        expect(link).toHaveAttribute('href', '/no/admin/articles');
        expect(within(link).getByText(text.card)).toBeInTheDocument();
        expect(await within(link).findByText(text.cardCount.replace('{n}', '4'))).toBeInTheDocument();
    });
});

describe('the admin articles page opened from the recent changes page', () => {
    beforeEach(() => {
        resetTestMocks();
        Object.values(articles).forEach(fn => fn.mockReset());
        articles.listAll.mockResolvedValue([]);
    });

    it('opens the edit view of the article named in the address and clears the parameter', async () => {
        window.history.pushState({}, '', '/no/admin/articles?edit=2&x=1');
        articles.getForEdit.mockResolvedValue(full);
        try {
            render(withLocale(<AdminArticlesPage />));
            expect(await screen.findByLabelText(text.title)).toHaveValue('Blå skjerm');
            expect(articles.getForEdit).toHaveBeenCalledWith(2);
            expect(window.location.search).toBe('?x=1');
        } finally {
            window.history.pushState({}, '', '/');
        }
    });

    it('says the item is gone when the article named in the address cannot be loaded', async () => {
        window.history.pushState({}, '', '/no/admin/articles?edit=9');
        articles.getForEdit.mockRejectedValue(new Error('Not found'));
        try {
            render(withLocale(<AdminArticlesPage />));
            await waitFor(() => expect(toastSpies.error).toHaveBeenCalledWith(dict.admin.versions.itemGone));
        } finally {
            window.history.pushState({}, '', '/');
        }
    });

    it('ignores a value that is not a number', async () => {
        window.history.pushState({}, '', '/no/admin/articles?edit=abc');
        try {
            render(withLocale(<AdminArticlesPage />));
            await waitFor(() => expect(articles.listAll).toHaveBeenCalled());
            expect(articles.getForEdit).not.toHaveBeenCalled();
            expect(window.location.search).toBe('');
        } finally {
            window.history.pushState({}, '', '/');
        }
    });
});
