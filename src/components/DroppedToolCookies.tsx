'use client';

import { useEffect } from 'react';
import {
    clearGoogleAnalyticsCookies,
    clearPixelCookies,
    clearTikTokPixelCookies,
    getConsent,
} from '@sjolystinnovation/app-kit/consent';
import { CONSENT_OPTIONS } from '@/lib/consent';
import type { MarketingConfig } from '@/services/marketingService';

/**
 * Removes the cookies of each marketing tool the admin turned off, for a visitor who accepted while it was on.
 * Nothing is removed while the config could not be read, so a short API outage keeps the cookies of tools still on.
 */
export default function DroppedToolCookies({ config }: { config: MarketingConfig | null }) {
    const read = config !== null;
    const metaOff = read && config.metaPixelId === null;
    const tikTokOff = read && config.tikTokPixelId === null;
    const googleAnalyticsOff = read && config.googleAnalyticsId === null;

    useEffect(() => {
        if (!getConsent(CONSENT_OPTIONS).marketing) return;
        if (metaOff) clearPixelCookies();
        if (tikTokOff) clearTikTokPixelCookies();
        if (googleAnalyticsOff) clearGoogleAnalyticsCookies();
    }, [metaOff, tikTokOff, googleAnalyticsOff]);

    return null;
}
