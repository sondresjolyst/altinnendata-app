/** Where the browser sends a page error, so the server log shows what broke on the reader's device. */
export const CLIENT_ERROR_PATH = '/api/client-error';

export const CLIENT_ERROR_LIMITS = { path: 200, name: 100, message: 500, digest: 100, stack: 2_000, userAgent: 300 } as const;

/** What a report holds. No query string, no form values and nothing from the session. */
export interface ClientErrorReport {
    path: string;
    name: string;
    message: string;
    digest: string;
    stack: string;
}

/** Path segments that carry a secret or point to one customer: a payment link token, an order or an enquiry. */
const MASKED_SEGMENTS: [RegExp, string][] = [
    [/^(\/(?:no|en)\/shop\/pay\/)[^/]+/, '$1[token]'],
    [/^(\/(?:no|en)\/admin\/(?:shop\/orders|enquiries)\/)[^/]+/, '$1[id]'],
];

/** Flattens `value` to one line of at most `max` characters, so a report cannot add lines to the log. */
export function oneLine(value: unknown, max: number): string {
    if (typeof value !== 'string') return '';
    return value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').trim().slice(0, max);
}

/** The path without query string or fragment, and with secret segments replaced. */
export function safePath(value: unknown): string {
    const path = oneLine(value, 2_000).split(/[?#]/)[0];
    if (!path.startsWith('/')) return '';
    return MASKED_SEGMENTS.reduce((masked, [pattern, replacement]) => masked.replace(pattern, replacement), path).slice(0, CLIENT_ERROR_LIMITS.path);
}

/** Builds the report for `error` on the current page. */
export function clientErrorReport(error: Error & { digest?: string }, pathname: string): ClientErrorReport {
    return {
        path: safePath(pathname),
        name: oneLine(error?.name, CLIENT_ERROR_LIMITS.name),
        message: oneLine(error?.message, CLIENT_ERROR_LIMITS.message),
        digest: oneLine(error?.digest, CLIENT_ERROR_LIMITS.digest),
        // The first frames name the script file and line, which is what tells a stale page from a real bug.
        stack: oneLine(error?.stack, CLIENT_ERROR_LIMITS.stack),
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
