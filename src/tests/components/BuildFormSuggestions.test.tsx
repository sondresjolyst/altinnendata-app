import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import BuildForm from '@/app/[locale]/(protected)/admin/builds/BuildForm';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { getDictionary } from '@/i18n/dictionaries';
import type { BuildAdmin } from '@/services/buildService';
import type { BuildSuggestion } from '@/services/buildSuggestionService';
import { resetTestMocks } from '@sjolystinnovation/app-kit/testing';

const dict = getDictionary('no');
const text = dict.admin.suggestions;

const suggestions = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('next-auth/react', async () => (await import('@sjolystinnovation/app-kit/testing')).nextAuthMock());
vi.mock('sonner', async () => (await import('@sjolystinnovation/app-kit/testing')).toastMock());
vi.mock('@/services/buildClassService', () => ({ default: { list: async () => [] } }));
vi.mock('@/services/componentConditionService', () => ({ default: { list: async () => [] } }));
vi.mock('@/services/componentService', () => ({ default: { getTree: async () => [] } }));
vi.mock('@/services/buildSuggestionService', () => ({ default: suggestions }));

const existing: BuildAdmin = {
    id: 7,
    slug: 'ryzen',
    category: null,
    availability: 'Available',
    buildClass: null,
    priceNok: 12000,
    builtOn: null,
    soldOn: null,
    coverImageId: null,
    finnUrl: null,
    published: true,
    sortOrder: 0,
    translations: [{ locale: 'no', title: 'Ryzen-maskin', summary: null, description: null }],
    components: [],
    imageIds: [],
    createdAt: '2026-10-01T10:00:00Z',
    updatedAt: '2026-10-18T10:05:00Z',
    conditions: [],
    allPartsHaveCondition: true,
};

const pending = (id: number, buildId: number, clientName = 'Claude'): BuildSuggestion => ({
    id,
    buildId,
    buildTitle: 'Ryzen-maskin',
    buildSlug: 'ryzen',
    clientName,
    reason: 'Ny pris',
    status: 'pending',
    createdAt: '2026-12-20T10:00:00Z',
    baseUpdatedAt: '2026-10-18T10:05:00Z',
    decidedAt: null,
    outdatedReason: null,
});

const view = (build: BuildAdmin | null) =>
    render(<DictionaryProvider locale="no"><BuildForm build={build} onSaved={vi.fn()} onCancel={vi.fn()} /></DictionaryProvider>);

describe('the suggestion notice in the build editor', () => {
    beforeEach(() => {
        resetTestMocks();
        suggestions.list.mockReset();
    });

    it('says how many suggestions wait for this computer and links to them', async () => {
        suggestions.list.mockResolvedValue([pending(4, 7), pending(5, 9)]);
        view(existing);

        expect(await screen.findByText('Claude har 1 forslag til denne datamaskinen.')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: text.noticeLinkOne })).toHaveAttribute('href', '/no/admin/suggestions#suggestion-4');
        expect(suggestions.list).toHaveBeenCalledTimes(1);
        expect(suggestions.list).toHaveBeenCalledWith('pending');
    });

    it('names the app that made them and counts them', async () => {
        suggestions.list.mockResolvedValue([pending(4, 7, 'Kodeassistent'), pending(5, 7, 'Kodeassistent')]);
        view(existing);

        expect(await screen.findByText('Kodeassistent har 2 forslag til denne datamaskinen.')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: text.noticeLinkMany })).toHaveAttribute('href', '/no/admin/suggestions#suggestion-4');
    });

    it('shows nothing without suggestions for this computer, or for a new one', async () => {
        suggestions.list.mockResolvedValue([pending(5, 9)]);
        const { unmount } = view(existing);
        await waitFor(() => expect(suggestions.list).toHaveBeenCalled());
        expect(screen.queryByText(/forslag til denne datamaskinen/)).not.toBeInTheDocument();
        unmount();

        suggestions.list.mockClear();
        view(null);
        expect(suggestions.list).not.toHaveBeenCalled();
    });
});
