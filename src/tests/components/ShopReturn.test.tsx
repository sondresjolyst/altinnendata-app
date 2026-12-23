import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import ShopReturn from '@/components/shop/ShopReturn';
import ShopService, { type OrderStatusInfo } from '@/services/shopService';
import { checkBuildPages } from '@/lib/buildPagesCheck';

const search = vi.hoisted(() => ({ token: 'abc123' as string | null }));

vi.mock('next/navigation', () => ({
    useSearchParams: () => new URLSearchParams(search.token ? { token: search.token } : {}),
}));
vi.mock('@/services/shopService', () => ({ default: { orderStatus: vi.fn() } }));
vi.mock('@/lib/buildPagesCheck', () => ({ checkBuildPages: vi.fn() }));

const orderStatus = vi.mocked(ShopService.orderStatus);

const info = (overrides: Partial<OrderStatusInfo> = {}): OrderStatusInfo => ({
    status: 'Reserved',
    reference: 'AID-001001-9C0D1E2F',
    buildTitle: 'Gaming PC',
    totalInOre: 1299000,
    deliveryMethod: 'Shipping',
    ...overrides,
});

const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });

describe('ShopReturn', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        search.token = 'abc123';
        orderStatus.mockReset();
        vi.mocked(checkBuildPages).mockReset();
    });
    afterEach(() => vi.useRealTimers());

    it('shows Betalingen er reservert with the total and reference for a reserved order', async () => {
        orderStatus.mockResolvedValue(info());
        render(<ShopReturn locale="no" />);
        await settle();

        expect(screen.getByRole('heading', { name: 'Betalingen er reservert' })).toBeInTheDocument();
        expect(screen.getByText(/Vi har reservert (kr\s)?12\s990(\skr)? i Vipps for Gaming PC\./)).toBeInTheDocument();
        expect(screen.getByText('Ordrenummer AID-001001-9C0D1E2F. Du får en ordrebekreftelse på e-post.')).toBeInTheDocument();
        expect(screen.getByText(/Vi har reservert .* i Vipps for Gaming PC\.$/)).toBeInTheDocument();
        expect(document.body.textContent).not.toMatch(/trekkes|levering|henting/i);
        expect(screen.getByRole('link', { name: 'Til datamaskinene' })).toHaveAttribute('href', '/no/builds');
        expect(orderStatus).toHaveBeenCalledWith('abc123');
    });

    it('says the money is taken, not reserved, for a paid order', async () => {
        orderStatus.mockResolvedValue(info({ status: 'Paid' }));
        render(<ShopReturn locale="no" />);
        await settle();

        expect(screen.getByRole('heading', { name: 'Betalingen er gjennomført' })).toBeInTheDocument();
        expect(screen.getByText(/Vi har trukket .*12\s990.* i Vipps for Gaming PC\./)).toBeInTheDocument();
        expect(screen.queryByText(/trekkes når du får maskinen/)).not.toBeInTheDocument();
    });

    it('writes a build title with $ patterns as typed', async () => {
        orderStatus.mockResolvedValue(info({ buildTitle: 'PC $& $1' }));
        render(<ShopReturn locale="no" />);
        await settle();

        expect(screen.getByText(/for PC \$& \$1\./)).toBeInTheDocument();
    });

    it('keeps polling while Pending and offers Sjekk igjen', async () => {
        orderStatus.mockResolvedValueOnce(info({ status: 'Pending' })).mockResolvedValue(info({ status: 'Reserved' }));
        render(<ShopReturn locale="no" />);
        await settle();

        expect(screen.getByRole('heading', { name: 'Venter på Vipps' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Sjekk igjen' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Kontakt oss' })).toHaveAttribute('href', '/no/contact');

        await act(async () => { await vi.advanceTimersByTimeAsync(4000); });
        expect(screen.getByRole('heading', { name: 'Betalingen er reservert' })).toBeInTheDocument();
    });

    it('stops polling after the retries and checks again on Sjekk igjen', async () => {
        orderStatus.mockResolvedValue(info({ status: 'Pending' }));
        render(<ShopReturn locale="no" />);
        await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
        const calls = orderStatus.mock.calls.length;

        expect(calls).toBe(9);
        await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
        expect(orderStatus).toHaveBeenCalledTimes(calls);

        orderStatus.mockResolvedValue(info({ status: 'Reserved' }));
        fireEvent.click(screen.getByRole('button', { name: 'Sjekk igjen' }));
        await settle();
        expect(screen.getByRole('heading', { name: 'Betalingen er reservert' })).toBeInTheDocument();
    });

    it('stays pending with Sjekk igjen when the status cannot be loaded', async () => {
        orderStatus.mockRejectedValue(new Error('Bad gateway'));
        render(<ShopReturn locale="no" />);
        await settle();

        expect(screen.getByRole('heading', { name: 'Venter på Vipps' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Sjekk igjen' })).toBeInTheDocument();
    });

    it.each(['Failed', 'Cancelled'] as const)('shows the failed state for %s', async status => {
        orderStatus.mockResolvedValue(info({ status }));
        render(<ShopReturn locale="no" />);
        await settle();

        expect(screen.getByRole('heading', { name: 'Betalingen ble ikke fullført' })).toBeInTheDocument();
        expect(screen.getByText('Ingen penger er trukket. Ta kontakt med oss hvis du lurer på noe.')).toBeInTheDocument();
        expect(document.body.textContent).not.toMatch(/ledig/);
        expect(screen.getByRole('link', { name: 'Til datamaskinene' })).toHaveAttribute('href', '/no/builds');
    });

    it.each([
        ['no', 'Betalt tilbake', 'Beløpet er betalt tilbake.'],
        ['en', 'Refunded', 'The amount has been refunded.'],
    ] as const)('says the amount is refunded for a refunded order (%s)', async (locale, title, body) => {
        orderStatus.mockResolvedValue(info({ status: 'Refunded' }));
        render(<ShopReturn locale={locale} />);
        await settle();

        expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
        expect(screen.getByText(body)).toBeInTheDocument();
    });

    it('shows the failed state when the token is unknown', async () => {
        orderStatus.mockResolvedValue(null);
        render(<ShopReturn locale="no" />);
        await settle();

        expect(screen.getByRole('heading', { name: 'Betalingen ble ikke fullført' })).toBeInTheDocument();
    });

    it('shows the failed state without asking the API when there is no token', async () => {
        search.token = null;
        render(<ShopReturn locale="no" />);

        // Not even a first frame of the pending state.
        expect(screen.getByRole('heading', { name: 'Betalingen ble ikke fullført' })).toBeInTheDocument();
        await settle();

        expect(screen.getByRole('heading', { name: 'Betalingen ble ikke fullført' })).toBeInTheDocument();
        expect(orderStatus).not.toHaveBeenCalled();
    });

    it('shows the English texts on /en', async () => {
        orderStatus.mockResolvedValue(info());
        render(<ShopReturn locale="en" />);
        await settle();

        expect(screen.getByRole('heading', { name: 'The payment is reserved' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'To the computers' })).toHaveAttribute('href', '/en/builds');
    });

    describe('the build pages check', () => {
        it.each(['Reserved', 'Paid', 'Failed'] as const)('checks the build once for a %s order, however often the page renders', async status => {
            orderStatus.mockResolvedValue(info({ status, buildSlug: 'gaming-pc' }));
            render(<ShopReturn locale="no" />);
            await settle();
            await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });

            expect(checkBuildPages).toHaveBeenCalledTimes(1);
            expect(checkBuildPages).toHaveBeenCalledWith('gaming-pc');
        });

        it('sends no check while the order is pending and one once Vipps gives the final status', async () => {
            orderStatus.mockResolvedValueOnce(info({ status: 'Pending', buildSlug: 'gaming-pc' })).mockResolvedValueOnce(info({ status: 'Pending', buildSlug: 'gaming-pc' })).mockResolvedValue(info({ status: 'Paid', buildSlug: 'gaming-pc' }));
            render(<ShopReturn locale="no" />);
            await settle();
            expect(screen.getByRole('heading', { name: 'Venter på Vipps' })).toBeInTheDocument();
            expect(checkBuildPages).not.toHaveBeenCalled();

            await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
            expect(screen.getByRole('heading', { name: 'Betalingen er gjennomført' })).toBeInTheDocument();
            expect(checkBuildPages).toHaveBeenCalledTimes(1);
            expect(checkBuildPages).toHaveBeenCalledWith('gaming-pc');
        });

        it('sends no check for an order that stays pending', async () => {
            orderStatus.mockResolvedValue(info({ status: 'Pending', buildSlug: 'gaming-pc' }));
            render(<ShopReturn locale="no" />);
            await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });

            expect(checkBuildPages).not.toHaveBeenCalled();
        });

        it('checks nothing for an unknown order or an order without a build slug', async () => {
            orderStatus.mockResolvedValueOnce(null);
            const { unmount } = render(<ShopReturn locale="no" />);
            await settle();
            unmount();

            orderStatus.mockResolvedValue(info());
            render(<ShopReturn locale="no" />);
            await settle();

            expect(checkBuildPages).not.toHaveBeenCalled();
        });
    });
});
