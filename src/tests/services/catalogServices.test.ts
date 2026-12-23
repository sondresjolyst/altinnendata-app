import { describe, it, expect, vi, beforeEach } from 'vitest';
import BuildClassService from '@/services/buildClassService';
import ComponentConditionService from '@/services/componentConditionService';
import ComponentService from '@/services/componentService';
import ImageService from '@/services/imageService';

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

const translated = { key: 'k', sortOrder: 1, translations: [{ locale: 'no', name: 'Navn', description: null }] };
const part = { categoryId: 1, manufacturerId: null, name: 'RTX 4070', details: null, translations: [] };

beforeEach(() => {
    Object.values(mocks).forEach(fn => fn.mockReset());
    mocks.post.mockResolvedValue({ data: { id: 3 } });
    mocks.put.mockResolvedValue({ data: { id: 3 } });
    mocks.del.mockResolvedValue({ data: null });
});

const edits: [string, () => Promise<unknown>, 'put' | 'del', string][] = [
    ['a class edit', () => BuildClassService.update(3, translated), 'put', '/build-classes/3'],
    ['a class delete', () => BuildClassService.remove(3), 'del', '/build-classes/3'],
    ['a condition edit', () => ComponentConditionService.update(3, translated), 'put', '/component-conditions/3'],
    ['a condition delete', () => ComponentConditionService.remove(3), 'del', '/component-conditions/3'],
    ['a category edit', () => ComponentService.updateCategory(3, translated), 'put', '/components/categories/3'],
    ['a category delete', () => ComponentService.removeCategory(3), 'del', '/components/categories/3'],
    ['a manufacturer rename', () => ComponentService.renameManufacturer(3, 'Asus'), 'put', '/components/manufacturers/3'],
    ['a manufacturer delete', () => ComponentService.removeManufacturer(3), 'del', '/components/manufacturers/3'],
    ['a part edit', () => ComponentService.updatePart(3, part), 'put', '/components/parts/3'],
    ['a part delete', () => ComponentService.removePart(3), 'del', '/components/parts/3'],
];

describe('the catalog services', () => {
    it.each(edits)('clear the build pages after %s', async (_, save, verb, path) => {
        await save();

        expect(mocks[verb].mock.calls[0][0]).toBe(path);
        expect(mocks.revalidate).toHaveBeenCalledTimes(1);
        expect(mocks.revalidate).toHaveBeenCalledWith('builds');
    });

    it.each(edits)('clear nothing when %s fails', async (_, save, verb) => {
        mocks[verb].mockRejectedValueOnce(new Error('down'));

        await expect(save()).rejects.toThrow();
        expect(mocks.revalidate).not.toHaveBeenCalled();
    });

    it('return what the API saved', async () => {
        mocks.put.mockResolvedValueOnce({ data: { id: 3, name: 'Asus' } });

        expect(await ComponentService.renameManufacturer(3, 'Asus')).toEqual({ id: 3, name: 'Asus' });
    });

    it.each([
        ['a class', () => BuildClassService.create(translated)],
        ['a condition', () => ComponentConditionService.create(translated)],
        ['a category', () => ComponentService.createCategory(translated)],
        ['a manufacturer', () => ComponentService.createManufacturer('Asus')],
        ['a part', () => ComponentService.createPart(part)],
    ])('clear nothing after creating %s, which is on no build yet', async (_, create) => {
        await create();

        expect(mocks.post).toHaveBeenCalledTimes(1);
        expect(mocks.revalidate).not.toHaveBeenCalled();
    });
});

describe('ImageService.remove', () => {
    it('clears every page that can show a content image', async () => {
        await ImageService.remove('abc');

        expect(mocks.del).toHaveBeenCalledWith('/content-images/abc');
        expect(mocks.revalidate.mock.calls.map(call => call[0]).sort()).toEqual(['about', 'articles', 'builds', 'home']);
    });

    it('clears nothing when the delete fails', async () => {
        mocks.del.mockRejectedValueOnce(new Error('down'));

        await expect(ImageService.remove('abc')).rejects.toThrow();
        expect(mocks.revalidate).not.toHaveBeenCalled();
    });
});
