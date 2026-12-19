import { describe, it, expect, vi, afterEach } from 'vitest';
import { translateArticle } from '@/lib/articleTranslation';
import type { ArticleTranslation } from '@/services/articleService';

/** A fake translate texts route that upper-cases every text, or fails the calls `fail` picks. */
const route = (fail: (call: number) => boolean = () => false) => {
    let calls = 0;
    return vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
        calls += 1;
        if (fail(calls)) return new Response(JSON.stringify({ message: 'busy' }), { status: 502 });
        const { texts } = JSON.parse(String(init?.body)) as { texts: string[] };
        return new Response(JSON.stringify({ texts: texts.map(text => text.toUpperCase()) }), {
            headers: { 'content-type': 'application/json' },
        });
    });
};

const sentTexts = (mock: ReturnType<typeof route>) =>
    mock.mock.calls.map(call => (JSON.parse(String(call[1]?.body)) as { texts: string[] }).texts);

/** Title, summary and 23 text sections with a heading and no body: 25 pieces. */
const article = (): ArticleTranslation => ({
    locale: 'no',
    title: 'tittel',
    summary: 'sammendrag',
    sections: Array.from({ length: 23 }, (_, n) => ({ id: `s${n}`, type: 'text' as const, visible: n % 2 === 0, heading: `overskrift ${n}`, body: '' })),
});

const noop = () => {};
const open = () => new AbortController().signal;

afterEach(() => vi.restoreAllMocks());

describe('translateArticle', () => {
    it('translates the text fields and copies the rest unchanged', async () => {
        const fetchMock = route();
        const source: ArticleTranslation = {
            locale: 'no',
            title: 'tittel',
            summary: '',
            sections: [
                { id: 'a', type: 'text', visible: false, heading: 'overskrift', body: 'brødtekst' },
                { id: 'b', type: 'image', visible: true, imageId: 'img-1', alt: 'alt', caption: 'bildetekst', layout: 'left', text: '' },
            ],
        };

        const { result, failed } = await translateArticle(source, 'no', 'en', { onProgress: noop, signal: open() });

        expect(failed).toBe(0);
        expect(result).toEqual({
            locale: 'en',
            title: 'TITTEL',
            summary: '',
            sections: [
                { id: 'a', type: 'text', visible: false, heading: 'OVERSKRIFT', body: 'BRØDTEKST' },
                { id: 'b', type: 'image', visible: true, imageId: 'img-1', alt: 'ALT', caption: 'BILDETEKST', layout: 'left', text: '' },
            ],
        });
        expect(fetchMock.mock.calls[0][0]).toBe('/api/translate/texts');
        expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
            from: 'no',
            to: 'en',
            texts: ['tittel', 'overskrift', 'brødtekst', 'alt', 'bildetekst'],
        });
        expect(source.title).toBe('tittel');
        expect(source.sections[0]).toMatchObject({ heading: 'overskrift' });
    });

    it('sends chunks of 10 and reports progress after each', async () => {
        const fetchMock = route();
        const onProgress = vi.fn();

        await translateArticle(article(), 'no', 'en', { onProgress, signal: open() });

        expect(sentTexts(fetchMock).map(texts => texts.length)).toEqual([10, 10, 5]);
        expect(onProgress.mock.calls).toEqual([[10, 25], [20, 25], [25, 25]]);
    });

    it('counts a failed chunk and keeps those pieces in Norwegian', async () => {
        route(call => call === 2);

        const { result, failed } = await translateArticle(article(), 'no', 'en', { onProgress: noop, signal: open() });

        expect(failed).toBe(10);
        expect(result.title).toBe('TITTEL');
        expect(result.sections.map(section => (section.type === 'text' ? section.heading : ''))).toEqual(
            Array.from({ length: 23 }, (_, n) => (n >= 8 && n < 18 ? `overskrift ${n}` : `OVERSKRIFT ${n}`)),
        );
    });

    it('counts a chunk the network drops as failed', async () => {
        vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));

        const { failed } = await translateArticle(article(), 'no', 'en', { onProgress: noop, signal: open() });

        expect(failed).toBe(25);
    });

    it('stops on abort before the next chunk and rejects with AbortError', async () => {
        const controller = new AbortController();
        const fetchMock = route();
        const onProgress = vi.fn((done: number) => {
            if (done === 10) controller.abort();
        });

        await expect(translateArticle(article(), 'no', 'en', { onProgress, signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock.mock.calls[0][1]?.signal).toBe(controller.signal);
    });

    it('rejects with AbortError when the request in flight is aborted', async () => {
        const controller = new AbortController();
        vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
            controller.abort();
            throw new DOMException('The operation was aborted.', 'AbortError');
        });

        await expect(translateArticle(article(), 'no', 'en', { onProgress: noop, signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
    });
});
