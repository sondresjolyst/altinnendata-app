// Keeps an order link out of the address bar and the history once the page has it. The link's token moves into the
// state of its history entry, which a reload and back or forward keep, so each entry keeps its own order.

type EntryState = Record<string, unknown> & { orderToken?: unknown };

/** An address that was cleaned, and the token it held. */
export interface CleanedAddress {
    clean: string;
    token: string;
}

const here = () => `${window.location.pathname}${window.location.search}${window.location.hash}`;

/** The first token in a query that is not empty, or null. A link can repeat the parameter, such as `?token=&token=X`. */
export function queryToken(params: URLSearchParams): string | null {
    return params.getAll('token').find(value => value !== '') ?? null;
}

/** The order token kept in the current history entry, or null when it has none. */
export function entryOrderToken(): string | null {
    const token = (window.history.state as EntryState | null)?.orderToken;
    return typeof token === 'string' && token !== '' ? token : null;
}

/**
 * Takes the token out of the current address and keeps it in the entry's state, with the router's own keys. `token`
 * is the token in the path, and `cleanPath` the path without it. Without them, the `token` query parameter is the
 * token, and the other parameters and the hash stay. Returns null when the address holds no token.
 */
export function cleanOrderAddress(token?: string, cleanPath?: string): CleanedAddress | null {
    const url = new URL(window.location.href);
    const found = token ?? queryToken(url.searchParams);
    const hadParam = url.searchParams.has('token');
    // Every token parameter goes, also empty ones, before anything else is decided.
    url.searchParams.delete('token');
    const state = (window.history.state as EntryState | null) ?? {};
    if (!found) {
        if (hadParam) window.history.replaceState(state, '', `${url.pathname}${url.search}${url.hash}`);
        return null;
    }
    if (token && cleanPath) url.pathname = cleanPath;
    const clean = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState({ ...state, orderToken: found }, '', clean);
    return { clean, token: found };
}

/**
 * Tells the Next.js router about a cleaned address, so usePathname, useSearchParams and the language links follow it.
 * The router patches replaceState in an effect that runs after the page's effects, so this waits a tick. The state has
 * no `__NA` key, so the patch updates the router and copies its own keys into the state. Returns a cancel function.
 */
export function syncRouter({ clean, token }: CleanedAddress): () => void {
    const timer = setTimeout(() => {
        if (here() === clean) window.history.replaceState({ orderToken: token }, '', clean);
    }, 0);
    return () => clearTimeout(timer);
}
