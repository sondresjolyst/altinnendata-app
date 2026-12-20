import { describe, it, expect, vi, beforeEach } from 'vitest';
import ContentService from '@/services/contentService';
import { revalidateTarget, TARGET_PATHS } from '@/lib/cacheTags';

const get = vi.hoisted(() => vi.fn());
const put = vi.hoisted(() => vi.fn());
vi.mock('@/services/publicClient', () => ({ default: { get } }));
vi.mock('@/services/axiosInstance', () => ({ default: { put } }));
vi.mock('@/lib/cacheTags', async importOriginal => ({
    ...(await importOriginal<typeof import('@/lib/cacheTags')>()),
    revalidateTarget: vi.fn(),
}));

describe('ContentService.getSections', () => {
    beforeEach(() => get.mockReset());

    it('reads the home page sections through the shared public client', async () => {
        const sections = [{ id: 's1', type: 'text', visible: true, heading: '', body: 'Hei' }];
        get.mockResolvedValueOnce({ status: 200, data: sections });

        expect(await ContentService.getSections('home', 'no')).toEqual(sections);
        expect(get).toHaveBeenCalledWith('/content/home', expect.objectContaining({ params: { locale: 'no' } }));
    });

    it('reads the about page sections from its own key', async () => {
        get.mockResolvedValueOnce({ status: 200, data: [] });

        expect(await ContentService.getSections('about', 'en')).toEqual([]);
        expect(get).toHaveBeenCalledWith('/content/about', expect.objectContaining({ params: { locale: 'en' } }));
    });

    it('gives no sections when the page is not saved yet', async () => {
        get.mockResolvedValueOnce({ status: 404, data: null });

        expect(await ContentService.getSections('about', 'no')).toEqual([]);
    });

    it('accepts a 404 as an answer and treats any other error status as a failure', async () => {
        get.mockResolvedValueOnce({ status: 200, data: [] });
        await ContentService.getSections('home', 'no');
        const { validateStatus } = get.mock.calls[0][1];

        expect(validateStatus(200)).toBe(true);
        expect(validateStatus(404)).toBe(true);
        expect(validateStatus(401)).toBe(false);
        expect(validateStatus(500)).toBe(false);
        expect(validateStatus(503)).toBe(false);
    });

    it('fails when the API answers with an error', async () => {
        get.mockRejectedValueOnce(Object.assign(new Error('Request failed with status code 500'), { response: { status: 500 } }));

        expect(await ContentService.getSections('home', 'no')).toBeNull();
    });

    it('fails when the API cannot be reached', async () => {
        get.mockRejectedValueOnce(new Error('Network Error'));

        expect(await ContentService.getSections('about', 'no')).toBeNull();
    });

    it('fails when the answer is not a list', async () => {
        get.mockResolvedValueOnce({ status: 200, data: { title: 'not a list' } });

        expect(await ContentService.getSections('home', 'en')).toBeNull();
    });
});

describe('ContentService.updateSections', () => {
    beforeEach(() => {
        put.mockReset();
        vi.mocked(revalidateTarget).mockReset();
    });

    it.each(['home', 'about'] as const)('saves the %s page and purges its own pages', async page => {
        const sections = [{ id: 's1', type: 'text', visible: true, heading: '', body: 'Hei' }];
        put.mockResolvedValueOnce({ data: sections });

        expect(await ContentService.updateSections(page, 'no', sections as never)).toEqual(sections);
        expect(put).toHaveBeenCalledWith(`/content/${page}`, sections, { params: { locale: 'no' } });
        expect(revalidateTarget).toHaveBeenCalledWith(page);
    });

    it('purges nothing when the save fails', async () => {
        put.mockRejectedValueOnce(new Error('Network Error'));

        await expect(ContentService.updateSections('about', 'no', [])).rejects.toThrow();
        expect(revalidateTarget).not.toHaveBeenCalled();
    });
});

describe('about cache target', () => {
    it('purges the about page in both languages and the sitemap', () => {
        expect(TARGET_PATHS.about).toEqual(['/no/about', '/en/about', '/sitemap.xml']);
    });
});
