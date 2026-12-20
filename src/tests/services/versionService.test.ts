import { describe, it, expect, vi, beforeEach } from 'vitest';
import VersionService from '@/services/versionService';
import { REVALIDATE_TARGETS } from '@/lib/cacheTags';

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), revalidate: vi.fn() }));
vi.mock('@/services/axiosInstance', () => ({ default: { get: mocks.get, post: mocks.post } }));
vi.mock('@/lib/cacheTags', async importOriginal => {
    const actual = await importOriginal<typeof import('@/lib/cacheTags')>();
    return { ...actual, revalidateTarget: mocks.revalidate };
});

beforeEach(() => Object.values(mocks).forEach(fn => fn.mockReset()));

describe('VersionService', () => {
    it('lists and reads versions on the article and FAQ routes', async () => {
        mocks.get.mockResolvedValue({ data: [] });
        await VersionService.list('article', 7);
        await VersionService.get('faq', 3, 2);
        expect(mocks.get).toHaveBeenNthCalledWith(1, '/articles/7/versions');
        expect(mocks.get).toHaveBeenNthCalledWith(2, '/faq/3/versions/2');
    });

    it('asks for the recent changes with a take of 50', async () => {
        mocks.get.mockResolvedValue({ data: [] });
        await VersionService.changes();
        expect(mocks.get).toHaveBeenCalledWith('/content-changes', { params: { entityType: undefined, take: 50 } });
    });

    it('restores an article, gives the item and clears the article pages', async () => {
        mocks.post.mockResolvedValue({ data: { id: 7 } });
        expect(await VersionService.restore('article', 7, 4)).toEqual({ id: 7 });
        expect(mocks.post).toHaveBeenCalledWith('/articles/7/versions/4/restore');
        expect(mocks.revalidate).toHaveBeenCalledWith(REVALIDATE_TARGETS.articles);
    });

    it('sends the updatedAt the form holds with a build restore', async () => {
        mocks.post.mockResolvedValue({ data: { id: 7 } });
        await VersionService.restore('build', 7, 2, '2026-12-01T10:00:00.123Z');
        expect(mocks.post).toHaveBeenCalledWith('/builds/7/versions/2/restore', null, { params: { updatedAt: '2026-12-01T10:00:00.123Z' } });
    });

    it('clears the FAQ pages after a FAQ restore, and not after a failed one', async () => {
        mocks.post.mockResolvedValueOnce({ data: { id: 3 } });
        await VersionService.restore('faq', 3, 1);
        expect(mocks.revalidate).toHaveBeenCalledWith(REVALIDATE_TARGETS.faq);

        mocks.revalidate.mockReset();
        mocks.post.mockRejectedValueOnce(new Error('no'));
        await expect(VersionService.restore('faq', 3, 1)).rejects.toThrow();
        expect(mocks.revalidate).not.toHaveBeenCalled();
    });
});
