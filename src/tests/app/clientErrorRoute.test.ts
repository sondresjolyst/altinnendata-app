import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST, resetClientErrorLimit } from '@/app/api/client-error/route';
import { CLIENT_ERROR_LIMITS } from '@/lib/clientError';

const call = (body: unknown, headers: Record<string, string> = {}) =>
    POST(new NextRequest('http://localhost/api/client-error', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0 Test', ...headers },
        body: typeof body === 'string' ? body : JSON.stringify(body),
    }));

let log: ReturnType<typeof vi.spyOn>;
/** The one line the route logged, parsed. */
const logged = () => JSON.parse(log.mock.calls[0][0] as string);

describe('the client error route', () => {
    beforeEach(() => {
        resetClientErrorLimit();
        log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        log.mockRestore();
        vi.useRealTimers();
    });

    it('logs one line with the report and the browser name', async () => {
        const res = await call({ path: '/no/builds/a/buy', name: 'TypeError', message: 'p.$ is not a function', digest: 'd1', stack: 'at 08xn29iy_d4d_.js:1:10207' });

        expect(res.status).toBe(204);
        expect(log).toHaveBeenCalledOnce();
        expect(logged()).toEqual({
            event: 'client-error',
            path: '/no/builds/a/buy',
            name: 'TypeError',
            message: 'p.$ is not a function',
            digest: 'd1',
            stack: 'at 08xn29iy_d4d_.js:1:10207',
            userAgent: 'Mozilla/5.0 Test',
        });
    });

    it('drops the query string and fragment from the path', async () => {
        await call({ path: '/no/builds/a?fbclid=secret&utm_source=fb#top' });
        expect(logged().path).toBe('/no/builds/a');
    });

    it('hides the token in a payment link path', async () => {
        await call({ path: '/no/shop/pay/abc.def-ghi/done' });
        expect(logged().path).toBe('/no/shop/pay/[token]/done');
    });

    it('hides the order and enquiry ids in admin paths', async () => {
        await call({ path: '/no/admin/shop/orders/123' });
        await call({ path: '/en/admin/enquiries/45/reply' });
        expect(JSON.parse(log.mock.calls[0][0] as string).path).toBe('/no/admin/shop/orders/[id]');
        expect(JSON.parse(log.mock.calls[1][0] as string).path).toBe('/en/admin/enquiries/[id]/reply');
    });

    it('rejects a path that is not a site path', async () => {
        await call({ path: 'https://evil.example/x' });
        expect(logged().path).toBe('');
    });

    it('keeps each field on one line, so a report cannot forge log lines', async () => {
        await call({ message: 'first\n{"event":"fake"}\r\u2028next', stack: 'a\nb' });

        const line = log.mock.calls[0][0] as string;
        expect(line).not.toMatch(/[\n\r\u2028]/);
        expect(logged().message).toBe('first {"event":"fake"} next');
        expect(logged().stack).toBe('a b');
    });

    it('cuts long fields to their limits', async () => {
        // Under the body cap, over each field limit.
        await call({ message: 'x'.repeat(1_000), stack: 'y'.repeat(2_500) }, { 'user-agent': 'z'.repeat(1_000) });

        expect(logged().message).toHaveLength(CLIENT_ERROR_LIMITS.message);
        expect(logged().stack).toHaveLength(CLIENT_ERROR_LIMITS.stack);
        expect(logged().userAgent).toHaveLength(CLIENT_ERROR_LIMITS.userAgent);
    });

    it('ignores fields that are not strings and fields it does not know', async () => {
        await call({ name: 42, message: { nested: true }, cookie: 'session=1', email: 'a@b.no' });

        expect(logged()).toEqual({ event: 'client-error', path: '', name: '', message: '', digest: '', stack: '', userAgent: 'Mozilla/5.0 Test' });
    });

    it('drops a body that is too large without logging', async () => {
        const res = await call({ message: 'x'.repeat(5_000) });
        expect(res.status).toBe(413);
        expect(log).not.toHaveBeenCalled();
    });

    it('drops malformed JSON and non-objects without logging', async () => {
        expect((await call('{not json')).status).toBe(400);
        expect((await call('[1,2]')).status).toBe(400);
        expect((await call('null')).status).toBe(400);
        expect(log).not.toHaveBeenCalled();
    });

    it('logs at most 30 reports a minute and starts again after the minute', async () => {
        vi.useFakeTimers();
        const statuses: number[] = [];
        for (let i = 0; i < 32; i++) statuses.push((await call({ message: `e${i}` })).status);

        expect(statuses.filter(s => s === 204)).toHaveLength(30);
        expect(statuses.slice(30)).toEqual([429, 429]);
        expect(log).toHaveBeenCalledTimes(30);

        vi.setSystemTime(Date.now() + 60_000);
        expect((await call({ message: 'later' })).status).toBe(204);
    });
});
