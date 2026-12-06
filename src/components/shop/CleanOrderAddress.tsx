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
 * before the passive effects of the page and the layout. The order pages are meant to be opened by a full page load,
 * from an email or from Vipps, so no link in the app goes to them. It renders nothing.
 */
export default function CleanOrderAddress({ token, cleanPath }: CleanOrderAddressProps) {
    const cleaned = useRef<CleanedAddress | null>(null);

    useLayoutEffect(() => {
        cleaned.current = cleanOrderAddress(token, cleanPath);
    }, [token, cleanPath]);

    useEffect(() => {
        if (cleaned.current === null) return;
        return syncRouter(cleaned.current);
    }, [token, cleanPath]);

    return null;
}
