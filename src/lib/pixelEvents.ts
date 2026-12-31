// The shop's Meta Pixel, TikTok Pixel and Google Analytics events. trackPixel, trackTikTok and trackGoogleAnalytics send
// nothing without marketing consent or before their tool has loaded, and say whether they sent, so every function here
// is safe to call. Values are in kroner, as all three expect. Google Analytics sends its own page views.
import { trackGoogleAnalytics, trackPixel, trackTikTok } from '@sjolystinnovation/app-kit/consent';

const CURRENCY = 'NOK';

/** The marketing tools the shop sends events to. 'ga' is Google Analytics. */
export type Pixel = 'meta' | 'tiktok' | 'ga';

export const PIXELS: readonly Pixel[] = ['meta', 'tiktok', 'ga'];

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
 * begin_checkout, and is left out when the price is not known.
 */
export function trackPaymentInfo(build: { slug?: string | null; title?: string | null; priceNok?: number | null }): void {
    trackGoogleAnalytics('add_payment_info', { ...gaPriced(build.priceNok), payment_type: 'Vipps', items: gaItems(build.slug, build.title, build.priceNok) });
}
