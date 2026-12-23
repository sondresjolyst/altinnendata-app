"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { PaymentReturn, usePollUntilFinal, type PaymentReturnState } from '@sjolystinnovation/app-kit/payments';
import { localeHref, type Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import { formatOre } from '@/lib/format';
import { fillTemplate } from '@sjolystinnovation/app-kit/ui';
import { useConsent } from '@sjolystinnovation/app-kit/consent';
import { trackPurchaseOnce } from '@/lib/pixelEvents';
import { cleanOrderAddress, entryOrderToken, queryToken, syncRouter } from '@/lib/orderLinks';
import { CONSENT_OPTIONS } from '@/lib/consent';
import { checkBuildPages } from '@/lib/buildPagesCheck';
import ShopService, { type OrderStatusInfo } from '@/services/shopService';

/** An answer of the poll, with the token it was asked for, so an answer for another entry is never shown. */
interface Answer {
    token: string;
    order: OrderStatusInfo | null;
}

const isFinal = (answer: Answer | null) => answer === null || answer.order === null || answer.order.status !== 'Pending';

/** What the buyer sees on coming back from Vipps. It polls the order until Vipps has answered. */
export default function ShopReturn({ locale }: { locale: Locale }) {
    const fromAddress = queryToken(useSearchParams());
    // The page moves the token from the address into the history entry as it opens. A reload, or back and forward,
    // finds it there. Null until the entry is read, which happens in an effect, after hydration.
    const [kept, setKept] = useState<string | null>(null);
    const [read, setRead] = useState(false);
    const token = fromAddress ?? kept;

    // A new token in the address while the page is open is moved too, as on the first load.
    useLayoutEffect(() => {
        if (!fromAddress) return;
        const cleaned = cleanOrderAddress();
        return cleaned ? syncRouter(cleaned) : undefined;
    }, [fromAddress]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setKept(fromAddress ?? entryOrderToken());
        setRead(true);
    }, [fromAddress]);

    // Back and forward within the page keep the address, so the entry is read again.
    useEffect(() => {
        const onPopState = () => setKept(entryOrderToken());
        window.addEventListener('popstate', onPopState);
        return () => window.removeEventListener('popstate', onPopState);
    }, []);
    const text = getDictionary(locale).shop.return;
    const [loadFailed, setLoadFailed] = useState(false);

    const fetcher = useCallback(async (): Promise<Answer | null> => {
        if (!token) return null;
        try {
            const order = await ShopService.orderStatus(token);
            setLoadFailed(false);
            return { token, order };
        } catch (error) {
            setLoadFailed(true);
            throw error;
        }
    }, [token]);
    const { data, refresh } = usePollUntilFinal(fetcher, isFinal);
    // Until the answer for this token has come, an answer for an earlier one counts as none.
    const answer = data !== null && data.token === token ? data : null;
    const order = answer?.order ?? null;
    // The poll starts with the token of the first render. A token found later, or another one after back or forward,
    // starts it again, and the page waits for that answer.
    const [polled, setPolled] = useState(token);
    useEffect(() => {
        if (token === polled) return;
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setPolled(token);
        refresh();
    }, [token, polled, refresh]);
    // The cached build pages may still show the build as it was before the payment. The order's build is checked once
    // when its first answer comes, and once more when Vipps has answered, if the first answer was still pending.
    const checkedBuild = useRef<string | null>(null);
    useEffect(() => {
        const slug = answer?.order?.buildSlug;
        if (!answer || !slug) return;
        const key = `${answer.token}:${answer.order?.status === 'Pending' ? 'pending' : 'final'}`;
        if (checkedBuild.current === key) return;
        checkedBuild.current = key;
        checkBuildPages(slug);
    }, [answer]);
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
    if (!token) state = read ? 'failed' : 'pending';
    else if (token !== polled || loadFailed || !answer) state = 'pending';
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
