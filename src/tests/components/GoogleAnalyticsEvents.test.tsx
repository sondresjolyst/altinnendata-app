import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { StrictMode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setConsent } from '@sjolystinnovation/app-kit/consent';
import { auth, navigation, resetTestMocks } from '@sjolystinnovation/app-kit/testing';
import { nbCredentialsFormStrings as form } from '@sjolystinnovation/app-kit/locales/nb';
import BuildsPage from '@/app/[locale]/builds/page';
import Login from '@/app/[locale]/(auth)/login/page';
import BuildListAnalytics from '@/components/BuildListAnalytics';
import PayLinkButton from '@/components/shop/PayLinkButton';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { publicGet } from '@/lib/publicApi';
import { CONSENT_OPTIONS } from '@/lib/consent';
import type { BuildSummary } from '@/services/buildService';
import { acceptGoogleAnalytics, gaEvents, mountGoogleAnalytics, resetPixel } from '../pixel';

vi.mock('next-auth/react', async () => (await import('@sjolystinnovation/app-kit/testing')).nextAuthMock());
vi.mock('next/navigation', async () => (await import('@sjolystinnovation/app-kit/testing')).nextNavigationMock());
vi.mock('sonner', async () => (await import('@sjolystinnovation/app-kit/testing')).toastMock());
vi.mock('@/lib/publicApi', () => ({ publicGet: vi.fn() }));
const shop = vi.hoisted(() => ({ payWithLink: vi.fn() }));
vi.mock('@/services/shopService', () => ({ default: shop }));

/** Lets the timers and the promises of one render run. */
const tick = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); });

const summary = (slug: string, title: string, availability: BuildSummary['availability'], priceNok: number | null, id: number) =>
    ({ id, slug, title, availability, priceNok, published: true, summary: null, coverImageId: null, buildClass: null }) as BuildSummary;

// The API's order. The page shows Available first, then Reserved, then Sold.
const BUILDS = [
    summary('sold-pc', 'Solgt PC', 'Sold', 7990, 1),
    summary('gaming-pc', 'Gaming PC', 'Available', 12990, 2),
    summary('office-pc', 'Kontor-PC', 'Reserved', null, 3),
];

const LIST = { item_list_id: 'builds', item_list_name: 'Builds' };
const SHOWN_ITEMS = [
    { item_id: 'gaming-pc', item_name: 'Gaming PC', price: 12990, index: 0, quantity: 1 },
    { item_id: 'office-pc', item_name: 'Kontor-PC', index: 1, quantity: 1 },
    { item_id: 'sold-pc', item_name: 'Solgt PC', price: 7990, index: 2, quantity: 1 },
];

const buildsPage = async () => {
    vi.mocked(publicGet).mockResolvedValue(BUILDS);
    return BuildsPage({ params: Promise.resolve({ locale: 'no' }) });
};

/** Clicks a card without following the link, which jsdom cannot do. Returns whether the link was still followed. */
function clickCard(name: string): boolean {
    const link = screen.getByRole('link', { name: new RegExp(name) });
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    let followed = false;
    link.addEventListener('click', event => {
        followed = !event.defaultPrevented;
        event.preventDefault();
    });
    fireEvent(link, click);
    return followed;
}

beforeEach(() => {
    resetTestMocks();
    resetPixel();
    shop.payWithLink.mockReset();
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('view_item_list on the builds overview', () => {
    it('sends the builds in the order shown, once, with the list ID and name', async () => {
        acceptGoogleAnalytics();

        const { rerender } = render(await buildsPage());
        await tick();
        rerender(await buildsPage());
        await tick();

        expect(gaEvents()).toEqual([['event', 'view_item_list', { ...LIST, items: SHOWN_ITEMS }]]);
    });

    it('sends it once under StrictMode', async () => {
        acceptGoogleAnalytics();

        render(<StrictMode>{await buildsPage()}</StrictMode>);
        await tick();

        expect(gaEvents().filter(event => event[1] === 'view_item_list')).toHaveLength(1);
    });

    it('sends nothing without consent, and once when the visitor accepts on the page', async () => {
        mountGoogleAnalytics();
        render(await buildsPage());
        await tick();
        expect(gaEvents()).toEqual([]);

        act(() => { setConsent({ marketing: true, ...CONSENT_OPTIONS }); });
        await tick();

        expect(gaEvents().map(event => event[1])).toEqual(['view_item_list']);
    });

    it('sends it again for a new mount, such as a client navigation back to the list', async () => {
        acceptGoogleAnalytics();
        const items = [{ slug: 'gaming-pc', title: 'Gaming PC', priceNok: 12990 }];

        const first = render(<BuildListAnalytics builds={items}><p>list</p></BuildListAnalytics>);
        await tick();
        first.unmount();
        render(<BuildListAnalytics builds={items}><p>list</p></BuildListAnalytics>);
        await tick();

        expect(gaEvents().map(event => event[1])).toEqual(['view_item_list', 'view_item_list']);
    });
});

describe('select_item on the builds overview', () => {
    it('sends the clicked build with its index in the list, without holding up the link', async () => {
        acceptGoogleAnalytics();
        render(await buildsPage());
        await tick();

        expect(clickCard('Kontor-PC')).toBe(true);

        expect(gaEvents().slice(1)).toEqual([
            ['event', 'select_item', { ...LIST, items: [{ item_id: 'office-pc', item_name: 'Kontor-PC', index: 1, quantity: 1 }] }],
        ]);
    });

    it('sends nothing for a click outside a card', async () => {
        acceptGoogleAnalytics();
        render(await buildsPage());
        await tick();

        fireEvent.click(screen.getByRole('heading', { level: 1 }));

        expect(gaEvents().map(event => event[1])).toEqual(['view_item_list']);
    });

    it('sends nothing without consent', async () => {
        mountGoogleAnalytics();
        render(await buildsPage());
        await tick();

        expect(clickCard('Gaming PC')).toBe(true);

        expect(gaEvents()).toEqual([]);
    });
});

describe('add_payment_info on the pay page', () => {
    it('sends the payment step with the build title before the payment call', async () => {
        acceptGoogleAnalytics();
        vi.stubGlobal('location', { ...window.location, assign: vi.fn() });
        let sentBeforeCall: unknown[][] = [];
        shop.payWithLink.mockImplementation(() => {
            sentBeforeCall = gaEvents();
            return Promise.resolve({ redirectUrl: 'https://vipps.test/pay', token: 'abc' });
        });
        render(<StrictMode><PayLinkButton token="t" locale="no" buildTitle="Spillmaskin" /></StrictMode>);

        await userEvent.click(screen.getByRole('button', { name: 'Betal med Vipps' }));

        await waitFor(() => expect(window.location.assign).toHaveBeenCalled());
        const payment = ['event', 'add_payment_info', { payment_type: 'Vipps', items: [{ item_name: 'Spillmaskin', quantity: 1 }] }];
        expect(sentBeforeCall).toEqual([payment]);
        expect(gaEvents()).toEqual([payment]);
    });

    it('sends nothing without consent', async () => {
        mountGoogleAnalytics();
        vi.stubGlobal('location', { ...window.location, assign: vi.fn() });
        shop.payWithLink.mockResolvedValue({ redirectUrl: 'https://vipps.test/pay', token: 'abc' });
        render(<PayLinkButton token="t" locale="no" buildTitle="Spillmaskin" />);

        await userEvent.click(screen.getByRole('button', { name: 'Betal med Vipps' }));

        await waitFor(() => expect(window.location.assign).toHaveBeenCalled());
        expect(gaEvents()).toEqual([]);
    });

    it('sends the step again for each press, such as a retry after a failure', async () => {
        acceptGoogleAnalytics();
        shop.payWithLink.mockRejectedValue(new Error('down'));
        render(<PayLinkButton token="t" locale="no" buildTitle="Spillmaskin" />);

        await userEvent.click(screen.getByRole('button', { name: 'Betal med Vipps' }));
        await waitFor(() => expect(screen.getByRole('button', { name: 'Betal med Vipps' })).toBeEnabled());
        await userEvent.click(screen.getByRole('button', { name: 'Betal med Vipps' }));
        await waitFor(() => expect(shop.payWithLink).toHaveBeenCalledTimes(2));

        expect(gaEvents().map(event => event[1])).toEqual(['add_payment_info', 'add_payment_info']);
    });
});

describe('login', () => {
    async function signIn(result: { error?: string; ok?: boolean; url?: string }, strict = false) {
        auth.signIn.mockResolvedValue(result);
        const page = <DictionaryProvider locale="no"><Login /></DictionaryProvider>;
        render(strict ? <StrictMode>{page}</StrictMode> : page);
        await userEvent.type(screen.getByLabelText(new RegExp(`^${form.email}`)), 'kari@example.no');
        await userEvent.type(screen.getByLabelText(new RegExp(`^${form.password}`)), 'secret');
        await userEvent.click(screen.getByRole('button', { name: form.signIn }));
    }

    it('sends login once with the method alone after a sign-in succeeded, before the redirect', async () => {
        acceptGoogleAnalytics();
        let sentBeforeRedirect: unknown[][] = [];
        navigation.router.push.mockImplementation(() => { sentBeforeRedirect = gaEvents(); });

        await signIn({ ok: true, url: 'http://localhost/no/admin' }, true);

        await waitFor(() => expect(navigation.router.push).toHaveBeenCalledWith('/no/admin'));
        expect(sentBeforeRedirect).toEqual([['event', 'login', { method: 'password' }]]);
        expect(gaEvents()).toEqual([['event', 'login', { method: 'password' }]]);
        expect(JSON.stringify(gaEvents())).not.toContain('kari');
    });

    it.each([
        ['wrong credentials', { error: 'InvalidCredentials' }],
        ['a locked account', { error: 'LockedOut' }],
        ['an answer that is not ok', { ok: false }],
    ])('sends nothing after %s', async (_, result) => {
        acceptGoogleAnalytics();

        await signIn(result);

        await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
        expect(navigation.router.push).not.toHaveBeenCalled();
        expect(gaEvents()).toEqual([]);
    });

    it('sends nothing without consent', async () => {
        mountGoogleAnalytics();

        await signIn({ ok: true, url: 'http://localhost/no/admin' });

        await waitFor(() => expect(navigation.router.push).toHaveBeenCalled());
        expect(gaEvents()).toEqual([]);
    });
});
