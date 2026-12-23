import { publicGet } from '@/lib/publicApi';
import { slugSegment } from '@/lib/slug';
import { REVALIDATE_TARGETS } from '@/lib/cacheTags';
import type { Locale } from '@/i18n/config';
import type { BuildDetail } from '@/services/buildService';

/** The API path of one build in one locale, as the public build page reads it. */
export const buildPath = (slug: string, locale: Locale) => `/builds/${slugSegment(slug)}?locale=${locale}`;

/**
 * The read options of the public build page. The data cache keys a fetch on its URL, method, headers
 * and body, so a read of the same path with these options answers with what the page's cache holds.
 */
export const BUILD_PAGE_READ = { tags: [REVALIDATE_TARGETS.builds] };

/** The build as the public build page shows it, from the data cache. Null when there is no such build. */
export const fetchPublicBuild = (slug: string, locale: Locale) => publicGet<BuildDetail>(buildPath(slug, locale), BUILD_PAGE_READ);
