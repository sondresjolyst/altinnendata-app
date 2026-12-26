import { NextRequest } from 'next/server';
import { CLIENT_ERROR_LIMITS, oneLine, safePath, safeText } from '@/lib/clientError';
import { takeClientErrorBudget } from '@/lib/clientErrorLimit';

const MAX_BODY_BYTES = 4_096;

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
 * Writes one line to the server log for a page that failed in the browser. Every field is cut to one short line, and
 * every path or URL in it loses its query string and secret segments. Nothing else from the request is kept but the
 * User-Agent header, which the access log holds as well. A report that is too large, malformed or over the minute's
 * budget is dropped without logging.
 */
export async function POST(req: NextRequest): Promise<Response> {
    const text = await readSmallBody(req);
    if (text === null) return new Response(null, { status: 413 });
    const report = parseObject(text);
    if (report === null) return new Response(null, { status: 400 });

    const line = JSON.stringify({
        event: 'client-error',
        path: safePath(report.path),
        name: oneLine(report.name, CLIENT_ERROR_LIMITS.name),
        message: safeText(report.message, CLIENT_ERROR_LIMITS.message),
        digest: oneLine(report.digest, CLIENT_ERROR_LIMITS.digest),
        stack: safeText(report.stack, CLIENT_ERROR_LIMITS.stack),
        userAgent: oneLine(req.headers.get('user-agent'), CLIENT_ERROR_LIMITS.userAgent),
    });
    if (!takeClientErrorBudget(Buffer.byteLength(line))) return new Response(null, { status: 429 });

    console.error(line);
    return new Response(null, { status: 204 });
}
