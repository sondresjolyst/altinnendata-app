"use client";

import { useEffect, useLayoutEffect, useRef } from 'react';
import { cleanOrderAddress, syncRouter, type CleanedAddress } from '@/lib/orderLinks';

interface CleanOrderAddressProps {
    /** The token in the path, when the page has one. Without it, the `token` query parameter is the token. */
    token?: string;
    /** The address without the token in the path, such as `/no/shop/pay`. Only with `token`. */
    cleanPath?: string;
}

/**
 * Keeps the order link out of the address bar and the history once the page has it, and keeps the token in the
 * history entry for a reload or back and forward. It runs in a layout effect, so it is done as the page hydrates,
 * before the passive effects of the page and the layout. The router's HistoryUpdater writes its address, with the
 * token, in an insertion effect of the same commit, which runs before this, so this one has the last word. The order
 * pages are meant to be opened by a full page load, from an email or from Vipps, so no link in the app goes to them.
 * A router replace or refresh on these pages writes the entry again without the token. It renders nothing.
 */
export default function CleanOrderAddress({ token, cleanPath }: CleanOrderAddressProps) {
    const cleaned = useRef<CleanedAddress | null>(null);

    useLayoutEffect(() => {
        // StrictMode runs this twice in development. The second run finds a clean address and keeps the first result.
        cleaned.current = cleanOrderAddress(token, cleanPath) ?? cleaned.current;
    }, [token, cleanPath]);

    useEffect(() => {
        if (cleaned.current === null) return;
        return syncRouter(cleaned.current);
    }, [token, cleanPath]);

    return null;
}
