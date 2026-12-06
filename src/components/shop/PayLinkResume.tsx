"use client";

import { useEffect, useState } from 'react';
import type { Locale } from '@/i18n/config';
import { PAY_TOKEN_KEY, rememberedToken } from '@/lib/orderLinks';
import PayLinkInvalid from './PayLinkInvalid';

/**
 * The pay page after a reload, once its link was taken out of the address. It opens the link kept for this tab with a
 * full page load, so the server reads the link again and the page cleans the address again. A client navigation would
 * put the link in the history, where the marketing tools count page views. Without a kept link it shows that the link
 * is not valid.
 */
export default function PayLinkResume({ locale }: { locale: Locale }) {
    const [missing, setMissing] = useState(false);

    useEffect(() => {
        const token = rememberedToken(PAY_TOKEN_KEY);
        if (token) window.location.replace(`/${locale}/shop/pay/${encodeURIComponent(token)}`);
        // Storage is read only in the browser, so the answer comes after the first render.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        else setMissing(true);
    }, [locale]);

    return missing ? <PayLinkInvalid locale={locale} /> : null;
}
