import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render } from '@testing-library/react';
import { GoogleAnalytics, MetaPixel, TikTokPixel, setConsent } from '@sjolystinnovation/app-kit/consent';
import ViewContentPixel from '@/components/shop/ViewContentPixel';
import { trackContact, trackInitiateCheckout, trackViewContent, withoutVat } from '@/lib/pixelEvents';
import { CONSENT_OPTIONS } from '@/lib/consent';
import { GA_ID, acceptGoogleAnalytics, acceptPixel, acceptTikTok, events, gaEvents, loadPixel, loadTikTok, mountGoogleAnalytics, resetPixel, tikTokEvents } from '../pixel';

vi.mock('next/navigation', () => ({
    usePathname: () => '/no/builds/gaming-pc',
}));

/** Lets the timers and the promises of one render run. */
const tick = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); });

type TtqWindow = Window & { ttq?: unknown };

beforeEach(() => {
    resetPixel();
});

describe('the pixel event helpers', () => {
    it('send ViewContent and InitiateCheckout in NOK with the build as the product', () => {
        const fbq = acceptPixel();

        expect(trackViewContent('gaming-pc', 12990, 0)).toEqual(['meta']);
        trackInitiateCheckout('gaming-pc', 13290, 0);

        expect(events(fbq)).toEqual([
            ['track', 'ViewContent', { content_ids: ['gaming-pc'], content_type: 'product', value: 12990, currency: 'NOK' }],
            ['track', 'InitiateCheckout', { content_ids: ['gaming-pc'], content_type: 'product', num_items: 1, value: 13290, currency: 'NOK' }],
        ]);
    });

    it('leave out the value of a build without a price', () => {
        const fbq = acceptPixel();

        trackViewContent('gaming-pc', null, 0);

        expect(events(fbq)).toEqual([['track', 'ViewContent', { content_ids: ['gaming-pc'], content_type: 'product' }]]);
    });

    it('send nothing without consent, even with the pixel loaded', () => {
        const fbq = loadPixel();

        expect(trackViewContent('gaming-pc', 12990, 0)).toEqual([]);
        trackInitiateCheckout('gaming-pc', 13290, 0);

        expect(fbq).not.toHaveBeenCalled();
    });

    it('send nothing with consent before the pixel has loaded', () => {
        acceptPixel();
        delete (window as Window & { fbq?: unknown }).fbq;

        expect(trackViewContent('gaming-pc', 12990, 0)).toEqual([]);
    });

    it('send nothing for a consent given under an older notice', async () => {
        setConsent({ marketing: true, noticeVersion: '2025-01-01' });

        render(<MetaPixel {...CONSENT_OPTIONS} pixelId="123456789012345" />);
        await tick();

        expect((window as Window & { fbq?: unknown }).fbq).toBeUndefined();
        expect(trackViewContent('gaming-pc', 12990, 0)).toEqual([]);
    });

});

describe('the TikTok Pixel events', () => {
    it('send ViewContent and InitiateCheckout in the shape TikTok asks for', () => {
        acceptPixel();
        const ttq = loadTikTok();

        expect(trackViewContent('gaming-pc', 12990, 0)).toEqual(['meta', 'tiktok']);
        trackInitiateCheckout('gaming-pc', 13290, 0, 12990);

        expect(tikTokEvents(ttq)).toEqual([
            ['track', 'ViewContent', { contents: [{ content_id: 'gaming-pc', quantity: 1, price: 12990 }], content_type: 'product', value: 12990, currency: 'NOK' }],
            ['track', 'InitiateCheckout', { contents: [{ content_id: 'gaming-pc', quantity: 1, price: 12990 }], content_type: 'product', value: 13290, currency: 'NOK' }],
        ]);
    });

    it('leave out the value and the price when they are not known', () => {
        const ttq = acceptTikTok();

        trackViewContent('gaming-pc', null, 0);
        trackInitiateCheckout('gaming-pc', 300, 0);

        expect(tikTokEvents(ttq)).toEqual([
            ['track', 'ViewContent', { contents: [{ content_id: 'gaming-pc', quantity: 1 }], content_type: 'product' }],
            ['track', 'InitiateCheckout', { contents: [{ content_id: 'gaming-pc', quantity: 1 }], content_type: 'product', value: 300, currency: 'NOK' }],
        ]);
    });

    it('send nothing without consent, even with the pixel loaded', () => {
        const ttq = loadTikTok();

        expect(trackViewContent('gaming-pc', 12990, 0)).toEqual([]);
        trackInitiateCheckout('gaming-pc', 13290, 0, 12990);

        expect(ttq).not.toHaveBeenCalled();
    });

    it('send to TikTok alone when only the TikTok Pixel is loaded', () => {
        const ttq = acceptTikTok();

        expect(trackViewContent('gaming-pc', 12990, 0)).toEqual(['tiktok']);

        expect(tikTokEvents(ttq)).toHaveLength(1);
    });

    it('send only to the pixels asked for', () => {
        const fbq = acceptPixel();
        const ttq = loadTikTok();

        expect(trackViewContent('gaming-pc', 12990, 0, ['tiktok'])).toEqual(['tiktok']);

        expect(events(fbq)).toEqual([]);
        expect(tikTokEvents(ttq)).toHaveLength(1);
    });
});

describe('ViewContentPixel', () => {
    it('sends ViewContent after the layout pixel has loaded in the same commit', async () => {
        acceptPixel();
        delete (window as Window & { fbq?: unknown }).fbq;

        // The page comes before MetaPixel in the tree, so its effect runs first, as in the layout.
        render(
            <>
                <ViewContentPixel slug="gaming-pc" priceNok={12990} vatBasisPoints={0} />
                <MetaPixel {...CONSENT_OPTIONS} pixelId="123456789012345" />
            </>,
        );
        await tick();

        const queue = (window as Window & { fbq?: { queue: unknown[][] } }).fbq!.queue;
        expect(queue.filter(call => call[0] === 'track')).toEqual([
            ['track', 'PageView'],
            ['track', 'ViewContent', { content_ids: ['gaming-pc'], content_type: 'product', value: 12990, currency: 'NOK' }],
        ]);
    });

    it('sends it once across rerenders', async () => {
        const fbq = acceptPixel();

        const { rerender } = render(<ViewContentPixel slug="gaming-pc" priceNok={12990} vatBasisPoints={0} />);
        await tick();
        rerender(<ViewContentPixel slug="gaming-pc" priceNok={12990} vatBasisPoints={0} />);
        await tick();

        expect(events(fbq)).toHaveLength(1);
    });

    it('sends it once when the visitor withdraws and accepts again on the same page', async () => {
        const fbq = acceptPixel();

        render(<ViewContentPixel slug="gaming-pc" priceNok={12990} vatBasisPoints={0} />);
        await tick();
        act(() => { setConsent({ marketing: false, ...CONSENT_OPTIONS }); });
        await tick();
        act(() => { setConsent({ marketing: true, ...CONSENT_OPTIONS }); });
        await tick();

        expect(events(fbq)).toHaveLength(1);
    });

    it('sends nothing until the visitor accepts', async () => {
        const fbq = loadPixel();

        render(<ViewContentPixel slug="gaming-pc" priceNok={12990} vatBasisPoints={0} />);
        await tick();
        expect(fbq).not.toHaveBeenCalled();

        act(() => { acceptPixel(); });
        (window as Window & { fbq?: unknown }).fbq = fbq;
        await tick();

        expect(events(fbq)).toEqual([['track', 'ViewContent', expect.objectContaining({ content_ids: ['gaming-pc'] })]]);
    });
});

describe('ViewContentPixel with both pixels', () => {
    it('sends ViewContent to both pixels after the layout pixels load in the same commit', async () => {
        setConsent({ marketing: true, ...CONSENT_OPTIONS });

        render(
            <>
                <ViewContentPixel slug="gaming-pc" priceNok={12990} vatBasisPoints={0} />
                <MetaPixel {...CONSENT_OPTIONS} pixelId="123456789012345" />
                <TikTokPixel {...CONSENT_OPTIONS} pixelId="C4A1B2C3D4E5F6G7H8I9" />
            </>,
        );
        await tick();

        const meta = (window as Window & { fbq?: { queue: unknown[][] } }).fbq!.queue;
        expect(meta.filter(call => call[0] === 'track')).toEqual([
            ['track', 'PageView'],
            ['track', 'ViewContent', { content_ids: ['gaming-pc'], content_type: 'product', value: 12990, currency: 'NOK' }],
        ]);
        const tiktok = (window as TtqWindow).ttq as unknown[][];
        expect(tiktok.filter(call => call[0] === 'track')).toEqual([
            ['track', 'ViewContent', { contents: [{ content_id: 'gaming-pc', quantity: 1, price: 12990 }], content_type: 'product', value: 12990, currency: 'NOK' }],
        ]);
    });

    it('sends to the pixel that missed it on a new consent, and not again to the one that sent', async () => {
        const fbq = acceptPixel();

        render(<ViewContentPixel slug="gaming-pc" priceNok={12990} vatBasisPoints={0} />);
        await tick();
        expect(events(fbq)).toHaveLength(1);

        act(() => { setConsent({ marketing: false, ...CONSENT_OPTIONS }); });
        await tick();
        const ttq = loadTikTok();
        act(() => { setConsent({ marketing: true, ...CONSENT_OPTIONS }); });
        await tick();

        expect(events(fbq)).toHaveLength(1);
        expect(tikTokEvents(ttq)).toEqual([['track', 'ViewContent', expect.objectContaining({ content_type: 'product' })]]);
    });

    it('sends again for a new build on the same mount', async () => {
        const fbq = acceptPixel();
        const ttq = loadTikTok();

        const { rerender } = render(<ViewContentPixel slug="gaming-pc" priceNok={12990} vatBasisPoints={0} />);
        await tick();
        rerender(<ViewContentPixel slug="office-pc" priceNok={6990} vatBasisPoints={0} />);
        await tick();

        expect(events(fbq)).toHaveLength(2);
        expect(tikTokEvents(ttq)).toHaveLength(2);
    });
});

describe('the Google Analytics events', () => {
    it('send view_item, begin_checkout and generate_lead in the shape of the ecommerce guide', () => {
        acceptGoogleAnalytics();

        expect(trackViewContent('gaming-pc', 12990, 0, undefined, 'Gaming PC')).toEqual(['ga']);
        trackInitiateCheckout('gaming-pc', 13290, 0, 12990, 'Gaming PC');
        trackContact();

        const item = { item_id: 'gaming-pc', item_name: 'Gaming PC', price: 12990, quantity: 1 };
        expect(gaEvents()).toEqual([
            ['event', 'view_item', { currency: 'NOK', value: 12990, items: [item] }],
            // The value is the build alone. Google leaves delivery out of it.
            ['event', 'begin_checkout', { currency: 'NOK', value: 12990, items: [item] }],
            ['event', 'generate_lead'],
        ]);
    });

    it('send no page_view of their own, since Google Analytics counts page views itself', () => {
        acceptGoogleAnalytics();

        trackViewContent('gaming-pc', 12990, 0);

        expect(gaEvents().map(event => event[1])).toEqual(['view_item']);
    });

    it('leave out the value, the price and the name when they are not known', () => {
        acceptGoogleAnalytics();

        trackViewContent('gaming-pc', null, 0);
        trackInitiateCheckout('gaming-pc', 300, 0);

        expect(gaEvents()).toEqual([
            ['event', 'view_item', { items: [{ item_id: 'gaming-pc', quantity: 1 }] }],
            ['event', 'begin_checkout', { items: [{ item_id: 'gaming-pc', quantity: 1 }] }],
        ]);
    });

    it('load nothing and send nothing without consent', () => {
        mountGoogleAnalytics();

        expect(trackViewContent('gaming-pc', 12990, 0)).toEqual([]);
        trackInitiateCheckout('gaming-pc', 13290, 0, 12990);
        trackContact();

        expect((window as Window & { dataLayer?: unknown }).dataLayer).toBeUndefined();
        expect(document.querySelector('script[src*="googletagmanager"]')).toBeNull();
    });

    it('send nothing with consent before Google Analytics has started', () => {
        setConsent({ marketing: true, ...CONSENT_OPTIONS });

        expect(trackViewContent('gaming-pc', 12990, 0)).toEqual([]);

        expect(gaEvents()).toEqual([]);
    });

    it.each(['UA-12345678', 'g-test123456', 'G-ABC', `G-${'A'.repeat(21)}`, 'G-TEST 123456'])('keep Google Analytics off with the ID %s', id => {
        acceptGoogleAnalytics(id);

        expect(trackViewContent('gaming-pc', 12990, 0)).toEqual([]);
        expect((window as Window & { dataLayer?: unknown }).dataLayer).toBeUndefined();
    });

    it('stop sending once the visitor withdraws', () => {
        acceptGoogleAnalytics();

        act(() => { setConsent({ marketing: false, ...CONSENT_OPTIONS }); });

        expect(trackViewContent('gaming-pc', 12990, 0)).toEqual([]);
        expect(gaEvents()).toEqual([]);
    });

});

describe('ViewContentPixel with Google Analytics', () => {
    it('sends view_item with the build title after the layout tag starts in the same commit', async () => {
        setConsent({ marketing: true, ...CONSENT_OPTIONS });

        render(
            <>
                <ViewContentPixel slug="gaming-pc" priceNok={12990} vatBasisPoints={0} title="Gaming PC" />
                <GoogleAnalytics {...CONSENT_OPTIONS} measurementId={GA_ID} />
            </>,
        );
        await tick();

        expect(gaEvents()).toEqual([
            ['event', 'view_item', { currency: 'NOK', value: 12990, items: [{ item_id: 'gaming-pc', item_name: 'Gaming PC', price: 12990, quantity: 1 }] }],
        ]);
    });

    it('sends nothing until the visitor accepts, and then once', async () => {
        render(
            <>
                <ViewContentPixel slug="gaming-pc" priceNok={12990} vatBasisPoints={0} title="Gaming PC" />
                <GoogleAnalytics {...CONSENT_OPTIONS} measurementId={GA_ID} />
            </>,
        );
        await tick();
        expect(gaEvents()).toEqual([]);

        act(() => { setConsent({ marketing: true, ...CONSENT_OPTIONS }); });
        await tick();

        expect(gaEvents().map(event => event[1])).toEqual(['view_item']);
    });
});

describe('VAT in the Google Analytics prices', () => {
    it.each([
        [15000, 2500, 12000],
        [12990.02, 2500, 10392.02],
        [12990.03, 2500, 10392.02],
        [500.5, 2500, 400.4],
        [12990, 0, 12990],
    ])('takes the VAT off %s kr at %s basis points as the API does', (gross, rate, net) => {
        expect(withoutVat(gross, rate)).toBe(net);
    });

    it('send view_item and begin_checkout without VAT, while Meta and TikTok keep the price with VAT', () => {
        const fbq = acceptPixel();
        const ttq = acceptTikTok();
        acceptGoogleAnalytics();

        trackViewContent('gaming-pc', 15000, 2500, undefined, 'Gaming PC');
        trackInitiateCheckout('gaming-pc', 15500, 2500, 15000, 'Gaming PC');

        const item = { item_id: 'gaming-pc', item_name: 'Gaming PC', price: 12000, quantity: 1 };
        expect(gaEvents()).toEqual([
            ['event', 'view_item', { currency: 'NOK', value: 12000, items: [item] }],
            ['event', 'begin_checkout', { currency: 'NOK', value: 12000, items: [item] }],
        ]);
        expect(events(fbq).map(call => (call[2] as { value: number }).value)).toEqual([15000, 15500]);
        expect(tikTokEvents(ttq).map(call => (call[2] as { value: number }).value)).toEqual([15000, 15500]);
    });
});
