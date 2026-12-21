import { describe, it, expect, vi, beforeEach } from 'vitest';
import SuggestionService from '@/services/suggestionService';
import { REVALIDATE_TARGETS } from '@/lib/cacheTags';

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), revalidate: vi.fn() }));
vi.mock('@/services/axiosInstance', () => ({ default: { get: mocks.get, post: mocks.post } }));
vi.mock('@/lib/cacheTags', async importOriginal => {
    const actual = await importOriginal<typeof import('@/lib/cacheTags')>();
    return { ...actual, revalidateTarget: mocks.revalidate };
});

beforeEach(() => Object.values(mocks).forEach(fn => fn.mockReset()));

describe('SuggestionService', () => {
    it('lists by status and type on the shared route', async () => {
        mocks.get.mockResolvedValue({ data: [] });
        await SuggestionService.list('pending', 'article');
        expect(mocks.get).toHaveBeenCalledWith('/admin/suggestions', { params: { status: 'pending', type: 'article' } });

        await SuggestionService.list();
        expect(mocks.get).toHaveBeenLastCalledWith('/admin/suggestions', { params: {} });
    });

    it('reads the shared count', async () => {
        mocks.get.mockResolvedValue({ data: { pending: 3 } });
        expect(await SuggestionService.count()).toBe(3);
        expect(mocks.get).toHaveBeenCalledWith('/admin/suggestions/count');
    });

    it.each([
        ['build', REVALIDATE_TARGETS.builds],
        ['article', REVALIDATE_TARGETS.articles],
        ['faq', REVALIDATE_TARGETS.faq],
    ])('clears the pages of the item after approving a %s suggestion', async (entityType, target) => {
        mocks.post.mockResolvedValue({ data: { id: 5, entityType, status: 'approved' } });
        await SuggestionService.approve(5);
        expect(mocks.post).toHaveBeenCalledWith('/admin/suggestions/5/approve');
        expect(mocks.revalidate).toHaveBeenCalledWith(target);
    });

    it('clears no pages for a kind of item it does not know', async () => {
        mocks.post.mockResolvedValue({ data: { id: 6, entityType: 'video', status: 'approved' } });
        await SuggestionService.approve(6);
        expect(mocks.revalidate).not.toHaveBeenCalled();
    });
});
