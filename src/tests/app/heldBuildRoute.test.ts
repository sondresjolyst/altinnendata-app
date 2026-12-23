import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { POST, checkedSlugCount, resetHeldThrottle } from '@/app/api/shop/held/route';
import { publicGetOptional } from '@/lib/publicApi';
import { TARGET_PATHS } from '@/lib/cacheTags';
import { LOCALES } from '@/i18n/config';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock('@/lib/publicApi', () => ({ publicGet: vi.fn(), publicGetOptional: vi.fn() }));

const call = (body: unknown, type = 'application/json') =>
    POST(new NextRequest('http://localhost/api/shop/held', { method: 'POST', headers: { 'content-type': type }, body: typeof body === 'string' ? body : JSON.stringify(body) }));

// One check reads the build live once, and once as each locale's page has it cached.
const READS = 1 + LOCALES.length;
const isLive = (options: unknown) => (options as { revalidate?: number } | undefined)?.revalidate === 0;

interface Reads {
    cached: string | null;
    live: string | null;
}
const stale: Reads = { cached: 'Available', live: 'Reserved' };
const fresh: Reads = { cached: 'Available', live: 'Available' };

/** Answers each read by the slug in its path: a live read with `live`, a cached read with `cached`, and null as a missing build. */
const answer = (bySlug: Record<string, Reads>, delayMs = 0) =>
    vi.mocked(publicGetOptional).mockImplementation(async (path: string, options?: unknown) => {
        if (delayMs) await new Promise(resolve => setTimeout(resolve, delayMs));
        const reads = Object.entries(bySlug).find(([slug]) => path.startsWith(`/builds/${slug}?`))?.[1];
        const availability = reads && (isLive(options) ? reads.live : reads.cached);
        return availability ? { availability } : null;
    });

describe('the held build route', () => {
    beforeEach(() => {
        vi.mocked(revalidatePath).mockReset();
        vi.mocked(revalidateTag).mockReset();
        vi.mocked(publicGetOptional).mockReset();
        resetHeldThrottle();
    });

    it("reads the build live and as each locale's page has it cached, and purges without a session when they differ", async () => {
        answer({ 'gaming-pc': stale });

        const res = await call({ slug: 'gaming-pc' });

        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ revalidated: true });
        expect(publicGetOptional).toHaveBeenCalledTimes(READS);
        expect(publicGetOptional).toHaveBeenCalledWith('/builds/gaming-pc?locale=no', { revalidate: 0 });
        for (const locale of LOCALES) expect(publicGetOptional).toHaveBeenCalledWith(`/builds/gaming-pc?locale=${locale}`, { tags: ['builds'] });
        for (const path of TARGET_PATHS.builds) expect(revalidatePath).toHaveBeenCalledWith(...(path.includes('[') ? [path, 'page'] : [path]));
        expect(revalidateTag).toHaveBeenCalledWith('builds', { expire: 0 });
    });

    it.each([
        ['Available', 'Sold'],
        ['Reserved', 'Available'],
        ['Available', 'Reserved'],
        ['Reserved', 'Sold'],
    ])('purges when the cached page shows %s and the live build is %s', async (cached, live) => {
        answer({ 'gaming-pc': { cached, live } });

        expect(await (await call({ slug: 'gaming-pc' })).json()).toEqual({ revalidated: true });
        expect(revalidateTag).toHaveBeenCalledTimes(1);
    });

    it("purges when only one locale's cached page is stale", async () => {
        vi.mocked(publicGetOptional).mockImplementation(async (path: string, options?: unknown) =>
            ({ availability: isLive(options) || path.endsWith('locale=no') ? 'Sold' : 'Available' }));

        expect(await (await call({ slug: 'gaming-pc' })).json()).toEqual({ revalidated: true });
    });

    it.each(['Available', 'Reserved', 'Sold'])('purges nothing when the cached page and the live build are both %s, so it cannot force a rebuild', async availability => {
        answer({ 'gaming-pc': { cached: availability, live: availability } });

        const res = await call({ slug: 'gaming-pc' });

        expect(await res.json()).toEqual({ revalidated: false });
        expect(revalidatePath).not.toHaveBeenCalled();
        expect(revalidateTag).not.toHaveBeenCalled();
    });

    it.each<[string, Reads]>([
        ['the build is missing', { cached: null, live: null }],
        ['the live build is missing', { cached: 'Available', live: null }],
        ['the cached build is missing', { cached: null, live: 'Sold' }],
    ])('purges nothing when %s', async (_, reads) => {
        answer({ 'gaming-pc': reads });

        expect(await (await call({ slug: 'gaming-pc' })).json()).toEqual({ revalidated: false });
        expect(revalidatePath).not.toHaveBeenCalled();
        expect(revalidateTag).not.toHaveBeenCalled();
    });

    it.each([['live', true], ['cached', false]])('purges nothing when the %s read fails, and a failed read does not use up the purge window', async (_, liveFails) => {
        vi.mocked(publicGetOptional).mockImplementation(async (_path: string, options?: unknown) => {
            if (isLive(options) === liveFails) throw new Error('down');
            return { availability: liveFails ? 'Available' : 'Sold' };
        });
        expect(await (await call({ slug: 'gaming-pc' })).json()).toEqual({ revalidated: false });
        expect(revalidatePath).not.toHaveBeenCalled();

        answer({ 'kontor-pc': stale });
        expect(await (await call({ slug: 'kontor-pc' })).json()).toEqual({ revalidated: true });
    });

    it('purges nothing when the API answers without a status', async () => {
        vi.mocked(publicGetOptional).mockImplementation(async (_path: string, options?: unknown) => (isLive(options) ? { availability: 5 } : { availability: 'Available' }));

        expect(await (await call({ slug: 'gaming-pc' })).json()).toEqual({ revalidated: false });
        expect(revalidateTag).not.toHaveBeenCalled();
    });

    it('purges at most once every ten seconds for the whole process, whatever the slug', async () => {
        vi.useFakeTimers();
        try {
            answer({ 'gaming-pc': stale, 'kontor-pc': stale });

            await call({ slug: 'gaming-pc' });
            const second = await call({ slug: 'kontor-pc' });
            expect(await second.json()).toEqual({ revalidated: false });
            expect(second.status).toBe(200);
            expect(vi.mocked(revalidateTag)).toHaveBeenCalledTimes(1);

            vi.advanceTimersByTime(10_001);
            await call({ slug: 'kontor-pc' });
            expect(vi.mocked(revalidateTag)).toHaveBeenCalledTimes(2);
        } finally {
            vi.useRealTimers();
        }
    });

    it('purges exactly once for five concurrent requests for a stale build', async () => {
        answer({ 'gaming-pc': stale }, 20);

        const answers = await Promise.all(Array.from({ length: 5 }, () => call({ slug: 'gaming-pc' }).then(res => res.json())));

        expect(answers.filter(a => a.revalidated)).toHaveLength(1);
        expect(vi.mocked(revalidateTag)).toHaveBeenCalledTimes(1);
    });

    it('does not let a check that finds the pages up to date block a following stale one', async () => {
        answer({ 'kontor-pc': fresh, 'gaming-pc': stale });

        await call({ slug: 'kontor-pc' });
        expect(revalidateTag).not.toHaveBeenCalled();

        expect(await (await call({ slug: 'gaming-pc' })).json()).toEqual({ revalidated: true });
    });

    it('lets a slow check finish first and then purges for the stale request behind it', async () => {
        let release: () => void = () => {};
        const slow = new Promise<{ availability: string }>(resolve => { release = () => resolve({ availability: 'Available' }); });
        answer({ 'kontor-pc': fresh, 'gaming-pc': stale });
        vi.mocked(publicGetOptional).mockReturnValueOnce(slow);

        const first = call({ slug: 'kontor-pc' });
        const second = call({ slug: 'gaming-pc' });
        await new Promise(resolve => setTimeout(resolve, 10));
        expect(publicGetOptional).toHaveBeenCalledTimes(READS);
        release();

        expect(await (await first).json()).toEqual({ revalidated: false });
        expect(await (await second).json()).toEqual({ revalidated: true });
        expect(vi.mocked(revalidateTag)).toHaveBeenCalledTimes(1);
    });

    it('runs the reads of one check at a time', async () => {
        let running = 0;
        let most = 0;
        vi.mocked(publicGetOptional).mockImplementation(async () => {
            running += 1;
            most = Math.max(most, running);
            await new Promise(resolve => setTimeout(resolve, 10));
            running -= 1;
            return { availability: 'Available' };
        });

        await Promise.all(['a', 'b', 'c', 'd'].map(slug => call({ slug })));

        expect(most).toBe(READS);
        expect(publicGetOptional).toHaveBeenCalledTimes(4 * READS);
        expect(revalidateTag).not.toHaveBeenCalled();
    });

    it('releases the queue when a read fails', async () => {
        answer({ 'gaming-pc': stale });
        vi.mocked(publicGetOptional).mockRejectedValueOnce(new Error('down'));

        const first = call({ slug: 'kontor-pc' });
        const second = call({ slug: 'gaming-pc' });

        expect(await (await first).json()).toEqual({ revalidated: false });
        expect(await (await second).json()).toEqual({ revalidated: true });
    });

    describe('the window per build', () => {
        beforeEach(() => vi.useFakeTimers());
        afterEach(() => vi.useRealTimers());

        it('reads nothing for a build checked in the last ten seconds, even when the first check found it up to date', async () => {
            answer({ 'gaming-pc': fresh });
            await call({ slug: 'gaming-pc' });
            vi.mocked(publicGetOptional).mockClear();

            await vi.advanceTimersByTimeAsync(9_999);
            expect(await (await call({ slug: 'gaming-pc' })).json()).toEqual({ revalidated: false });
            expect(publicGetOptional).not.toHaveBeenCalled();
        });

        it('still checks another build inside the window', async () => {
            answer({ 'gaming-pc': fresh, 'kontor-pc': fresh });
            await call({ slug: 'gaming-pc' });
            vi.mocked(publicGetOptional).mockClear();

            await call({ slug: 'kontor-pc' });
            expect(publicGetOptional).toHaveBeenCalledTimes(READS);
        });

        it('checks the build again once the window has passed', async () => {
            answer({ 'gaming-pc': fresh });
            await call({ slug: 'gaming-pc' });
            vi.mocked(publicGetOptional).mockClear();

            await vi.advanceTimersByTimeAsync(10_001);
            await call({ slug: 'gaming-pc' });
            expect(publicGetOptional).toHaveBeenCalledTimes(READS);
        });

        it('costs one set of reads for a burst of views of one build, counted from when the check starts', async () => {
            answer({ 'gaming-pc': fresh }, 20);

            const burst = [call({ slug: 'gaming-pc' }), call({ slug: 'gaming-pc' }), call({ slug: 'gaming-pc' })];
            await vi.advanceTimersByTimeAsync(100);
            const answers = await Promise.all(burst.map(res => res.then(r => r.json())));

            expect(answers).toEqual([{ revalidated: false }, { revalidated: false }, { revalidated: false }]);

            expect(publicGetOptional).toHaveBeenCalledTimes(READS);
        });

        it('remembers at most 500 builds and forgets the oldest first', async () => {
            answer({});
            for (let i = 0; i < 520; i += 1) await call({ slug: `build-${i}` });
            expect(checkedSlugCount()).toBe(500);
            vi.mocked(publicGetOptional).mockClear();

            await call({ slug: 'build-519' });
            expect(publicGetOptional).not.toHaveBeenCalled();
            await call({ slug: 'build-0' });
            expect(publicGetOptional).toHaveBeenCalledTimes(READS);
        });
    });

    describe('with a slow API', () => {
        const never = () => new Promise<never>(() => {});
        const settle = () => vi.advanceTimersByTimeAsync(0);

        beforeEach(() => vi.useFakeTimers());
        afterEach(() => vi.useRealTimers());

        it.each([['live', 1], ['cached', 2]])('purges nothing when the %s read takes longer than two seconds, and then lets the next request through', async (_, slowCall) => {
            let calls = 0;
            vi.mocked(publicGetOptional).mockImplementation((_path: string, options?: unknown) => {
                calls += 1;
                if (calls === slowCall) return never();
                return Promise.resolve({ availability: isLive(options) ? 'Reserved' : 'Available' });
            });

            const first = call({ slug: 'gaming-pc' });
            await vi.advanceTimersByTimeAsync(1_999);
            expect(revalidateTag).not.toHaveBeenCalled();
            await vi.advanceTimersByTimeAsync(2);

            expect(await (await first).json()).toEqual({ revalidated: false });
            expect(revalidateTag).not.toHaveBeenCalled();
            expect(await (await call({ slug: 'kontor-pc' })).json()).toEqual({ revalidated: true });
        });

        it('answers false at once beyond three waiters', async () => {
            vi.mocked(publicGetOptional).mockReturnValue(never());

            const running = call({ slug: 'a' });
            await settle();
            const waiters = [call({ slug: 'b' }), call({ slug: 'c' }), call({ slug: 'd' })];
            await settle();
            const extra = await call({ slug: 'e' });

            expect(await extra.json()).toEqual({ revalidated: false });
            expect(publicGetOptional).toHaveBeenCalledTimes(READS);

            await vi.advanceTimersByTimeAsync(20_000);
            await Promise.all([running, ...waiters]);
        });

        it('lets a waiter give up after three seconds in the queue', async () => {
            vi.mocked(publicGetOptional).mockReturnValue(never());

            const first = call({ slug: 'a' });
            await settle();
            const second = call({ slug: 'b' });
            const third = call({ slug: 'c' });
            await settle();
            let thirdAnswer: unknown = null;
            void third.then(res => res.json()).then(body => { thirdAnswer = body; });

            await vi.advanceTimersByTimeAsync(2_001);
            // The first check timed out, so the second request is reading now and the third still waits.
            expect(publicGetOptional).toHaveBeenCalledTimes(2 * READS);
            expect(thirdAnswer).toBeNull();

            await vi.advanceTimersByTimeAsync(1_000);
            expect(thirdAnswer).toEqual({ revalidated: false });
            expect(publicGetOptional).toHaveBeenCalledTimes(2 * READS);

            await vi.advanceTimersByTimeAsync(5_000);
            await Promise.all([first, second]);
            expect(revalidateTag).not.toHaveBeenCalled();
        });
    });

    it.each([['.'], ['..'], ['a/b'], ['Gaming-PC'], ['a b'], ['-a'], ['a-'], ['a--b'], ['a?x=1'], ['x'.repeat(161)]])('answers 400 for the slug %j without reading the API', async slug => {
        const res = await call({ slug });

        expect(res.status).toBe(400);
        expect(publicGetOptional).not.toHaveBeenCalled();
    });

    it('accepts a slug of 160 characters', async () => {
        answer({ ['x'.repeat(160)]: fresh });

        expect((await call({ slug: 'x'.repeat(160) })).status).toBe(200);
        expect(publicGetOptional).toHaveBeenCalledTimes(READS);
    });

    it.each([[{ slug: 5 }], [{}], ['not json'], [{ slug: '' }]])('answers 400 for the body %j', async body => {
        const res = await call(body);

        expect(res.status).toBe(400);
        expect(publicGetOptional).not.toHaveBeenCalled();
    });

    it('answers 415 unless the body is JSON', async () => {
        expect((await call('{"slug":"gaming-pc"}', 'text/plain')).status).toBe(415);
        expect(publicGetOptional).not.toHaveBeenCalled();
    });
});
