'use client';

import { useEffect } from 'react';
import { clearGoogleAnalyticsCookies, clearPixelCookies, clearTikTokPixelCookies } from '@sjolystinnovation/app-kit/consent';
import type { MarketingConfig } from '@/services/marketingService';

/**
 * Removes the cookies of each marketing tool the admin turned off, also for a visitor whose earlier choice no longer
 * counts and who sees no banner once every tool is off. Nothing is removed while the config could not be read, so a
 * short API outage keeps the cookies of tools still on.
 */
export default function DroppedToolCookies({ config }: { config: MarketingConfig | null }) {
    const read = config !== null;
    const metaOff = read && config.metaPixelId === null;
    const tikTokOff = read && config.tikTokPixelId === null;
    const googleAnalyticsOff = read && config.googleAnalyticsId === null;

    useEffect(() => {
        if (metaOff) clearPixelCookies();
        if (tikTokOff) clearTikTokPixelCookies();
        if (googleAnalyticsOff) clearGoogleAnalyticsCookies();
    }, [metaOff, tikTokOff, googleAnalyticsOff]);

    return null;
}
