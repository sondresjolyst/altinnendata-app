import { defineAppConfig } from '@sjolystinnovation/app-kit/next-config';

/** The TikTok Pixel's hosts, from TikTok's CSP guide. */
const TIKTOK = ['https://analytics.tiktok.com', 'https://analytics-ipv6.tiktokw.us', 'https://ads.tiktok.com'];

/** Google Analytics without Ads features, from Google's CSP guide. Collection goes to a regional host such as region1. */
const GOOGLE_TAG = 'https://www.googletagmanager.com';
const GOOGLE_ANALYTICS = 'https://*.google-analytics.com';

/**
 * The Google Ads conversion, remarketing and conversion linker tags, from the "Google Ads" section of
 * Google's CSP guide. The guide asks for each Google TLD by name, and the site serves Norway, so .no.
 */
const GOOGLE_ADS = {
    scriptSrc: [GOOGLE_TAG, 'https://www.googleadservices.com', 'https://www.google.com'],
    imgSrc: [
        GOOGLE_TAG,
        'https://www.googleadservices.com',
        'https://googleads.g.doubleclick.net',
        'https://pagead2.googlesyndication.com',
        'https://www.google.com',
        'https://www.google.no',
    ],
    connectSrc: [
        GOOGLE_TAG,
        'https://www.googleadservices.com',
        'https://googleads.g.doubleclick.net',
        'https://pagead2.googlesyndication.com',
        'https://www.google.com',
        'https://www.google.no',
        'https://ad.doubleclick.net',
    ],
    frameSrc: [GOOGLE_TAG],
};

/**
 * Meta publishes no CSP host list. The Pixel also posts a form to www.facebook.com/tr/ and frames
 * www.facebook.com, the host img-src and connect-src already allow for it.
 */
const META_PIXEL = 'https://www.facebook.com';

/** Lists each source once, in the order it first appears. */
const unique = (...sources: string[]) => [...new Set(sources)];

export default defineAppConfig({
    apiUrl: process.env.NEXT_PUBLIC_API_URL,
    dev: process.env.NODE_ENV !== 'production',
    contentImages: true,
    // The Meta Pixel, the TikTok Pixel, Google Analytics and Google Ads, loaded only after the visitor accepts marketing cookies.
    scriptSrc: unique('https://connect.facebook.net', ...TIKTOK, GOOGLE_TAG, ...GOOGLE_ADS.scriptSrc),
    imgSrc: unique(META_PIXEL, ...TIKTOK, GOOGLE_TAG, GOOGLE_ANALYTICS, ...GOOGLE_ADS.imgSrc),
    connectSrc: unique(
        META_PIXEL,
        'https://connect.facebook.net',
        ...TIKTOK,
        GOOGLE_TAG,
        GOOGLE_ANALYTICS,
        'https://*.google.com',
        ...GOOGLE_ADS.connectSrc,
    ),
    // TikTok's CSP guide asks for these schemes in frame-src. They replace the default 'none'.
    frameSrc: unique('bytedance:', 'sslocal:', ...GOOGLE_ADS.frameSrc, META_PIXEL),
    formAction: [META_PIXEL],
});
