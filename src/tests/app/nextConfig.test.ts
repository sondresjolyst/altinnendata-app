import { describe, it, expect } from 'vitest';
import config from '../../../next.config';

const TIKTOK = 'https://analytics.tiktok.com https://analytics-ipv6.tiktokw.us https://ads.tiktok.com';
const GOOGLE_TAG = 'https://www.googletagmanager.com';
const GOOGLE_ANALYTICS = 'https://*.google-analytics.com';

/** The "Google Ads" section of https://developers.google.com/tag-platform/security/guides/csp, with .no as the Google TLD. */
const GOOGLE_ADS: Record<string, string[]> = {
    'script-src': [GOOGLE_TAG, 'https://www.googleadservices.com', 'https://www.google.com'],
    'img-src': [
        GOOGLE_TAG, 'https://www.googleadservices.com', 'https://googleads.g.doubleclick.net',
        'https://pagead2.googlesyndication.com', 'https://www.google.com', 'https://www.google.no',
    ],
    'connect-src': [
        GOOGLE_TAG, 'https://www.googleadservices.com', 'https://googleads.g.doubleclick.net',
        'https://pagead2.googlesyndication.com', 'https://www.google.com', 'https://www.google.no', 'https://ad.doubleclick.net',
    ],
    'frame-src': [GOOGLE_TAG],
};

/** The page CSP's directives by name. */
async function csp(): Promise<Map<string, string>> {
    const rules = (await config.headers?.()) ?? [];
    const value = rules.flatMap(rule => rule.headers).find(header => header.key === 'Content-Security-Policy')?.value ?? '';
    return new Map(value.split(';').map(part => part.trim()).filter(Boolean).map(part => {
        const [name, ...sources] = part.split(/\s+/);
        return [name!, sources.join(' ')];
    }));
}

describe('the CSP', () => {
    it('lets the Meta Pixel and the TikTok Pixel load and send', async () => {
        const directives = await csp();

        expect(directives.get('script-src')).toContain(`https://connect.facebook.net ${TIKTOK}`);
        expect(directives.get('img-src')).toContain(`https://www.facebook.com ${TIKTOK}`);
        expect(directives.get('connect-src')).toContain(`https://www.facebook.com https://connect.facebook.net ${TIKTOK}`);
    });

    it('lets Google Analytics load and send', async () => {
        const directives = await csp();

        expect(directives.get('script-src')?.split(' ')).toContain(GOOGLE_TAG);
        expect(directives.get('img-src')).toContain(`${GOOGLE_TAG} ${GOOGLE_ANALYTICS}`);
        expect(directives.get('connect-src')).toContain(`${GOOGLE_TAG} ${GOOGLE_ANALYTICS} https://*.google.com`);
    });

    it.each(Object.entries(GOOGLE_ADS))('allows every %s source Google lists for Google Ads tags', async (directive, hosts) => {
        const sources = (await csp()).get(directive)?.split(' ') ?? [];

        expect(sources).toEqual(expect.arrayContaining(hosts));
    });

    it('lists each source once', async () => {
        for (const directive of (await csp()).values()) {
            const sources = directive.split(' ');
            expect(sources).toEqual([...new Set(sources)]);
        }
    });

    it('allows the frame schemes TikTok asks for, the Google tag and the Meta Pixel', async () => {
        expect((await csp()).get('frame-src')).toBe(`bytedance: sslocal: ${GOOGLE_TAG} https://www.facebook.com`);
    });

    it('lets the Meta Pixel post its form to Meta', async () => {
        expect((await csp()).get('form-action')).toBe("'self' https://www.facebook.com");
    });

    it("keeps the Meta Pixel's Cloud Run and AWS calls blocked", async () => {
        for (const directive of (await csp()).values()) {
            expect(directive).not.toContain('a.run.app');
            expect(directive).not.toContain('on.aws');
        }
    });
});
