import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MetaPixel, TikTokPixel, setConsent } from '@sjolystinnovation/app-kit/consent';
import ShopReturnPage from '@/app/[locale]/shop/return/page';
import PayLinkPage from '@/app/[locale]/shop/pay/[token]/page';
import PayLinkResumePage from '@/app/[locale]/shop/pay/page';
import ShopService, { type OrderStatusInfo, type PayLinkInfo } from '@/services/shopService';
import { publicGet } from '@/lib/publicApi';
import { CONSENT_OPTIONS } from '@/lib/consent';
import { PAY_TOKEN_KEY, RETURN_TOKEN_KEY } from '@/lib/orderLinks';

// The router hooks follow the address, as Next.js keeps them in step with replaceState.
vi.mock('next/navigation', async importActual => ({
    ...(await importActual<typeof import('next/navigation')>()),
    useSearchParams: () => new URLSearchParams(window.location.search),
    usePathname: () => window.location.pathname,
}));
vi.mock('@/services/shopService', () => ({ default: { orderStatus: vi.fn(), payWithLink: vi.fn() } }));
vi.mock('@/lib/publicApi', () => ({ publicGet: vi.fn() }));

const TOKEN = 'FAKE123abcDEF456';
const META = '123456789012345';
const TIKTOK = 'C4A1B2C3D4E5F6G7H8I9';

const order: OrderStatusInfo = { status: 'Reserved', reference: 'AID-000123-9C0D1E2F', buildTitle: 'Gaming PC', totalInOre: 1299000, deliveryMethod: 'Shipping', buildSlug: 'gaming-pc' };
const link: PayLinkInfo = { reference: 'AID-000007-1A2B3C4D', buildTitle: 'Spillmaskin', totalInOre: 1299000, expiresAt: '2026-10-23T12:30:00Z', locale: 'no' };

const orderStatus = vi.mocked(ShopService.orderStatus);
const payWithLink = vi.mocked(ShopService.payWithLink);

/**
 * The address at the moment each pixel script was added. Each pixel adds its script and queues its first page view in
 * the same call, so this is the address that page view carries.
 */
let pixelLoads: { src: string; href: string }[] = [];

function recordPixelLoads() {
    const record = (node: unknown) => {
        if (node instanceof HTMLScriptElement && /facebook\.net|tiktok\.com/.test(node.src)) pixelLoads.push({ src: node.src, href: window.location.href });
    };
    const append = Node.prototype.appendChild;
    const insert = Node.prototype.insertBefore;
    vi.spyOn(Node.prototype, 'appendChild').mockImplementation(function <T extends Node>(this: Node, node: T) {
        record(node);
        return append.call(this, node) as T;
    });
    vi.spyOn(Node.prototype, 'insertBefore').mockImplementation(function <T extends Node>(this: Node, node: T, child: Node | null) {
        record(node);
        return insert.call(this, node, child) as T;
    });
}

type PixelWindow = Window & { fbq?: { queue: unknown[][] }; _fbq?: unknown; ttq?: unknown[][]; TiktokAnalyticsObject?: unknown };

/** The first page views the pixels queued. */
const pageViews = () => {
    const w = window as PixelWindow;
    return {
        meta: (w.fbq?.queue ?? []).filter(call => call[0] === 'track' && call[1] === 'PageView'),
        tiktok: (w.ttq ?? []).filter(call => Array.isArray(call) && call[0] === 'page'),
    };
};

const pixels = () => (
    <>
        <MetaPixel {...CONSENT_OPTIONS} pixelId={META} />
        <TikTokPixel {...CONSENT_OPTIONS} pixelId={TIKTOK} />
    </>
);

const openAt = (path: string) => window.history.replaceState(null, '', path);
const returnPage = () => ShopReturnPage({ params: Promise.resolve({ locale: 'no' }) });
const payPage = (token = TOKEN) => PayLinkPage({ params: Promise.resolve({ locale: 'no', token }) });
const resumePage = () => PayLinkResumePage({ params: Promise.resolve({ locale: 'no' }) });

/** Waits until both pixels have loaded and queued their first page view. */
async function bothPixelsStarted() {
    await waitFor(() => expect(pixelLoads).toHaveLength(2));
    await waitFor(() => {
        expect(pageViews().meta).toHaveLength(1);
        expect(pageViews().tiktok).toHaveLength(1);
    });
}

beforeEach(() => {
    const w = window as PixelWindow;
    delete w.fbq;
    delete w._fbq;
    delete w.ttq;
    delete w.TiktokAnalyticsObject;
    for (const script of document.querySelectorAll('script')) script.remove();
    window.localStorage.clear();
    window.sessionStorage.clear();
    setConsent({ marketing: true, ...CONSENT_OPTIONS });
    orderStatus.mockReset().mockResolvedValue(order);
    payWithLink.mockReset().mockResolvedValue({ redirectUrl: 'https://vipps.test/pay', token: 'abc' });
    vi.mocked(publicGet).mockReset().mockResolvedValue(link);
    pixelLoads = [];
    recordPixelLoads();
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    openAt('/');
});

describe('the return page address', () => {
    it.each([
        ['before the page in the tree', true],
        ['after the page, as in the layout', false],
    ])('is clean before the pixels load with consent given, with the pixels %s', async (_, pixelsFirst) => {
        openAt(`/no/shop/return?token=${TOKEN}`);
        const page = await returnPage();

        render(pixelsFirst ? <>{pixels()}{page}</> : <>{page}{pixels()}</>);
        await bothPixelsStarted();

        for (const load of pixelLoads) expect(load.href).toBe('http://localhost:3000/no/shop/return');
        expect(window.location.href).toBe('http://localhost:3000/no/shop/return');
        expect(window.sessionStorage.getItem(RETURN_TOKEN_KEY)).toBe(TOKEN);
        await waitFor(() => expect(orderStatus).toHaveBeenCalledWith(TOKEN));
        expect(await screen.findByRole('heading', { name: 'Betalingen er reservert' })).toBeInTheDocument();
    });

    it('keeps other query parameters and the hash', async () => {
        openAt(`/no/shop/return?token=${TOKEN}&utm_source=vipps#top`);

        render(await returnPage());

        await waitFor(() => expect(window.location.href).toBe('http://localhost:3000/no/shop/return?utm_source=vipps#top'));
    });

    it('polls with the token kept for the tab after a reload', async () => {
        window.sessionStorage.setItem(RETURN_TOKEN_KEY, TOKEN);
        openAt('/no/shop/return');

        render(await returnPage());

        await waitFor(() => expect(orderStatus).toHaveBeenCalledWith(TOKEN));
        expect(await screen.findByRole('heading', { name: 'Betalingen er reservert' })).toBeInTheDocument();
        expect(window.location.href).toBe('http://localhost:3000/no/shop/return');
    });

    it('takes a new token from the address over the one kept for the tab', async () => {
        window.sessionStorage.setItem(RETURN_TOKEN_KEY, 'OLDTOKEN');
        openAt(`/no/shop/return?token=${TOKEN}`);

        render(await returnPage());

        await waitFor(() => expect(orderStatus).toHaveBeenCalledWith(TOKEN));
        expect(orderStatus).not.toHaveBeenCalledWith('OLDTOKEN');
        expect(window.sessionStorage.getItem(RETURN_TOKEN_KEY)).toBe(TOKEN);
    });

    it('still cleans the address and polls with the token when storage throws', async () => {
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
        openAt(`/no/shop/return?token=${TOKEN}`);

        render(<>{pixels()}{await returnPage()}</>);
        await waitFor(() => expect(pixelLoads).toHaveLength(2));

        for (const load of pixelLoads) expect(load.href).not.toContain(TOKEN);
        expect(window.location.href).toBe('http://localhost:3000/no/shop/return');
        await waitFor(() => expect(orderStatus).toHaveBeenCalledWith(TOKEN));
        // The poll goes on after the token left the address.
        await waitFor(() => expect(screen.getByRole('heading', { name: 'Betalingen er reservert' })).toBeInTheDocument());
    });

    it('shows the failed state on a reload when storage throws, since no token is left', async () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
        openAt('/no/shop/return');

        render(await returnPage());

        expect(await screen.findByRole('heading', { name: 'Betalingen ble ikke fullført' })).toBeInTheDocument();
        expect(orderStatus).not.toHaveBeenCalled();
    });
});

describe('the pay page address', () => {
    it.each([
        ['before the page in the tree', true],
        ['after the page, as in the layout', false],
    ])('is clean before the pixels load with consent given, with the pixels %s', async (_, pixelsFirst) => {
        openAt(`/no/shop/pay/${TOKEN}`);
        const page = await payPage();

        render(pixelsFirst ? <>{pixels()}{page}</> : <>{page}{pixels()}</>);
        await bothPixelsStarted();

        for (const load of pixelLoads) expect(load.href).toBe('http://localhost:3000/no/shop/pay');
        expect(window.location.href).toBe('http://localhost:3000/no/shop/pay');
        expect(window.sessionStorage.getItem(PAY_TOKEN_KEY)).toBe(TOKEN);
    });

    it('pays with the token from the page after the address is clean', async () => {
        openAt(`/no/shop/pay/${TOKEN}`);
        render(await payPage());
        await waitFor(() => expect(window.location.href).toBe('http://localhost:3000/no/shop/pay'));
        vi.stubGlobal('location', { ...window.location, assign: vi.fn() });

        await userEvent.click(screen.getByRole('button', { name: 'Betal med Vipps' }));

        await waitFor(() => expect(payWithLink).toHaveBeenCalledWith(TOKEN));
    });

    it('also cleans the address of a link that is not valid', async () => {
        vi.mocked(publicGet).mockResolvedValue(null);
        openAt(`/no/shop/pay/${TOKEN}`);

        render(<>{pixels()}{await payPage()}</>);
        await waitFor(() => expect(pixelLoads).toHaveLength(2));

        for (const load of pixelLoads) expect(load.href).not.toContain(TOKEN);
        expect(window.location.href).toBe('http://localhost:3000/no/shop/pay');
        expect(screen.getByRole('heading', { name: 'Lenken er ikke gyldig lenger. Ta kontakt med oss.' })).toBeInTheDocument();
    });

    it('still cleans the address when storage throws', async () => {
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
        openAt(`/no/shop/pay/${TOKEN}`);

        render(<>{pixels()}{await payPage()}</>);
        await waitFor(() => expect(pixelLoads).toHaveLength(2));

        for (const load of pixelLoads) expect(load.href).not.toContain(TOKEN);
        expect(window.location.href).toBe('http://localhost:3000/no/shop/pay');
    });
});

describe('the pay page after a reload', () => {
    it('opens the link kept for the tab with a full page load', async () => {
        const replace = vi.fn();
        vi.stubGlobal('location', { ...window.location, replace });
        window.sessionStorage.setItem(PAY_TOKEN_KEY, 'a/b?c');

        render(await resumePage());

        await waitFor(() => expect(replace).toHaveBeenCalledWith('/no/shop/pay/a%2Fb%3Fc'));
        expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    });

    it('says the link is not valid when the tab kept none', async () => {
        render(await resumePage());

        expect(await screen.findByRole('heading', { name: 'Lenken er ikke gyldig lenger. Ta kontakt med oss.' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Kontakt oss' })).toHaveAttribute('href', '/no/contact');
    });

    it('says the link is not valid when storage throws', async () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });

        render(await resumePage());

        expect(await screen.findByRole('heading', { name: 'Lenken er ikke gyldig lenger. Ta kontakt med oss.' })).toBeInTheDocument();
    });

    it('stays out of search results', async () => {
        const { generateMetadata } = await import('@/app/[locale]/shop/pay/page');

        expect((await generateMetadata({ params: Promise.resolve({ locale: 'no' }) })).robots).toEqual({ index: false, follow: false });
    });
});
