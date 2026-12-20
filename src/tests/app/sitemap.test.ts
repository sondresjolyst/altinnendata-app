import { describe, it, expect, vi, afterEach } from 'vitest';
import sitemap from '@/app/sitemap';
import { COMPANY } from '@/lib/company';

const build = (slug: string, updatedAt: string) => ({ slug, updatedAt });

/** Answers by path, so each locale and legal key can return its own payload. */
function mockApi(routes: Record<string, unknown>) {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input);
        const match = Object.keys(routes).find(path => url.includes(path));
        if (match == null) return new Response('null', { status: 404 });
        return new Response(JSON.stringify(routes[match]), {
            status: 200,
            headers: { 'content-type': 'application/json' },
        });
    });
}

const urls = (entries: Awaited<ReturnType<typeof sitemap>>) => entries.map(entry => entry.url);

afterEach(() => vi.restoreAllMocks());

describe('sitemap', () => {
    it('lists every static page in both locales', async () => {
        mockApi({ '/builds?locale=': [] });
        const listed = urls(await sitemap());

        for (const path of ['', '/builds', '/about', '/contact', '/terms', '/privacy', '/cookies']) {
            expect(listed).toContain(`${COMPANY.url}/no${path}`);
            expect(listed).toContain(`${COMPANY.url}/en${path}`);
        }
    });

    it('dates the builds index from the newest build in that locale', async () => {
        mockApi({
            '/builds?locale=no': [build('a', '2026-01-01T00:00:00Z'), build('b', '2026-06-01T00:00:00Z')],
            '/builds?locale=en': [build('a', '2026-02-01T00:00:00Z')],
        });
        const entries = await sitemap();

        expect(entries.find(e => e.url === `${COMPANY.url}/no/builds`)?.lastModified)
            .toEqual(new Date('2026-06-01T00:00:00Z'));
        expect(entries.find(e => e.url === `${COMPANY.url}/en/builds`)?.lastModified)
            .toEqual(new Date('2026-02-01T00:00:00Z'));
    });

    it('claims a build only in the locales it is published in', async () => {
        mockApi({
            '/builds?locale=no': [build('bare-norsk', '2026-01-01T00:00:00Z')],
            '/builds?locale=en': [],
        });
        const entries = await sitemap();
        const entry = entries.find(e => e.url === `${COMPANY.url}/no/builds/bare-norsk`);

        expect(entry).toBeDefined();
        expect(urls(entries)).not.toContain(`${COMPANY.url}/en/builds/bare-norsk`);
        // x-default still points at it: the default locale is one of the locales it exists in.
        expect(entry?.alternates?.languages).toEqual({
            no: `${COMPANY.url}/no/builds/bare-norsk`,
            'x-default': `${COMPANY.url}/no/builds/bare-norsk`,
        });
    });

    it('lists a build once per locale, not once per locale it was seen in', async () => {
        mockApi({ '/builds?locale=': [build('felles', '2026-01-01T00:00:00Z')] });
        const listed = urls(await sitemap());

        expect(listed.filter(url => url.endsWith('/no/builds/felles'))).toHaveLength(1);
    });

    it('omits lastModified for pages whose content reports none', async () => {
        mockApi({ '/builds?locale=': [] });
        const entries = await sitemap();

        // The front page: no Last-Modified header in this mock.
        expect(entries.find(e => e.url === `${COMPANY.url}/no`)?.lastModified).toBeUndefined();
        // Contact is a static page with no content behind it at all.
        expect(entries.find(e => e.url === `${COMPANY.url}/no/contact`)?.lastModified).toBeUndefined();
    });

    it('lists the articles index where an article is published, dated from the newest one', async () => {
        mockApi({
            '/builds?locale=': [],
            '/articles?locale=no': [build('a', '2026-01-01T00:00:00Z'), build('b', '2026-05-01T00:00:00Z')],
            '/articles?locale=en': [],
        });
        const entries = await sitemap();

        expect(entries.find(e => e.url === `${COMPANY.url}/no/articles`)?.lastModified)
            .toEqual(new Date('2026-05-01T00:00:00Z'));
        // No English article is published, so there is no English list to claim.
        expect(urls(entries)).not.toContain(`${COMPANY.url}/en/articles`);
    });

    it('lists no articles index when no article is published', async () => {
        mockApi({ '/builds?locale=': [], '/articles?locale=': [] });
        const listed = urls(await sitemap());

        expect(listed.filter(url => url.includes('/articles'))).toEqual([]);
    });

    it('claims an article only in the locales it is written in, dated from its own update', async () => {
        mockApi({
            '/builds?locale=': [],
            '/articles?locale=no': [build('felles', '2026-01-01T00:00:00Z'), build('bare-norsk', '2026-02-01T00:00:00Z')],
            '/articles?locale=en': [build('felles', '2026-03-01T00:00:00Z')],
        });
        const entries = await sitemap();
        const listed = urls(entries);

        expect(entries.find(e => e.url === `${COMPANY.url}/no/articles/bare-norsk`)?.lastModified)
            .toEqual(new Date('2026-02-01T00:00:00Z'));
        expect(listed).not.toContain(`${COMPANY.url}/en/articles/bare-norsk`);
        expect(entries.find(e => e.url === `${COMPANY.url}/no/articles/felles`)?.lastModified)
            .toEqual(new Date('2026-01-01T00:00:00Z'));
        expect(entries.find(e => e.url === `${COMPANY.url}/en/articles/felles`)?.lastModified)
            .toEqual(new Date('2026-03-01T00:00:00Z'));
    });

    it('lists the FAQ page in the languages that have questions', async () => {
        mockApi({
            '/builds?locale=': [],
            '/faq?locale=no': [{ id: 1, anchor: 'nesten-ny', question: 'Q', answer: 'A' }],
            '/faq?locale=en': [],
        });
        const listed = urls(await sitemap());

        expect(listed).toContain(`${COMPANY.url}/no/faq`);
        expect(listed).not.toContain(`${COMPANY.url}/en/faq`);
    });

    it('lists no FAQ page when there are no questions', async () => {
        mockApi({ '/builds?locale=': [], '/faq?locale=': [] });
        const listed = urls(await sitemap());

        expect(listed.filter(url => url.includes('/faq'))).toEqual([]);
    });

    it('fails rather than publishing a sitemap with no builds in it', async () => {
        vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));

        await expect(sitemap()).rejects.toThrow();
    });
});
