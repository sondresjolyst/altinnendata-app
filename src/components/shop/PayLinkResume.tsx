"use client";

import { useEffect, useState } from 'react';
import type { Locale } from '@/i18n/config';
import { entryOrderToken } from '@/lib/orderLinks';
import PayLinkInvalid from './PayLinkInvalid';

/**
 * The pay page after a reload or back and forward, once its link was taken out of the address. It opens the link kept
 * in this history entry with a full page load, so the server reads the link again and the page cleans the address
 * again. Without a kept link it shows that the link is not valid.
 */
export default function PayLinkResume({ locale }: { locale: Locale }) {
    const [missing, setMissing] = useState(false);

    useEffect(() => {
        const open = () => {
            const token = entryOrderToken();
            if (token) window.location.replace(`/${locale}/shop/pay/${encodeURIComponent(token)}`);
            else setMissing(true);
        };
        // The history entry is read only in the browser, so the answer comes after the first render.
        open();
        // Back and forward to another entry of this page keep it mounted, so that entry is read too.
        window.addEventListener('popstate', open);
        return () => window.removeEventListener('popstate', open);
    }, [locale]);

    return missing ? <PayLinkInvalid locale={locale} /> : null;
}
