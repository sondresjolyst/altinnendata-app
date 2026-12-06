"use client";

import { useEffect, useLayoutEffect, useRef } from 'react';
import { rememberToken } from '@/lib/orderLinks';

interface CleanOrderAddressProps {
    /** The sessionStorage key the token is kept under. */
    storageKey: string;
    /** The token in the path, when the page has one. Without it, the `token` query parameter is the token. */
    token?: string;
    /** The address without the token in the path, such as `/no/shop/pay`. Only with `token`. */
    cleanPath?: string;
}

/**
 * Takes the order token out of the address bar as the page opens, and keeps it in sessionStorage for a reload. It runs
 * in a layout effect, which comes before every passive effect of the same commit, so it is done before any marketing
 * tool can load. Those start in passive effects, and only once the consent is read. It renders nothing.
 */
export default function CleanOrderAddress({ storageKey, token, cleanPath }: CleanOrderAddressProps) {
    const cleaned = useRef<string | null>(null);

    useLayoutEffect(() => {
        const url = new URL(window.location.href);
        const found = token ?? url.searchParams.get('token');
        if (!found) return;
        rememberToken(storageKey, found);
        if (token && cleanPath) url.pathname = cleanPath;
        url.searchParams.delete('token');
        const clean = `${url.pathname}${url.search}${url.hash}`;
        // The router's own history state is kept, so going back and forward still works.
        window.history.replaceState(window.history.state, '', clean);
        cleaned.current = clean;
    }, [storageKey, token, cleanPath]);

    useEffect(() => {
        // Next.js patches replaceState in a passive effect of its router, which runs after this page's effects. A
        // second replace once it is patched tells the router the new address, so usePathname and the language links
        // follow it. A null state lets the patch copy the router's state over.
        const clean = cleaned.current;
        if (clean === null) return;
        const timer = setTimeout(() => {
            if (`${window.location.pathname}${window.location.search}${window.location.hash}` === clean) window.history.replaceState(null, '', clean);
        }, 0);
        return () => clearTimeout(timer);
    }, [storageKey, token, cleanPath]);

    return null;
}
