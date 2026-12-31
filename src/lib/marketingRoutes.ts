import { isLocale } from '@/i18n/config';

/**
 * The public pages, below the locale segment, that load the marketing tools after consent. Any page not listed here,
 * new ones included, loads none of them.
 */
const TRACKED_PATHS: readonly RegExp[] = [
    /^$/,
    /^\/about$/,
    /^\/articles$/,
    /^\/articles\/[^/]+$/,
    /^\/builds$/,
    /^\/builds\/[^/]+$/,
    /^\/builds\/[^/]+\/buy$/,
    /^\/contact$/,
    /^\/cookies$/,
    /^\/faq$/,
    /^\/privacy$/,
    /^\/terms$/,
];

/** Whether the marketing tools may load on `pathname`, the full path with its locale. */
export function isTrackedPath(pathname: string | null): boolean {
    if (!pathname) return false;
    const [, locale, ...rest] = pathname.split('/');
    if (!isLocale(locale)) return false;
    const below = rest.length === 0 ? '' : `/${rest.join('/')}`;
    return TRACKED_PATHS.some(path => path.test(below));
}
