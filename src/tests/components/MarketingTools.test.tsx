import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import MarketingTools from '@/components/MarketingTools';
import { isTrackedPath } from '@/lib/marketingRoutes';

const pathname = vi.hoisted(() => ({ current: '/no' as string | null }));

vi.mock('next/navigation', () => ({ usePathname: () => pathname.current }));

vi.mock('@sjolystinnovation/app-kit/consent', () => {
    const stub = (name: string) => function Stub(props: Record<string, unknown>) {
        return <i data-testid={name} data-props={JSON.stringify(props)} />;
    };
    return { MetaPixel: stub('meta'), TikTokPixel: stub('tiktok'), GoogleAnalytics: stub('ga') };
});

const META = '123456789012345';
const TIKTOK = 'C4A1B2C3D4E5F6G7H8I9';
const GA = 'G-ABC123DEF4';
const NOTICE = '2026-12-meta-tiktok-ga';

const props = (testId: string) => JSON.parse(screen.getByTestId(testId).dataset.props!);

describe('isTrackedPath', () => {
    it.each([
        '/no', '/en', '/no/about', '/en/articles', '/no/articles/some-article', '/no/builds', '/en/builds/a-build',
        '/no/builds/a-build/buy', '/no/contact', '/no/cookies', '/no/faq', '/no/privacy', '/en/terms',
    ])('loads the tools on %s', path => {
        expect(isTrackedPath(path)).toBe(true);
    });

    it.each([
        '/no/login', '/en/reset-password', '/no/admin', '/no/admin/shop/orders/12', '/no/profile', '/no/shop/return',
        '/no/shop/pay', '/no/shop/pay/abc123', '/no/no-such-page', '/no/builds/a-build/buy/more', '/about', '/de/about', '/', null,
    ])('loads no tool on %s', path => {
        expect(isTrackedPath(path)).toBe(false);
    });
});

describe('MarketingTools', () => {
    beforeEach(() => {
        pathname.current = '/no';
    });

    it('mounts all three tools on a public page, the Meta Pixel without automatic events', () => {
        render(<MarketingTools metaPixelId={META} tikTokPixelId={TIKTOK} googleAnalyticsId={GA} />);

        expect(props('meta')).toEqual({ noticeVersion: NOTICE, pixelId: META });
        expect(props('tiktok')).toEqual({ noticeVersion: NOTICE, pixelId: TIKTOK });
        expect(props('ga')).toEqual({ noticeVersion: NOTICE, measurementId: GA });
    });

    it('mounts only the tools that have an ID', () => {
        render(<MarketingTools metaPixelId={null} tikTokPixelId={TIKTOK} googleAnalyticsId={null} />);

        expect(screen.queryByTestId('meta')).toBeNull();
        expect(screen.getByTestId('tiktok')).toBeInTheDocument();
        expect(screen.queryByTestId('ga')).toBeNull();
    });

    it.each(['/no/reset-password', '/en/admin', '/no/shop/return'])('mounts no tool on %s', path => {
        pathname.current = path;
        const { container } = render(<MarketingTools metaPixelId={META} tikTokPixelId={TIKTOK} googleAnalyticsId={GA} />);

        expect(container).toBeEmptyDOMElement();
    });

    it('unmounts the tools on a client navigation to an excluded page', () => {
        const tools = () => <MarketingTools metaPixelId={META} tikTokPixelId={TIKTOK} googleAnalyticsId={GA} />;
        const { container, rerender } = render(tools());
        expect(container.childElementCount).toBe(3);

        pathname.current = '/no/shop/return';
        rerender(tools());

        expect(container).toBeEmptyDOMElement();
    });
});
