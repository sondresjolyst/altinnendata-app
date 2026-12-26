/** Where the browser sends a page error, so the server log shows what broke on the reader's device. */
export const CLIENT_ERROR_PATH = '/api/client-error';

export const CLIENT_ERROR_LIMITS = { path: 200, name: 100, message: 500, digest: 100, stack: 1_000, userAgent: 300 } as const;

/** What a report holds. No query string, no form values and nothing from the session. */
export interface ClientErrorReport {
    path: string;
    name: string;
    message: string;
    digest: string;
    stack: string;
}

/** A character that ends a URL inside an error message or stack frame. */
const URL_END = String.raw`\s?#()'"<>`;

/** Path segments that carry a secret or point to one customer: a payment link token, an order or an enquiry. */
const MASKED_SEGMENTS: [RegExp, string][] = [
    [new RegExp(`(/(?:no|en)/shop/pay/)[^/${URL_END}]+`, 'g'), '$1[token]'],
    [new RegExp(`(/(?:no|en)/admin/(?:shop/orders|enquiries)/)[^/${URL_END}]+`, 'g'), '$1[id]'],
];

/**
 * A query string or fragment after a path or URL. It stops before a stack frame's `:line:column`, so the frame still
 * points at the code. A hash sign in plain text, as in a React error code, is kept.
 */
const QUERY_AFTER_PATH = new RegExp(String.raw`(/[^${URL_END}]*)[?#][^\s()'"<>]*?(?=:\d+:\d+(?![^\s)])|[\s()'"<>]|$)`, 'g');

/** Flattens `value` to one line of at most `max` characters, so a report cannot add lines to the log. */
export function oneLine(value: unknown, max: number): string {
    if (typeof value !== 'string') return '';
    return value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').trim().slice(0, max);
}

/** Drops query strings and fragments from every path or URL in `text`, and replaces secret segments. */
function scrubUrls(text: string): string {
    const withoutQueries = text.replace(QUERY_AFTER_PATH, '$1');
    return MASKED_SEGMENTS.reduce((masked, [pattern, replacement]) => masked.replace(pattern, replacement), withoutQueries);
}

/** One line of free text, such as a message or stack, with the URLs in it scrubbed, at most `max` characters. */
export function safeText(value: unknown, max: number): string {
    return scrubUrls(oneLine(value, 8_000)).slice(0, max);
}

/** The path without query string or fragment, and with secret segments replaced. */
export function safePath(value: unknown): string {
    const path = oneLine(value, 2_000).split(/[?#]/)[0];
    if (!path.startsWith('/')) return '';
    return scrubUrls(path).slice(0, CLIENT_ERROR_LIMITS.path);
}

/** Builds the report for `error` on the current page. */
export function clientErrorReport(error: Error & { digest?: string }, pathname: string): ClientErrorReport {
    return {
        path: safePath(pathname),
        name: oneLine(error?.name, CLIENT_ERROR_LIMITS.name),
        message: safeText(error?.message, CLIENT_ERROR_LIMITS.message),
        digest: oneLine(error?.digest, CLIENT_ERROR_LIMITS.digest),
        // The first frames name the script file and line, which is what tells a stale page from a real bug.
        stack: safeText(error?.stack, CLIENT_ERROR_LIMITS.stack),
    };
}

/** Sends the report without waiting for an answer. It never throws, since it runs while the page is already failing. */
export function sendClientError(error: Error & { digest?: string }) {
    try {
        const body = JSON.stringify(clientErrorReport(error, window.location.pathname));
        if (typeof navigator.sendBeacon === 'function' && navigator.sendBeacon(CLIENT_ERROR_PATH, new Blob([body], { type: 'application/json' }))) return;
        void fetch(CLIENT_ERROR_PATH, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => undefined);
    } catch {
        // Reporting is best effort.
    }
}
