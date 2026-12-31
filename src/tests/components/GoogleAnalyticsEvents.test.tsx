import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { StrictMode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setConsent } from '@sjolystinnovation/app-kit/consent';
import { resetTestMocks } from '@sjolystinnovation/app-kit/testing';
import BuildsPage from '@/app/[locale]/builds/page';
import BuildListAnalytics from '@/components/BuildListAnalytics';
import { publicGet } from '@/lib/publicApi';
import { getCompanyInfo } from '@/lib/companyInfo';
import { CONSENT_OPTIONS } from '@/lib/consent';
import type { BuildSummary } from '@/services/buildService';
import { acceptGoogleAnalytics, gaEvents, mountGoogleAnalytics, resetPixel } from '../pixel';

vi.mock('next-auth/react', async () => (await import('@sjolystinnovation/app-kit/testing')).nextAuthMock());
vi.mock('next/navigation', async () => (await import('@sjolystinnovation/app-kit/testing')).nextNavigationMock());
vi.mock('sonner', async () => (await import('@sjolystinnovation/app-kit/testing')).toastMock());
vi.mock('@/lib/publicApi', () => ({ publicGet: vi.fn() }));
vi.mock('@/lib/companyInfo', () => ({ getCompanyInfo: vi.fn(async () => ({ vatRegistered: false })) }));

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

    it('sends it once Google Analytics starts after the list mounted, for the same mount', async () => {
        setConsent({ marketing: true, ...CONSENT_OPTIONS });
        render(await buildsPage());
        await tick();
        expect(gaEvents()).toEqual([]);

        mountGoogleAnalytics();
        await waitFor(() => expect(gaEvents()).toEqual([['event', 'view_item_list', { ...LIST, items: SHOWN_ITEMS }]]), { timeout: 2000 });
        await act(async () => { await new Promise(resolve => setTimeout(resolve, 600)); });

        expect(gaEvents().filter(event => event[1] === 'view_item_list')).toHaveLength(1);
    });

    it('stops trying once the visitor withdraws', async () => {
        setConsent({ marketing: true, ...CONSENT_OPTIONS });
        render(await buildsPage());
        await tick();

        act(() => { setConsent({ marketing: false, ...CONSENT_OPTIONS }); });
        mountGoogleAnalytics();
        await act(async () => { await new Promise(resolve => setTimeout(resolve, 600)); });

        expect(gaEvents()).toEqual([]);
    });

    it('sends it again for a new mount, such as a client navigation back to the list', async () => {
        acceptGoogleAnalytics();
        const items = [{ slug: 'gaming-pc', title: 'Gaming PC', priceNok: 12990 }];

        const first = render(<BuildListAnalytics builds={items} vatBasisPoints={0}><p>list</p></BuildListAnalytics>);
        await tick();
        first.unmount();
        render(<BuildListAnalytics builds={items} vatBasisPoints={0}><p>list</p></BuildListAnalytics>);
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

    /** Listens on the card link, records whether its default action was left alone, then stops jsdom from following it. */
    function watchDefault(link: HTMLElement, type: 'click' | 'auxclick') {
        const seen: boolean[] = [];
        link.addEventListener(type, event => {
            seen.push(!event.defaultPrevented);
            event.preventDefault();
        });
        return seen;
    }

    const select = (index: number, item: Record<string, unknown>) => [['event', 'select_item', { ...LIST, items: [{ ...item, index, quantity: 1 }] }]];

    it('sends it once for Enter on a focused card, without holding up the link', async () => {
        acceptGoogleAnalytics();
        render(await buildsPage());
        await tick();
        const link = screen.getByRole('link', { name: /Gaming PC/ });
        const followed = watchDefault(link, 'click');

        link.focus();
        await userEvent.keyboard('{Enter}');

        expect(followed).toEqual([true]);
        expect(gaEvents().slice(1)).toEqual(select(0, { item_id: 'gaming-pc', item_name: 'Gaming PC', price: 12990 }));
    });

    it.each([['Ctrl', { ctrlKey: true }], ['Cmd', { metaKey: true }]])('sends it once for a %s click, without holding up the link', async (_, keys) => {
        acceptGoogleAnalytics();
        render(await buildsPage());
        await tick();
        const link = screen.getByRole('link', { name: /Gaming PC/ });
        const followed = watchDefault(link, 'click');

        fireEvent.click(link, keys);

        expect(followed).toEqual([true]);
        expect(gaEvents().slice(1)).toEqual(select(0, { item_id: 'gaming-pc', item_name: 'Gaming PC', price: 12990 }));
    });

    it('sends it once for a middle-click, without holding up the link', async () => {
        acceptGoogleAnalytics();
        render(await buildsPage());
        await tick();
        const link = screen.getByRole('link', { name: /Solgt PC/ });
        const followed = watchDefault(link, 'auxclick');

        fireEvent(link, new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 }));

        expect(followed).toEqual([true]);
        expect(gaEvents().slice(1)).toEqual(select(2, { item_id: 'sold-pc', item_name: 'Solgt PC', price: 7990 }));
    });

    it('sends nothing for a right-click', async () => {
        acceptGoogleAnalytics();
        render(await buildsPage());
        await tick();

        fireEvent(screen.getByRole('link', { name: /Solgt PC/ }), new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 2 }));

        expect(gaEvents().map(event => event[1])).toEqual(['view_item_list']);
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

describe('VAT in the builds overview events', () => {
    it('sends the list and the clicked build with prices without VAT when the business is VAT registered', async () => {
        acceptGoogleAnalytics();
        vi.mocked(getCompanyInfo).mockResolvedValueOnce({ vatRegistered: true } as Awaited<ReturnType<typeof getCompanyInfo>>);
        render(await buildsPage());
        await tick();

        clickCard('Gaming PC');

        // 12 990 kr and 7 990 kr with 25 % VAT are 10 392 kr and 6 392 kr without it.
        expect(gaEvents()).toEqual([
            ['event', 'view_item_list', { ...LIST, items: [
                { item_id: 'gaming-pc', item_name: 'Gaming PC', price: 10392, index: 0, quantity: 1 },
                { item_id: 'office-pc', item_name: 'Kontor-PC', index: 1, quantity: 1 },
                { item_id: 'sold-pc', item_name: 'Solgt PC', price: 6392, index: 2, quantity: 1 },
            ] }],
            ['event', 'select_item', { ...LIST, items: [{ item_id: 'gaming-pc', item_name: 'Gaming PC', price: 10392, index: 0, quantity: 1 }] }],
        ]);
    });
});
