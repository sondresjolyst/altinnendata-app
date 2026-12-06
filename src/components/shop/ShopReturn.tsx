"use client";

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { PaymentReturn, usePollUntilFinal, type PaymentReturnState } from '@sjolystinnovation/app-kit/payments';
import { localeHref, type Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import { formatOre } from '@/lib/format';
import { fillTemplate } from '@sjolystinnovation/app-kit/ui';
import { useConsent } from '@sjolystinnovation/app-kit/consent';
import { trackPurchaseOnce } from '@/lib/pixelEvents';
import { RETURN_TOKEN_KEY, rememberedToken } from '@/lib/orderLinks';
import { CONSENT_OPTIONS } from '@/lib/consent';
import ShopService, { type OrderStatusInfo } from '@/services/shopService';

const isFinal = (order: OrderStatusInfo | null) => order === null || order.status !== 'Pending';

/** What the buyer sees on coming back from Vipps. It polls the order until Vipps has answered. */
export default function ShopReturn({ locale }: { locale: Locale }) {
    const fromAddress = useSearchParams().get('token');
    // The page takes the token out of the address as it opens, so the first one this component saw is kept. A reload
    // has no token in the address and reads the one kept for this tab.
    const [first] = useState(() => fromAddress ?? rememberedToken(RETURN_TOKEN_KEY));
    const token = fromAddress ?? first;
    const text = getDictionary(locale).shop.return;
    const [loadFailed, setLoadFailed] = useState(false);

    const fetcher = useCallback(async () => {
        if (!token) return null;
        try {
            const order = await ShopService.orderStatus(token);
            setLoadFailed(false);
            return order;
        } catch (error) {
            setLoadFailed(true);
            throw error;
        }
    }, [token]);
    const { data: order, loading, refresh } = usePollUntilFinal(fetcher, isFinal);
    const { marketing } = useConsent(CONSENT_OPTIONS);

    // A Purchase to each marketing pixel once the payment is reserved or taken, once per order and pixel in this browser.
    // A pixel that could not send yet is tried again the next time this effect runs.
    useEffect(() => {
        if (!marketing || !order || (order.status !== 'Reserved' && order.status !== 'Paid')) return;
        // The layout's pixels load in effects of the same commit, which run after this one.
        const timer = setTimeout(() => trackPurchaseOnce(order), 0);
        return () => clearTimeout(timer);
    }, [marketing, order]);

    let state: PaymentReturnState;
    if (!token) state = 'failed';
    else if (loadFailed || (loading && !order)) state = 'pending';
    else if (!order) state = 'failed';
    else if (order.status === 'Reserved' || order.status === 'Paid') state = 'success';
    else if (order.status === 'Pending') state = 'pending';
    else state = 'failed';
    const ended = order?.status === 'Refunded' ? text.refunded : text.failed;

    const builds = localeHref(locale, '/builds');
    const done = order?.status === 'Paid' ? text.paid : text.success;
    const values = { total: formatOre(order?.totalInOre ?? 0, locale), build: order?.buildTitle ?? '', reference: order?.reference ?? '' };
    return (
        <PaymentReturn
            state={state}
            success={{
                title: done.title,
                body: fillTemplate(done.body, values),
                note: fillTemplate(done.note, values),
                href: builds,
                cta: text.toBuilds,
            }}
            pending={{ title: text.pending.title, body: text.pending.body, href: localeHref(locale, '/contact'), cta: text.pending.cta }}
            failed={{ title: ended.title, body: ended.body, href: builds, cta: text.toBuilds }}
            onRefresh={refresh}
            refreshLabel={text.pending.refresh}
        />
    );
}
