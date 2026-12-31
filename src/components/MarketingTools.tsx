'use client';

import { usePathname } from 'next/navigation';
import { GoogleAnalytics, MetaPixel, TikTokPixel } from '@sjolystinnovation/app-kit/consent';
import { CONSENT_OPTIONS } from '@/lib/consent';
import { isTrackedPath } from '@/lib/marketingRoutes';
import type { MarketingConfig } from '@/services/marketingService';

/** The marketing tools the admin set up, on the public pages only. Each still waits for the visitor's consent. */
export default function MarketingTools({ metaPixelId, tikTokPixelId, googleAnalyticsId }: MarketingConfig) {
    if (!isTrackedPath(usePathname())) return null;
    return (
        <>
            {metaPixelId && <MetaPixel {...CONSENT_OPTIONS} pixelId={metaPixelId} />}
            {tikTokPixelId && <TikTokPixel {...CONSENT_OPTIONS} pixelId={tikTokPixelId} />}
            {/* It sends its own page views, also on client navigations, so the app sends none. */}
            {googleAnalyticsId && <GoogleAnalytics {...CONSENT_OPTIONS} measurementId={googleAnalyticsId} />}
        </>
    );
}
