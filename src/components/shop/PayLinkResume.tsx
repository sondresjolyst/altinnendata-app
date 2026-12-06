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
        const token = entryOrderToken();
        if (token) window.location.replace(`/${locale}/shop/pay/${encodeURIComponent(token)}`);
        // The history entry is read only in the browser, so the answer comes after the first render.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        else setMissing(true);
    }, [locale]);

    return missing ? <PayLinkInvalid locale={locale} /> : null;
}
