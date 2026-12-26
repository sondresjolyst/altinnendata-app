import { NextRequest } from 'next/server';
import { CLIENT_ERROR_LIMITS, oneLine, safePath } from '@/lib/clientError';

const MAX_BODY_BYTES = 4_096;
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 30;

// The endpoint is open, so the log takes at most MAX_PER_WINDOW reports a minute from everyone together.
let windowStart = Number.NEGATIVE_INFINITY;
let inWindow = 0;

/** Forgets the rate limit. For tests. */
export function resetClientErrorLimit() {
    windowStart = Number.NEGATIVE_INFINITY;
    inWindow = 0;
}

function allowed(): boolean {
    const now = Date.now();
    if (now - windowStart >= WINDOW_MS) {
        windowStart = now;
        inWindow = 0;
    }
    if (inWindow >= MAX_PER_WINDOW) return false;
    inWindow += 1;
    return true;
}

/** The body as text, or null when it is larger than `MAX_BODY_BYTES`, whatever Content-Length says. */
async function readSmallBody(req: NextRequest): Promise<string | null> {
    if (Number(req.headers.get('content-length')) > MAX_BODY_BYTES) return null;
    if (!req.body) return '';
    const reader = req.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BODY_BYTES) {
            await reader.cancel().catch(() => undefined);
            return null;
        }
        chunks.push(value);
    }
    return Buffer.concat(chunks).toString('utf8');
}

function parseObject(text: string): Record<string, unknown> | null {
    try {
        const value: unknown = JSON.parse(text);
        return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
    } catch {
        return null;
    }
}

/**
 * Writes one line to the server log for a page that failed in the browser. Every field is cut to one short line, the
 * path loses its query string and secret segments, and nothing else from the request is kept but the browser name.
 * A report that is too large, malformed or over the rate limit is dropped without logging.
 */
export async function POST(req: NextRequest): Promise<Response> {
    const text = await readSmallBody(req);
    if (text === null) return new Response(null, { status: 413 });
    const report = parseObject(text);
    if (report === null) return new Response(null, { status: 400 });
    if (!allowed()) return new Response(null, { status: 429 });

    console.error(JSON.stringify({
        event: 'client-error',
        path: safePath(report.path),
        name: oneLine(report.name, CLIENT_ERROR_LIMITS.name),
        message: oneLine(report.message, CLIENT_ERROR_LIMITS.message),
        digest: oneLine(report.digest, CLIENT_ERROR_LIMITS.digest),
        stack: oneLine(report.stack, CLIENT_ERROR_LIMITS.stack),
        userAgent: oneLine(req.headers.get('user-agent'), CLIENT_ERROR_LIMITS.userAgent),
    }));
    return new Response(null, { status: 204 });
}
