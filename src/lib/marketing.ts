import { isValidGoogleAnalyticsId, isValidPixelId, isValidTikTokPixelId } from '@sjolystinnovation/app-kit/consent';
import { publicGetOptional } from '@/lib/publicApi';
import { REVALIDATE_TARGETS } from '@/lib/cacheTags';
import type { MarketingConfig } from '@/services/marketingService';

/**
 * The marketing IDs the admin set. Each is null when that tool is off or its ID is not valid. The config is null
 * when the read fails or finds nothing.
 */
export async function getMarketingConfig(): Promise<MarketingConfig | null> {
    const config = await publicGetOptional<Partial<MarketingConfig>>('/marketing/config', { tags: [REVALIDATE_TARGETS.marketing] });
    if (config === null) return null;
    const { metaPixelId, tikTokPixelId, googleAnalyticsId } = config;
    return {
        metaPixelId: isValidPixelId(metaPixelId) ? metaPixelId : null,
        tikTokPixelId: isValidTikTokPixelId(tikTokPixelId) ? tikTokPixelId : null,
        googleAnalyticsId: isValidGoogleAnalyticsId(googleAnalyticsId) ? googleAnalyticsId : null,
    };
}
