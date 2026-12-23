/**
 * Asks the app to compare the status the cached build pages show for `slug` with the live one, and to
 * purge them when they differ. For the browser. It is not awaited, so it never holds up the page,
 * keepalive lets it finish after the page leaves, and a failure changes nothing.
 */
export function checkBuildPages(slug: string): void {
    try {
        void fetch('/api/shop/held', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ slug }),
            keepalive: true,
        }).catch(() => undefined);
    } catch {
        // Best effort, see above.
    }
}
