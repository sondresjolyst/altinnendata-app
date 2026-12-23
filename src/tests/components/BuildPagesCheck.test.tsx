import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { StrictMode } from 'react';
import { render } from '@testing-library/react';
import BuildPagesCheck from '@/components/BuildPagesCheck';
import { checkBuildPages } from '@/lib/buildPagesCheck';

vi.mock('@/lib/buildPagesCheck', () => ({ checkBuildPages: vi.fn() }));

describe('BuildPagesCheck', () => {
    beforeEach(() => vi.mocked(checkBuildPages).mockReset());

    it('checks the build once per page view, also when effects run twice', () => {
        const { rerender } = render(<StrictMode><BuildPagesCheck slug="gaming-pc" /></StrictMode>);
        rerender(<StrictMode><BuildPagesCheck slug="gaming-pc" /></StrictMode>);

        expect(checkBuildPages).toHaveBeenCalledTimes(1);
        expect(checkBuildPages).toHaveBeenCalledWith('gaming-pc');
    });

    it('checks the new build when the page moves to another one', () => {
        const { rerender } = render(<BuildPagesCheck slug="gaming-pc" />);
        rerender(<BuildPagesCheck slug="kontor-pc" />);

        expect(vi.mocked(checkBuildPages).mock.calls).toEqual([['gaming-pc'], ['kontor-pc']]);
    });

    it('renders nothing', () => {
        const { container } = render(<BuildPagesCheck slug="gaming-pc" />);

        expect(container).toBeEmptyDOMElement();
    });
});

describe('checkBuildPages', () => {
    const fetchSpy = vi.fn();

    beforeEach(() => {
        fetchSpy.mockReset().mockResolvedValue({ ok: true });
        vi.stubGlobal('fetch', fetchSpy);
    });
    afterEach(() => vi.unstubAllGlobals());

    it('posts the slug to the open route with keepalive and does not wait for it', async () => {
        const { checkBuildPages: check } = await vi.importActual<typeof import('@/lib/buildPagesCheck')>('@/lib/buildPagesCheck');
        fetchSpy.mockReturnValue(new Promise(() => {}));

        expect(check('gaming-pc')).toBeUndefined();
        expect(fetchSpy).toHaveBeenCalledWith('/api/shop/held', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ slug: 'gaming-pc' }),
            keepalive: true,
        });
    });

    it('swallows a failed request', async () => {
        const { checkBuildPages: check } = await vi.importActual<typeof import('@/lib/buildPagesCheck')>('@/lib/buildPagesCheck');
        fetchSpy.mockRejectedValue(new Error('offline'));

        expect(() => check('gaming-pc')).not.toThrow();
        await Promise.resolve();
    });
});
