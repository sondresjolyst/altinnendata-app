// The shop's Meta Pixel, TikTok Pixel and Google Analytics events. trackPixel, trackTikTok and trackGoogleAnalytics send
// nothing without marketing consent or before their tool has loaded, and say whether they sent, so every function here
// is safe to call. Values are in kroner, as all three expect. Google Analytics sends its own page views.
import { trackGoogleAnalytics, trackPixel, trackTikTok } from '@sjolystinnovation/app-kit/consent';
import type { OrderStatusInfo } from '@/services/shopService';

const CURRENCY = 'NOK';

/** The marketing tools the shop sends events to. 'ga' is Google Analytics. */
export type Pixel = 'meta' | 'tiktok' | 'ga';

export const PIXELS: readonly Pixel[] = ['meta', 'tiktok', 'ga'];

/** The localStorage key with the order references a Meta Pixel Purchase went out for. */
export const PURCHASE_STORAGE_KEY = 'pixel-purchases';

/** The localStorage key with the order references a TikTok Pixel Purchase went out for. */
export const TIKTOK_PURCHASE_STORAGE_KEY = 'tiktok-purchases';

/** The localStorage key with the order references a Google Analytics purchase went out for. */
export const GA_PURCHASE_STORAGE_KEY = 'ga-purchases';

const STORAGE_KEYS: Record<Pixel, string> = { meta: PURCHASE_STORAGE_KEY, tiktok: TIKTOK_PURCHASE_STORAGE_KEY, ga: GA_PURCHASE_STORAGE_KEY };

/** How many references each key keeps, newest last. */
const KEEP_PURCHASES = 20;

/**
 * References sent from this page load, for each pixel. When localStorage is blocked, this is the only record, so a
 * reload or a second tab can send the same Purchase again. Each pixel then drops the repeat by its event ID, the order
 * reference.
 */
const sentHere: Record<Pixel, Set<string>> = { meta: new Set(), tiktok: new Set(), ga: new Set() };

const priced = (valueNok: number | null | undefined) => (valueNok == null ? {} : { value: valueNok, currency: CURRENCY });

/** TikTok's product list: one item, with the price of one where it is known. */
const tikTokContents = (slug: string, priceNok: number | null | undefined) => [
    { content_id: slug, quantity: 1, ...(priceNok == null ? {} : { price: priceNok }) },
];

/**
 * Google Analytics' item list: one build, with its name and the price of one where they are known. Google needs an
 * item_id or an item_name, so a build without a slug is named by its title alone.
 */
const gaItems = (slug: string | null | undefined, name: string | null | undefined, priceNok: number | null | undefined) => [
    {
        ...(slug ? { item_id: slug } : {}),
        ...(name ? { item_name: name } : {}),
        ...(priceNok == null ? {} : { price: priceNok }),
        quantity: 1,
    },
];

/** Google's value is the sum of the item prices, without shipping, so with one build it is the price of the build. */
const gaPriced = (priceNok: number | null | undefined) => (priceNok == null ? {} : { currency: CURRENCY, value: priceNok });

/**
 * ViewContent for a build page, to the tools in `only`. Google Analytics gets view_item, with the build title as the
 * item name when it is given. Returns the tools it was sent to.
 */
export function trackViewContent(slug: string, valueNok: number | null | undefined, only: readonly Pixel[] = PIXELS, title?: string | null): Pixel[] {
    const sent: Pixel[] = [];
    if (only.includes('meta') && trackPixel('ViewContent', { content_ids: [slug], content_type: 'product', ...priced(valueNok) })) {
        sent.push('meta');
    }
    if (only.includes('tiktok') && trackTikTok('ViewContent', { contents: tikTokContents(slug, valueNok), content_type: 'product', ...priced(valueNok) })) {
        sent.push('tiktok');
    }
    if (only.includes('ga') && trackGoogleAnalytics('view_item', { ...gaPriced(valueNok), items: gaItems(slug, title, valueNok) })) {
        sent.push('ga');
    }
    return sent;
}

/**
 * InitiateCheckout once the checkout is started, with the total including delivery and the price of the build. Google
 * Analytics gets begin_checkout, whose value is the build alone, since Google leaves delivery out of it.
 */
export function trackInitiateCheckout(slug: string, totalNok: number, priceNok?: number | null, title?: string | null): void {
    trackPixel('InitiateCheckout', { content_ids: [slug], content_type: 'product', num_items: 1, value: totalNok, currency: CURRENCY });
    trackTikTok('InitiateCheckout', { contents: tikTokContents(slug, priceNok), content_type: 'product', value: totalNok, currency: CURRENCY });
    trackGoogleAnalytics('begin_checkout', { ...gaPriced(priceNok), items: gaItems(slug, title, priceNok) });
}

/**
 * A sent contact form: Contact to the Meta Pixel, Lead to the TikTok Pixel and generate_lead to Google Analytics, as
 * each defines a question sent through a form. It carries no parameters, so nothing from the message reaches any of them.
 */
export function trackContact(): void {
    trackPixel('Contact');
    trackTikTok('Lead');
    trackGoogleAnalytics('generate_lead');
}

function readSent(pixel: Pixel): string[] {
    try {
        const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEYS[pixel]) ?? '[]');
        return Array.isArray(parsed) ? parsed.filter((ref): ref is string => typeof ref === 'string') : [];
    } catch {
        return [];
    }
}

/** Sends the Purchase to one pixel unless it already went out there, and records it once it was really sent. */
function purchaseOnce(pixel: Pixel, order: OrderStatusInfo, send: () => boolean): boolean {
    const sent = readSent(pixel);
    if (sentHere[pixel].has(order.reference) || sent.includes(order.reference)) return false;
    if (!send()) return false;
    sentHere[pixel].add(order.reference);
    try {
        window.localStorage.setItem(STORAGE_KEYS[pixel], JSON.stringify([...sent, order.reference].slice(-KEEP_PURCHASES)));
    } catch {
        // Storage is full or blocked. Only this page load remembers the purchase, and the event ID dedupe is the backstop.
    }
    return true;
}

/**
 * Purchase for a reserved or paid order, once per order reference and pixel in this browser. Each pixel keeps its
 * references in its own localStorage key, so a reload, a page restored from the back-forward cache or a second tab
 * sends nothing more to it. The reference is also the event ID, so each pixel drops a duplicate that still gets
 * through. A reference is recorded only once the event was really sent to that pixel, so a send that consent or a
 * missing pixel blocked is tried again later, and one pixel sending does not count for the other. Google Analytics
 * gets the reference as transaction_id, which it also uses to drop a repeat. Returns whether any tool sent.
 */
export function trackPurchaseOnce(order: OrderStatusInfo): boolean {
    const value = order.totalInOre / 100;
    const itemPrice = typeof order.buildPriceInOre === 'number' && Number.isFinite(order.buildPriceInOre) ? order.buildPriceInOre / 100 : null;
    const meta = purchaseOnce('meta', order, () =>
        trackPixel(
            'Purchase',
            {
                ...(order.buildSlug ? { content_ids: [order.buildSlug] } : {}),
                content_type: 'product',
                num_items: 1,
                value,
                currency: CURRENCY,
            },
            { eventID: order.reference },
        ),
    );
    const tiktok = purchaseOnce('tiktok', order, () =>
        trackTikTok(
            'Purchase',
            {
                // The item price is the build alone. The value is the total, which includes delivery.
                ...(order.buildSlug ? { contents: tikTokContents(order.buildSlug, itemPrice) } : {}),
                content_type: 'product',
                value,
                currency: CURRENCY,
            },
            { eventId: order.reference },
        ),
    );
    const ga = purchaseOnce('ga', order, () => trackGoogleAnalytics('purchase', gaPurchase(order, value, itemPrice)));
    return meta || tiktok || ga;
}

/**
 * Google's purchase. Its value is the sum of the item prices without shipping, and shipping goes on its own. The order
 * status gives the build price apart only from APIs that send buildPriceInOre. Without it the purchase has no value and
 * no shipping, since the total includes delivery and Google leaves that out of the value. No tax is sent, since the order
 * status has no VAT amount.
 */
function gaPurchase(order: OrderStatusInfo, totalNok: number, itemPriceNok: number | null): Record<string, unknown> {
    const items = gaItems(order.buildSlug, order.buildTitle, itemPriceNok);
    if (itemPriceNok === null) return { transaction_id: order.reference, currency: CURRENCY, items };
    // Rounded to øre, since kroner with decimals do not subtract exactly.
    const shipping = Math.round((totalNok - itemPriceNok) * 100) / 100;
    return { transaction_id: order.reference, currency: CURRENCY, value: itemPriceNok, ...(shipping > 0 ? { shipping } : {}), items };
}

/** A build in a list, as Google Analytics' list events need it. */
export interface ListedBuild {
    slug: string;
    title: string;
    priceNok: number | null;
}

/** The builds overview, as Google Analytics names the list. The name stays English, so both languages count as one list. */
export const BUILDS_LIST = { item_list_id: 'builds', item_list_name: 'Builds' } as const;

/** Google Analytics' item for a build at `index` in a list, counted from 0. */
const listItem = (build: ListedBuild, index: number) => ({
    item_id: build.slug,
    item_name: build.title,
    ...(build.priceNok == null ? {} : { price: build.priceNok }),
    index,
    quantity: 1,
});

/** view_item_list to Google Analytics for the builds overview, in the order shown. Returns whether it was sent. */
export function trackBuildList(builds: readonly ListedBuild[]): boolean {
    return trackGoogleAnalytics('view_item_list', { ...BUILDS_LIST, items: builds.map(listItem) });
}

/** select_item to Google Analytics for a build clicked in the builds overview. */
export function trackBuildSelect(build: ListedBuild, index: number): void {
    trackGoogleAnalytics('select_item', { ...BUILDS_LIST, items: [listItem(build, index)] });
}

/**
 * add_payment_info to Google Analytics when the buyer presses the Vipps button. The value is the build alone, as in
 * begin_checkout, and is left out when the price is not known, such as on the pay page, which has only the total.
 */
export function trackPaymentInfo(build: { slug?: string | null; title?: string | null; priceNok?: number | null }): void {
    trackGoogleAnalytics('add_payment_info', { ...gaPriced(build.priceNok), payment_type: 'Vipps', items: gaItems(build.slug, build.title, build.priceNok) });
}

/** login to Google Analytics after a sign-in succeeded. It carries only the method, never the user. */
export function trackLogin(): void {
    trackGoogleAnalytics('login', { method: 'password' });
}
