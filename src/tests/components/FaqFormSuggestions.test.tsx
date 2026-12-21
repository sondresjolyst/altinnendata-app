import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import FaqForm from '@/app/[locale]/(protected)/admin/faq/FaqForm';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { getDictionary } from '@/i18n/dictionaries';
import type { FaqItemAdmin } from '@/services/faqService';
import type { Suggestion } from '@/services/suggestionService';
import { resetTestMocks } from '@sjolystinnovation/app-kit/testing';

const text = getDictionary('no').admin.suggestions;

const suggestions = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('next-auth/react', async () => (await import('@sjolystinnovation/app-kit/testing')).nextAuthMock());
vi.mock('sonner', async () => (await import('@sjolystinnovation/app-kit/testing')).toastMock());
vi.mock('@/services/faqService', async importOriginal => ({ ...(await importOriginal<object>()), default: { create: vi.fn(), update: vi.fn(), remove: vi.fn() } }));
vi.mock('@/services/suggestionService', () => ({ default: suggestions }));

const existing: FaqItemAdmin = {
    id: 4,
    anchor: 'garanti',
    sortOrder: 0,
    isPublished: true,
    createdAt: '2026-11-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    translations: [{ locale: 'no', question: 'Hvor lang garanti får jeg?', answer: '6 måneder.' }],
};

const pending = (id: number, entityId: number, clientName = 'Claude'): Suggestion => ({
    id,
    entityType: 'faq',
    entityId,
    title: 'Hvor lang garanti får jeg?',
    slugOrAnchor: 'garanti',
    clientName,
    reason: 'Reklamasjonsrett mangler',
    status: 'pending',
    createdAt: '2026-12-20T10:00:00Z',
    decidedAt: null,
    outdatedReason: null,
});

const view = (item: FaqItemAdmin | null) =>
    render(<DictionaryProvider locale="no"><FaqForm item={item} takenAnchors={[]} onSaved={vi.fn()} onClose={vi.fn()} onDeleted={vi.fn()} /></DictionaryProvider>);

describe('the suggestion notice in the FAQ editor', () => {
    beforeEach(() => {
        resetTestMocks();
        suggestions.list.mockReset();
    });

    it('says how many suggestions wait for this question and links to them, from one request', async () => {
        suggestions.list.mockResolvedValue([pending(8, 4), pending(9, 5)]);
        view(existing);

        expect(await screen.findByText('Claude har 1 forslag til dette spørsmålet.')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: text.noticeLinkOne })).toHaveAttribute('href', '/no/admin/suggestions#suggestion-8');
        expect(suggestions.list).toHaveBeenCalledTimes(1);
        expect(suggestions.list).toHaveBeenCalledWith('pending', 'faq');
    });

    it('shows nothing for a new question', () => {
        view(null);
        expect(suggestions.list).not.toHaveBeenCalled();
    });
});
