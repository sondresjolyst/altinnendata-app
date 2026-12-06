import { defineAppConfig } from '@sjolystinnovation/app-kit/next-config';

/** The TikTok Pixel's hosts, from TikTok's CSP guide. */
const TIKTOK = ['https://analytics.tiktok.com', 'https://analytics-ipv6.tiktokw.us', 'https://ads.tiktok.com'];

/** Google Analytics without Ads features, from Google's CSP guide. Collection goes to a regional host such as region1. */
const GOOGLE_TAG = 'https://www.googletagmanager.com';
const GOOGLE_ANALYTICS = 'https://*.google-analytics.com';

export default defineAppConfig({
    apiUrl: process.env.NEXT_PUBLIC_API_URL,
    dev: process.env.NODE_ENV !== 'production',
    contentImages: true,
    // The Meta Pixel, the TikTok Pixel and Google Analytics, loaded only after the visitor accepts marketing cookies.
    scriptSrc: ['https://connect.facebook.net', ...TIKTOK, GOOGLE_TAG],
    imgSrc: ['https://www.facebook.com', ...TIKTOK, GOOGLE_TAG, GOOGLE_ANALYTICS],
    connectSrc: ['https://www.facebook.com', 'https://connect.facebook.net', ...TIKTOK, GOOGLE_TAG, GOOGLE_ANALYTICS, 'https://*.google.com'],
    // TikTok's CSP guide asks for these schemes in frame-src. They replace the default 'none'.
    frameSrc: ['bytedance:', 'sslocal:'],
});
