import { describe, it, expect, vi, beforeEach } from 'vitest';
import FaqService, { anchorFrom, type FaqItemInput } from '@/services/faqService';
import { REVALIDATE_TARGETS, TARGET_PATHS } from '@/lib/cacheTags';

const mocks = vi.hoisted(() => ({
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    del: vi.fn(),
    revalidate: vi.fn(),
}));
vi.mock('@/services/axiosInstance', () => ({
    default: { get: mocks.get, post: mocks.post, put: mocks.put, delete: mocks.del },
}));
vi.mock('@/lib/cacheTags', async importOriginal => {
    const actual = await importOriginal<typeof import('@/lib/cacheTags')>();
    return { ...actual, revalidateTarget: mocks.revalidate };
});

const input: FaqItemInput = {
    anchor: 'nesten-ny',
    isPublished: true,
    translations: [{ locale: 'no', question: 'Hva?', answer: 'Dette.' }],
};

beforeEach(() => Object.values(mocks).forEach(fn => fn.mockReset()));

describe('REVALIDATE_TARGETS.faq', () => {
    it('lists the FAQ page in both languages and the sitemap', () => {
        const paths = TARGET_PATHS[REVALIDATE_TARGETS.faq];
        expect(paths).toContain('/no/faq');
        expect(paths).toContain('/en/faq');
        expect(paths).toContain('/sitemap.xml');
    });

    it('lists the build pages, which link to the FAQ', () => {
        expect(TARGET_PATHS[REVALIDATE_TARGETS.faq]).toContain('/no/builds/[slug]');
    });
});

describe('FaqService', () => {
    it('lists every item for the admin', async () => {
        mocks.get.mockResolvedValueOnce({ data: [] });
        expect(await FaqService.listAll()).toEqual([]);
        expect(mocks.get).toHaveBeenCalledWith('/faq/admin');
    });

    it('creates an item and clears the FAQ pages', async () => {
        mocks.post.mockResolvedValueOnce({ data: { id: 3 } });
        expect(await FaqService.create(input)).toEqual({ id: 3 });
        expect(mocks.post).toHaveBeenCalledWith('/faq', input);
        expect(mocks.revalidate).toHaveBeenCalledWith('faq');
    });

    it('updates an item and clears the FAQ pages', async () => {
        mocks.put.mockResolvedValueOnce({ data: { id: 3 } });
        await FaqService.update(3, input);
        expect(mocks.put).toHaveBeenCalledWith('/faq/3', input);
        expect(mocks.revalidate).toHaveBeenCalledWith('faq');
    });

    it('deletes an item and clears the FAQ pages', async () => {
        mocks.del.mockResolvedValueOnce({ data: null });
        await FaqService.remove(3);
        expect(mocks.del).toHaveBeenCalledWith('/faq/3');
        expect(mocks.revalidate).toHaveBeenCalledWith('faq');
    });

    it('sends the new order as a list of ids', async () => {
        mocks.put.mockResolvedValueOnce({ data: null });
        await FaqService.reorder([2, 1, 3]);
        expect(mocks.put).toHaveBeenCalledWith('/faq/order', { ids: [2, 1, 3] });
        expect(mocks.revalidate).toHaveBeenCalledWith('faq');
    });

    it('does not clear the pages when the save fails', async () => {
        mocks.post.mockRejectedValueOnce(new Error('offline'));
        await expect(FaqService.create(input)).rejects.toThrow();
        expect(mocks.revalidate).not.toHaveBeenCalled();
    });
});

describe('anchorFrom', () => {
    it.each([
        ['Hva betyr «Nesten Ny»?', 'hva-betyr-nesten-ny'],
        ['Får jeg garanti på brukte deler?', 'far-jeg-garanti-pa-brukte-deler'],
        ['Kan jeg hente PC-en selv?', 'kan-jeg-hente-pc-en-selv'],
        ['Ærlig talt, øl og blåbær', 'aerlig-talt-ol-og-blabaer'],
        ['  ?? ', ''],
        ['- Hei -', 'hei'],
        ['«Nesten Ny»', 'nesten-ny'],
    ])('makes %s into %s', (question, anchor) => {
        expect(anchorFrom(question)).toBe(anchor);
    });

    it('keeps to the length limit without a trailing hyphen', () => {
        expect(anchorFrom('aaaa bbbb', 5)).toBe('aaaa');
    });
});
