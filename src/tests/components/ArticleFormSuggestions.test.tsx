import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import ArticleForm from '@/app/[locale]/(protected)/admin/articles/ArticleForm';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { getDictionary } from '@/i18n/dictionaries';
import type { ArticleAdmin } from '@/services/articleService';
import type { Suggestion } from '@/services/suggestionService';
import { makeSession, resetTestMocks, setSession } from '@sjolystinnovation/app-kit/testing';

const text = getDictionary('no').admin.suggestions;

const suggestions = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('next-auth/react', async () => (await import('@sjolystinnovation/app-kit/testing')).nextAuthMock());
vi.mock('sonner', async () => (await import('@sjolystinnovation/app-kit/testing')).toastMock());
vi.mock('@/services/articleService', () => ({ default: { create: vi.fn(), update: vi.fn(), remove: vi.fn() } }));
vi.mock('@/services/imageService', () => ({ default: { upload: vi.fn() }, fetchImageDimensions: async () => null }));
vi.mock('@/services/suggestionService', () => ({ default: suggestions }));

const existing: ArticleAdmin = {
    id: 12,
    slug: 'skjermkort',
    published: true,
    publishedAt: '2026-11-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    coverImageId: null,
    translations: [{ locale: 'no', title: 'Skjermkort', summary: 'Kort', sections: [] }],
};

const pending = (id: number, entityId: number, clientName = 'Claude'): Suggestion => ({
    id,
    entityType: 'article',
    entityId,
    title: 'Skjermkort',
    slugOrAnchor: 'skjermkort',
    clientName,
    reason: 'Nye priser',
    status: 'pending',
    createdAt: '2026-12-20T10:00:00Z',
    decidedAt: null,
    outdatedReason: null,
});

const view = (article: ArticleAdmin | null) =>
    render(<DictionaryProvider locale="no"><ArticleForm article={article} onSaved={vi.fn()} onClose={vi.fn()} onDeleted={vi.fn()} /></DictionaryProvider>);

describe('the suggestion notice in the article editor', () => {
    beforeEach(() => {
        window.localStorage.clear();
        resetTestMocks();
        setSession(makeSession({ user: { id: 'user-1', name: 'admin', email: 'a@b.no', roles: ['Admin'] }, accessToken: 't' }));
        suggestions.list.mockReset();
    });

    it('says how many suggestions wait for this article and links to them, from one request', async () => {
        suggestions.list.mockResolvedValue([pending(4, 12), pending(5, 12), pending(6, 9)]);
        view(existing);

        expect(await screen.findByText('Claude har 2 forslag til denne artikkelen.')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: text.noticeLinkMany })).toHaveAttribute('href', '/no/admin/suggestions#suggestion-4');
        expect(suggestions.list).toHaveBeenCalledTimes(1);
        expect(suggestions.list).toHaveBeenCalledWith('pending', 'article');
    });

    it('shows nothing for a new article', () => {
        view(null);
        expect(suggestions.list).not.toHaveBeenCalled();
    });

    it('shows nothing without suggestions for this article', async () => {
        suggestions.list.mockResolvedValue([pending(6, 9)]);
        view(existing);
        await waitFor(() => expect(suggestions.list).toHaveBeenCalled());
        expect(screen.queryByText(/forslag til denne artikkelen/)).not.toBeInTheDocument();
    });
});
