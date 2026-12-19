import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AxiosError } from 'axios';
import ArticleService, { type ArticleInput } from '@/services/articleService';
import { REVALIDATE_TARGETS, TARGET_PATHS } from '@/lib/cacheTags';

const mocks = vi.hoisted(() => ({
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    del: vi.fn(),
    revalidate: vi.fn(),
}));
vi.mock('axios', async importOriginal => {
    const actual = await importOriginal<typeof import('axios')>();
    return { ...actual, default: { ...actual.default, create: () => ({ get: mocks.get }) } };
});
vi.mock('@/services/axiosInstance', () => ({
    default: { get: mocks.get, post: mocks.post, put: mocks.put, delete: mocks.del },
}));
vi.mock('@/lib/cacheTags', async importOriginal => {
    const actual = await importOriginal<typeof import('@/lib/cacheTags')>();
    return { ...actual, revalidateTarget: mocks.revalidate };
});

const input: ArticleInput = { slug: null, published: false, coverImageId: null, translations: [] };

describe('REVALIDATE_TARGETS.articles', () => {
    it('lists the article pages and the sitemap', () => {
        const paths = TARGET_PATHS[REVALIDATE_TARGETS.articles];
        expect(paths).toContain('/no/articles');
        expect(paths).toContain('/en/articles/[slug]');
        expect(paths).toContain('/sitemap.xml');
    });
});

describe('ArticleService.lookup', () => {
    beforeEach(() => mocks.get.mockReset());

    it('returns the lookup on 200', async () => {
        mocks.get.mockResolvedValueOnce({ status: 200, data: { status: 'moved', slug: 'ny', article: null } });

        expect(await ArticleService.lookup('gammel', 'no')).toEqual({ status: 'moved', slug: 'ny', article: null });
    });

    it('encodes the slug in the path', async () => {
        mocks.get.mockResolvedValueOnce({ status: 200, data: {} });
        await ArticleService.lookup('a/b?c', 'no');

        expect(mocks.get).toHaveBeenCalledWith('/articles/a%2Fb%3Fc', expect.anything());
    });

    it('returns null on 404', async () => {
        mocks.get.mockResolvedValueOnce({ status: 404, data: null });

        expect(await ArticleService.lookup('borte', 'no')).toBeNull();
    });

    it('throws on 500', async () => {
        mocks.get.mockRejectedValueOnce(new AxiosError('Request failed', 'ERR_BAD_RESPONSE', undefined, undefined, { status: 500, data: {} } as never));

        await expect(ArticleService.lookup('x', 'no')).rejects.toThrow();
    });
});

describe('ArticleService list', () => {
    beforeEach(() => mocks.get.mockReset());

    it('lists published articles by locale', async () => {
        mocks.get.mockResolvedValueOnce({ data: [] });
        await ArticleService.list('en');

        expect(mocks.get).toHaveBeenCalledWith('/articles', { params: { locale: 'en' } });
    });

    it('lists every article for the admin', async () => {
        mocks.get.mockResolvedValueOnce({ data: [] });
        await ArticleService.listAll();

        expect(mocks.get).toHaveBeenCalledWith('/articles', { params: { locale: 'no', all: true } });
    });
});

describe('ArticleService writes', () => {
    beforeEach(() => {
        Object.values(mocks).forEach(mock => mock.mockReset());
    });

    it('revalidates after create', async () => {
        mocks.post.mockResolvedValueOnce({ data: { id: 1 } });

        expect(await ArticleService.create(input)).toEqual({ id: 1 });
        expect(mocks.post).toHaveBeenCalledWith('/articles', input);
        expect(mocks.revalidate).toHaveBeenCalledWith(REVALIDATE_TARGETS.articles);
    });

    it('revalidates after update', async () => {
        mocks.put.mockResolvedValueOnce({ data: { id: 2 } });
        await ArticleService.update(2, input);

        expect(mocks.put).toHaveBeenCalledWith('/articles/2', input);
        expect(mocks.revalidate).toHaveBeenCalledWith(REVALIDATE_TARGETS.articles);
    });

    it('revalidates after remove', async () => {
        mocks.del.mockResolvedValueOnce({});
        await ArticleService.remove(3);

        expect(mocks.del).toHaveBeenCalledWith('/articles/3');
        expect(mocks.revalidate).toHaveBeenCalledWith(REVALIDATE_TARGETS.articles);
    });

    it('does not revalidate when the write fails', async () => {
        mocks.post.mockRejectedValueOnce(new AxiosError('Request failed', 'ERR_BAD_RESPONSE', undefined, undefined, { status: 400, data: {} } as never));

        await expect(ArticleService.create(input)).rejects.toThrow();
        expect(mocks.revalidate).not.toHaveBeenCalled();
    });
});
