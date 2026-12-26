import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { StrictMode, useInsertionEffect } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MetaPixel, TikTokPixel, setConsent } from '@sjolystinnovation/app-kit/consent';
import ShopReturnPage from '@/app/[locale]/shop/return/page';
import PayLinkPage from '@/app/[locale]/shop/pay/[token]/page';
import PayLinkResumePage from '@/app/[locale]/shop/pay/page';
import ShopService, { type OrderStatusInfo, type PayLinkInfo } from '@/services/shopService';
import { publicGet } from '@/lib/publicApi';
import { CONSENT_OPTIONS } from '@/lib/consent';

/**
 * A stand-in for the Next.js router's address. usePathname and useSearchParams follow it, and only a replaceState
 * without `__NA` in its state changes it, as the router's patch of replaceState does.
 */
const router = vi.hoisted(() => {
    let url = '/';
    const listeners = new Set<() => void>();
    return {
        get url() { return url; },
        set(next: string) {
            url = next;
            for (const listener of listeners) listener();
        },
        subscribe(listener: () => void) {
            listeners.add(listener);
            return () => { listeners.delete(listener); };
        },
    };
});

vi.mock('next/navigation', async importActual => {
    const { useSyncExternalStore } = await import('react');
    const useUrl = () => new URL(useSyncExternalStore(router.subscribe, () => router.url), 'http://localhost:3000');
    return {
        ...(await importActual<typeof import('next/navigation')>()),
        useSearchParams: () => useUrl().searchParams,
        usePathname: () => useUrl().pathname,
    };
});
vi.mock('@/services/shopService', () => ({ default: { orderStatus: vi.fn(), payWithLink: vi.fn() } }));
vi.mock('@/lib/publicApi', () => ({ publicGet: vi.fn() }));

const TOKEN = 'FAKE123abcDEF456';
const OLDER = 'OLDER789ghiJKL012';
const META = '123456789012345';
const TIKTOK = 'C4A1B2C3D4E5F6G7H8I9';
const ORIGIN = 'http://localhost:3000';

const reserved: OrderStatusInfo = { status: 'Reserved', reference: 'AID-000123-9C0D1E2F', buildTitle: 'Gaming PC', totalInOre: 1299000, deliveryMethod: 'Shipping', buildSlug: 'gaming-pc' };
const paid: OrderStatusInfo = { ...reserved, status: 'Paid', reference: 'AID-000099-1A2B3C4D' };
const link: PayLinkInfo = { reference: 'AID-000007-1A2B3C4D', buildTitle: 'Spillmaskin', totalInOre: 1299000, expiresAt: '2026-10-23T12:30:00Z', locale: 'no' };

const orderStatus = vi.mocked(ShopService.orderStatus);
const payWithLink = vi.mocked(ShopService.payWithLink);

const nativeReplaceState = History.prototype.replaceState;
const nativePushState = History.prototype.pushState;

/** The router's own keys in a history entry, as its HistoryUpdater writes them. */
const ROUTER_KEYS = { __NA: true, __PRIVATE_NEXTJS_INTERNALS_TREE: 'tree' };

/** Patches replaceState as the Next.js router does once it has mounted. */
function patchReplaceState() {
    window.history.replaceState = function replaceState(this: History, data: unknown, unused: string, url?: string | URL | null) {
        const state = (data ?? {}) as Record<string, unknown>;
        if (state.__NA) return nativeReplaceState.call(this, data, unused, url);
        const current = (window.history.state ?? {}) as Record<string, unknown>;
        const next = { ...state, ...(current.__NA ? { __NA: current.__NA, __PRIVATE_NEXTJS_INTERNALS_TREE: current.__PRIVATE_NEXTJS_INTERNALS_TREE } : {}) };
        if (url) {
            const target = new URL(url, window.location.href);
            router.set(`${target.pathname}${target.search}${target.hash}`);
        }
        return nativeReplaceState.call(this, next, unused, url);
    };
}

/** Opens `path` as a full page load would: a new entry with the router's keys and `extra` in its state. */
function openAt(path: string, extra: Record<string, unknown> = {}) {
    nativeReplaceState.call(window.history, { ...ROUTER_KEYS, ...extra }, '', path);
    router.set(path);
}

/** A client navigation within the document: the router pushes a new entry with its own keys. */
function navigateTo(path: string) {
    nativePushState.call(window.history, { ...ROUTER_KEYS }, '', path);
    router.set(path);
}

/** Lets the timers and the promises of one render run. */
const tick = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); });

const returnPage = () => ShopReturnPage({ params: Promise.resolve({ locale: 'no' }) });
const payPage = (token = TOKEN) => PayLinkPage({ params: Promise.resolve({ locale: 'no', token }) });
const resumePage = () => PayLinkResumePage({ params: Promise.resolve({ locale: 'no' }) });
const entryToken = () => (window.history.state as { orderToken?: string } | null)?.orderToken;

/** The address at the moment each script from another site was added to the page. */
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
    setConsent({ marketing: true, ...CONSENT_OPTIONS });
    orderStatus.mockReset().mockImplementation(token => Promise.resolve(token === OLDER ? paid : reserved));
    payWithLink.mockReset().mockResolvedValue({ redirectUrl: 'https://vipps.test/pay', token: 'abc' });
    vi.mocked(publicGet).mockReset().mockResolvedValue(link);
    pixelLoads = [];
    recordPixelLoads();
    patchReplaceState();
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete (window.history as Partial<History>).replaceState;
    nativeReplaceState.call(window.history, null, '', '/');
    router.set('/');
});

describe('the return page address', () => {
    it.each([
        ['before the page in the tree', true],
        ['after the page, as in the layout', false],
    ])('is clean before the layout scripts load with consent given, with them %s', async (_, pixelsFirst) => {
        openAt(`/no/shop/return?token=${TOKEN}`);
        const page = await returnPage();

        render(pixelsFirst ? <>{pixels()}{page}</> : <>{page}{pixels()}</>);
        await bothPixelsStarted();

        for (const load of pixelLoads) expect(load.href).toBe(`${ORIGIN}/no/shop/return`);
        expect(window.location.href).toBe(`${ORIGIN}/no/shop/return`);
        expect(entryToken()).toBe(TOKEN);
        await waitFor(() => expect(orderStatus).toHaveBeenCalledWith(TOKEN));
        expect(await screen.findByRole('heading', { name: 'Betalingen er reservert' })).toBeInTheDocument();
    });

    it('tells the router the clean address, keeping its own keys and the token in the entry', async () => {
        openAt(`/no/shop/return?token=${TOKEN}`);

        render(await returnPage());
        await tick();

        expect(router.url).toBe('/no/shop/return');
        expect(window.history.state).toEqual({ ...ROUTER_KEYS, orderToken: TOKEN });
    });

    it('keeps other query parameters and the hash', async () => {
        openAt(`/no/shop/return?token=${TOKEN}&utm_source=vipps#top`);

        render(await returnPage());
        await tick();

        expect(window.location.href).toBe(`${ORIGIN}/no/shop/return?utm_source=vipps#top`);
        expect(router.url).toBe('/no/shop/return?utm_source=vipps#top');
    });

    it('shows the order kept in the entry after a reload', async () => {
        openAt('/no/shop/return', { orderToken: TOKEN });

        render(await returnPage());

        await waitFor(() => expect(orderStatus).toHaveBeenCalledWith(TOKEN));
        expect(await screen.findByRole('heading', { name: 'Betalingen er reservert' })).toBeInTheDocument();
    });

    it('shows the failed state for the address without a token and nothing in the entry', async () => {
        openAt('/no/shop/return');

        render(await returnPage());

        expect(await screen.findByRole('heading', { name: 'Betalingen ble ikke fullført' })).toBeInTheDocument();
        expect(orderStatus).not.toHaveBeenCalled();
    });

    it('cleans a new token that reaches the open page and shows its order', async () => {
        openAt(`/no/shop/return?token=${OLDER}`);
        render(await returnPage());
        expect(await screen.findByRole('heading', { name: 'Betalingen er gjennomført' })).toBeInTheDocument();

        act(() => navigateTo(`/no/shop/return?token=${TOKEN}`));
        await tick();

        expect(window.location.href).toBe(`${ORIGIN}/no/shop/return`);
        expect(router.url).toBe('/no/shop/return');
        expect(entryToken()).toBe(TOKEN);
        expect(await screen.findByRole('heading', { name: 'Betalingen er reservert' })).toBeInTheDocument();
    });

    it('shows the older order on back to an older entry, and the newer one on forward, never the other entry\'s order', async () => {
        openAt(`/no/shop/return?token=${OLDER}`);
        render(await returnPage());
        expect(await screen.findByRole('heading', { name: 'Betalingen er gjennomført' })).toBeInTheDocument();
        act(() => navigateTo(`/no/shop/return?token=${TOKEN}`));
        expect(await screen.findByRole('heading', { name: 'Betalingen er reservert' })).toBeInTheDocument();
        expect(orderStatus.mock.calls).toEqual([[OLDER], [TOKEN]]);

        // The answer for the older entry waits, so the page has to show pending, not the newer order.
        let answerOlder!: (order: OrderStatusInfo) => void;
        orderStatus.mockImplementationOnce(() => new Promise(resolve => { answerOlder = resolve; }));
        await act(async () => {
            window.history.back();
            await new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
        });
        await tick();

        expect(entryToken()).toBe(OLDER);
        expect(screen.queryByRole('heading', { name: 'Betalingen er reservert' })).not.toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Venter på Vipps' })).toBeInTheDocument();
        expect(orderStatus.mock.calls).toEqual([[OLDER], [TOKEN], [OLDER]]);

        await act(async () => { answerOlder(paid); });
        expect(await screen.findByRole('heading', { name: 'Betalingen er gjennomført' })).toBeInTheDocument();

        let answerNewer!: (order: OrderStatusInfo) => void;
        orderStatus.mockImplementationOnce(() => new Promise(resolve => { answerNewer = resolve; }));
        await act(async () => {
            window.history.forward();
            await new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
        });
        await tick();

        expect(screen.queryByRole('heading', { name: 'Betalingen er gjennomført' })).not.toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Venter på Vipps' })).toBeInTheDocument();

        await act(async () => { answerNewer(reserved); });
        expect(await screen.findByRole('heading', { name: 'Betalingen er reservert' })).toBeInTheDocument();
        expect(orderStatus.mock.calls).toEqual([[OLDER], [TOKEN], [OLDER], [TOKEN]]);
    });

    it('tells the router the clean address under StrictMode, which runs the effects twice', async () => {
        openAt(`/no/shop/return?token=${TOKEN}`);

        render(<StrictMode>{await returnPage()}</StrictMode>);
        await tick();

        expect(window.location.href).toBe(`${ORIGIN}/no/shop/return`);
        expect(router.url).toBe('/no/shop/return');
        expect(window.history.state).toEqual({ ...ROUTER_KEYS, orderToken: TOKEN });
    });

    it('is clean after the router writes its address with the token in an insertion effect of the same commit', async () => {
        openAt(`/no/shop/return?token=${TOKEN}`);
        // Stands in for the router's HistoryUpdater, which writes its canonical address as the page hydrates.
        function HistoryUpdater() {
            useInsertionEffect(() => {
                nativeReplaceState.call(window.history, { ...ROUTER_KEYS }, '', `/no/shop/return?token=${TOKEN}`);
            }, []);
            return null;
        }

        render(<><HistoryUpdater />{await returnPage()}</>);

        expect(window.location.href).toBe(`${ORIGIN}/no/shop/return`);
        expect(entryToken()).toBe(TOKEN);
    });

    it.each([
        ['an empty token before the real one', `?token=&token=${TOKEN}`, '', TOKEN],
        ['the token twice', `?token=${TOKEN}&token=${OLDER}`, '', TOKEN],
        ['an empty token among other parameters', `?a=1&token=&b=2&token=${TOKEN}`, '?a=1&b=2', TOKEN],
    ])('takes the first token that is not empty and removes every token parameter, with %s', async (_, query, rest, kept) => {
        openAt(`/no/shop/return${query}`);

        render(await returnPage());
        await tick();

        expect(window.location.href).toBe(`${ORIGIN}/no/shop/return${rest}`);
        expect(entryToken()).toBe(kept);
        await waitFor(() => expect(orderStatus).toHaveBeenCalledWith(kept));
        expect(orderStatus).toHaveBeenCalledTimes(1);
    });

    it('removes an empty token parameter and shows the failed state', async () => {
        openAt('/no/shop/return?token=&utm_source=vipps');

        render(await returnPage());

        expect(await screen.findByRole('heading', { name: 'Betalingen ble ikke fullført' })).toBeInTheDocument();
        expect(window.location.href).toBe(`${ORIGIN}/no/shop/return?utm_source=vipps`);
        expect(entryToken()).toBeUndefined();
        expect(orderStatus).not.toHaveBeenCalled();
    });
});

describe('the pay page address', () => {
    it.each([
        ['before the page in the tree', true],
        ['after the page, as in the layout', false],
    ])('is clean before the layout scripts load with consent given, with them %s', async (_, pixelsFirst) => {
        openAt(`/no/shop/pay/${TOKEN}`);
        const page = await payPage();

        render(pixelsFirst ? <>{pixels()}{page}</> : <>{page}{pixels()}</>);
        await bothPixelsStarted();

        for (const load of pixelLoads) expect(load.href).toBe(`${ORIGIN}/no/shop/pay`);
        expect(window.location.href).toBe(`${ORIGIN}/no/shop/pay`);
        expect(entryToken()).toBe(TOKEN);
    });

    it('tells the router the clean address, so the language links follow it', async () => {
        openAt(`/no/shop/pay/${TOKEN}`);

        render(await payPage());
        await tick();

        expect(router.url).toBe('/no/shop/pay');
        expect(window.history.state).toEqual({ ...ROUTER_KEYS, orderToken: TOKEN });
    });

    it('pays with the token from the page after the address is clean', async () => {
        openAt(`/no/shop/pay/${TOKEN}`);
        render(await payPage());
        await tick();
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
        expect(window.location.href).toBe(`${ORIGIN}/no/shop/pay`);
        expect(screen.getByRole('heading', { name: 'Lenken er ikke gyldig lenger. Ta kontakt med oss.' })).toBeInTheDocument();
    });
});

describe('the pay page without the link in the address', () => {
    function stubReplace() {
        const replace = vi.fn();
        vi.stubGlobal('location', { ...window.location, replace });
        return replace;
    }

    it('opens the link kept in the entry with a full page load after a reload', async () => {
        openAt('/no/shop/pay', { orderToken: 'a/b?c' });
        const replace = stubReplace();

        render(await resumePage());

        await waitFor(() => expect(replace).toHaveBeenCalledWith('/no/shop/pay/a%2Fb%3Fc'));
        expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    });

    it('opens the older link on back to an older entry while the page stays mounted', async () => {
        openAt('/no/shop/pay', { orderToken: OLDER });
        nativePushState.call(window.history, { ...ROUTER_KEYS }, '', '/no/shop/pay');
        const replace = stubReplace();
        render(await resumePage());
        expect(await screen.findByRole('heading', { name: 'Lenken er ikke gyldig lenger. Ta kontakt med oss.' })).toBeInTheDocument();
        expect(replace).not.toHaveBeenCalled();

        await act(async () => {
            window.history.back();
            await new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
        });

        expect(replace).toHaveBeenCalledTimes(1);
        expect(replace).toHaveBeenCalledWith(`/no/shop/pay/${OLDER}`);
    });

    it('says the link is not valid for an entry without a link', async () => {
        openAt('/no/shop/pay');
        const replace = stubReplace();

        render(await resumePage());

        expect(await screen.findByRole('heading', { name: 'Lenken er ikke gyldig lenger. Ta kontakt med oss.' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Kontakt oss' })).toHaveAttribute('href', '/no/contact');
        expect(replace).not.toHaveBeenCalled();
    });

    it('stays out of search results', async () => {
        const { generateMetadata } = await import('@/app/[locale]/shop/pay/page');

        expect((await generateMetadata({ params: Promise.resolve({ locale: 'no' }) })).robots).toEqual({ index: false, follow: false });
    });
});

describe('the order page paths in the source', () => {
    const SRC = join(process.cwd(), 'src');
    const TESTS = join(SRC, 'tests');

    /** Every source file under src, without the tests directory. */
    function sourceFiles(dir: string): string[] {
        return readdirSync(dir).flatMap(name => {
            const path = join(dir, name);
            if (statSync(path).isDirectory()) return path === TESTS ? [] : sourceFiles(path);
            return /\.(ts|tsx|js|jsx|mdx)$/.test(name) ? [path] : [];
        });
    }

    /**
     * The files that may name the order pages: the two route pages, the API paths in the shop service, the component
     * that cleans the address, the pay page that opens its link again with a full page load, and the error report that
     * masks the payment token before it is logged. A new file that names
     * them, such as a link in the app, has to be looked at first, since the pages are meant to be opened by a full
     * page load.
     */
    const ALLOWED = [
        'app/[locale]/shop/pay/[token]/page.tsx',
        'app/[locale]/shop/return/page.tsx',
        'components/shop/CleanOrderAddress.tsx',
        'components/shop/PayLinkResume.tsx',
        'lib/clientError.ts',
        'services/shopService.ts',
    ];

    it('are named only in the files that are allowed to', () => {
        const naming = sourceFiles(SRC)
            .filter(file => /shop\/(pay|return)/.test(readFileSync(file, 'utf8')))
            .map(file => relative(SRC, file).split(sep).join('/'))
            .sort();

        expect(naming).toEqual([...ALLOWED].sort());
    });
});
