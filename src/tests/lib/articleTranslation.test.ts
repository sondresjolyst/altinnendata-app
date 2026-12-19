import { describe, it, expect, vi, afterEach } from 'vitest';
import { translateArticle } from '@/lib/articleTranslation';
import type { ArticleTranslation } from '@/services/articleService';

/** A fake translate texts route that upper-cases every text, or fails the calls `fail` picks. */
const route = (fail: (call: number) => boolean = () => false, translate = (text: string) => text.toUpperCase()) => {
    let calls = 0;
    return vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
        calls += 1;
        if (fail(calls)) return new Response(JSON.stringify({ message: 'busy' }), { status: 502 });
        const { texts } = JSON.parse(String(init?.body)) as { texts: string[] };
        return new Response(JSON.stringify({ texts: texts.map(translate) }), {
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

    it('reports every piece as failed when every request fails', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('busy', { status: 503 }));

        const { failed, total } = await translateArticle(article(), 'no', 'en', { onProgress: noop, signal: open() });

        expect(total).toBe(25);
        expect(failed).toBe(total);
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

    it('leaves a missing field untouched', async () => {
        const fetchMock = route();
        const section = { id: 'a', type: 'text', visible: true, heading: 'overskrift' } as unknown as ArticleTranslation['sections'][number];

        const { result, failed } = await translateArticle({ locale: 'no', title: 'tittel', summary: null as unknown as string, sections: [section] }, 'no', 'en', { onProgress: noop, signal: open() });

        expect(failed).toBe(0);
        expect(result.summary).toBeNull();
        expect(result.sections[0]).toEqual({ id: 'a', type: 'text', visible: true, heading: 'OVERSKRIFT' });
        expect(sentTexts(fetchMock)).toEqual([['tittel', 'overskrift']]);
    });

    it('splits a long body into requests under 3000 characters and puts it back together exactly', async () => {
        const fetchMock = route(() => false, text => text);
        const paragraph = 'Dette er en linje med litt tekst om skjermkort og minne i en ny PC.';
        const lines: string[] = [];
        while (lines.join('\n').length < 20000) lines.push(lines.length % 7 === 6 ? '' : `${paragraph} ${lines.length}`);
        const body = lines.join('\n').slice(0, 20000);
        const source: ArticleTranslation = { locale: 'no', title: 'tittel', summary: '', sections: [{ id: 'a', type: 'text', visible: true, heading: '', body }] };
        const onProgress = vi.fn();

        const { result, failed } = await translateArticle(source, 'no', 'en', { onProgress, signal: open() });

        const requests = sentTexts(fetchMock);
        expect(requests.length).toBeGreaterThan(6);
        for (const texts of requests) {
            expect(texts.length).toBeLessThanOrEqual(10);
            expect(texts.join('').length).toBeLessThanOrEqual(3000);
        }
        expect(failed).toBe(0);
        expect(result.sections[0]).toMatchObject({ body });
        expect(onProgress).toHaveBeenLastCalledWith(2, 2);
        expect(onProgress.mock.calls.every(([, total]) => total === 2)).toBe(true);
    });

    it('never splits a fenced code block', async () => {
        const fetchMock = route(() => false, text => text);
        const fence = ['```', ...Array.from({ length: 80 }, (_, n) => `const linje${n} = 'kode som ikke skal deles';`), '```'].join('\n');
        const prose = Array.from({ length: 40 }, (_, n) => `Litt tekst rundt koden, linje ${n}.`).join('\n');
        const body = `${prose}\n${fence}\n${prose}`;
        const source: ArticleTranslation = { locale: 'no', title: '', summary: '', sections: [{ id: 'a', type: 'text', visible: true, heading: '', body }] };

        const { result } = await translateArticle(source, 'no', 'en', { onProgress: noop, signal: open() });

        const groups = sentTexts(fetchMock).flat();
        expect(groups).toContain(fence);
        expect(groups.filter(group => group.includes('```'))).toEqual([fence]);
        expect(result.sections[0]).toMatchObject({ body });
    });

    it('keeps only the piece of a failed group in Norwegian and counts it once', async () => {
        const body = Array.from({ length: 200 }, (_, n) => `linje ${n} med litt norsk tekst i en lang artikkel`).join('\n');
        route(call => call === 2);
        const source: ArticleTranslation = {
            locale: 'no',
            title: 'tittel',
            summary: 'sammendrag',
            sections: [
                { id: 'a', type: 'text', visible: true, heading: 'overskrift', body },
                { id: 'b', type: 'text', visible: true, heading: 'slutt', body: '' },
            ],
        };

        const { result, failed } = await translateArticle(source, 'no', 'en', { onProgress: noop, signal: open() });

        expect(failed).toBe(1);
        expect(result.title).toBe('TITTEL');
        expect(result.sections[0]).toMatchObject({ heading: 'OVERSKRIFT', body });
        expect(result.sections[1]).toMatchObject({ heading: 'SLUTT' });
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
