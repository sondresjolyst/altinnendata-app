import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import { getConsent, setConsent } from '@sjolystinnovation/app-kit/consent';
import DroppedToolCookies from '@/components/DroppedToolCookies';
import { CONSENT_OPTIONS } from '@/lib/consent';
import type { MarketingConfig } from '@/services/marketingService';

const META = '123456789012345';
const TIKTOK = 'C4A1B2C3D4E5F6G7H8I9';
const GA = 'G-ABC123DEF4';
const ALL_ON: MarketingConfig = { metaPixelId: META, tikTokPixelId: TIKTOK, googleAnalyticsId: GA };

const META_COOKIES = ['_fbp', '_fbc'];
const TIKTOK_COOKIES = ['_ttp', 'ttcsid', `ttcsid_${TIKTOK}`];
const GA_COOKIES = ['_ga', '_ga_ABC123DEF4'];

function plantCookies() {
    for (const name of [...META_COOKIES, ...TIKTOK_COOKIES, ...GA_COOKIES]) document.cookie = `${name}=1; path=/`;
}

const cookieNames = () => document.cookie.split(';').map(pair => pair.split('=')[0]!.trim()).filter(Boolean).sort();

beforeEach(() => {
    for (const name of cookieNames()) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
    window.localStorage.clear();
    setConsent({ marketing: true, ...CONSENT_OPTIONS });
    plantCookies();
});

describe('DroppedToolCookies', () => {
    it.each([
        ['Meta Pixel', { ...ALL_ON, metaPixelId: null }, [...TIKTOK_COOKIES, ...GA_COOKIES]],
        ['TikTok Pixel', { ...ALL_ON, tikTokPixelId: null }, [...META_COOKIES, ...GA_COOKIES]],
        ['Google Analytics', { ...ALL_ON, googleAnalyticsId: null }, [...META_COOKIES, ...TIKTOK_COOKIES]],
    ])('removes only the %s cookies when the admin turned it off', (_, config, kept) => {
        render(<DroppedToolCookies config={config} />);

        expect(cookieNames()).toEqual([...kept].sort());
    });

    it('removes every tool cookie when the admin turned all three off', () => {
        render(<DroppedToolCookies config={{ metaPixelId: null, tikTokPixelId: null, googleAnalyticsId: null }} />);

        expect(cookieNames()).toEqual([]);
    });

    it('keeps every cookie while all three tools are on', () => {
        render(<DroppedToolCookies config={ALL_ON} />);

        expect(cookieNames()).toEqual([...META_COOKIES, ...TIKTOK_COOKIES, ...GA_COOKIES].sort());
    });

    it('keeps every cookie when the config could not be read', () => {
        render(<DroppedToolCookies config={null} />);

        expect(cookieNames()).toEqual([...META_COOKIES, ...TIKTOK_COOKIES, ...GA_COOKIES].sort());
    });

    it('removes the cookies of a dropped tool for a visitor whose choice was for an older notice', () => {
        window.localStorage.clear();
        setConsent({ marketing: true, noticeVersion: '2026-06-meta' });
        expect(getConsent(CONSENT_OPTIONS).marketing).toBe(false);

        render(<DroppedToolCookies config={{ ...ALL_ON, metaPixelId: null }} />);

        expect(cookieNames()).toEqual([...TIKTOK_COOKIES, ...GA_COOKIES].sort());
    });

    it('removes the cookies of a dropped tool for a visitor who later rejected', () => {
        setConsent({ marketing: false, ...CONSENT_OPTIONS });

        render(<DroppedToolCookies config={{ ...ALL_ON, googleAnalyticsId: null }} />);

        expect(cookieNames()).toEqual([...META_COOKIES, ...TIKTOK_COOKIES].sort());
    });
});
