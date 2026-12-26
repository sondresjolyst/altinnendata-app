import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LocaleError from '@/app/[locale]/error';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { nbErrorStateStrings as nb } from '@sjolystinnovation/app-kit/locales/nb';
import { defaultErrorStateStrings } from '@sjolystinnovation/app-kit/ui';
import { CLIENT_ERROR_PATH } from '@/lib/clientError';

const renderError = (locale: 'no' | 'en', error: Error = new Error('API unreachable')) =>
    render(
        <DictionaryProvider locale={locale}>
            <LocaleError error={error} />
        </DictionaryProvider>,
    );

const originalLocation = window.location;
let reload: ReturnType<typeof vi.fn>;
let sendBeacon: ReturnType<typeof vi.fn>;

/** The report the page sent, parsed from the beacon's body. */
const sentReport = async () => JSON.parse(await (sendBeacon.mock.calls[0][1] as Blob).text());

describe('error boundary', () => {
    beforeEach(() => {
        reload = vi.fn();
        Object.defineProperty(window, 'location', { configurable: true, value: { ...originalLocation, pathname: '/no/builds/a/buy', reload } });
        sendBeacon = vi.fn(() => true);
        Object.defineProperty(navigator, 'sendBeacon', { configurable: true, value: sendBeacon });
    });

    afterEach(() => {
        Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
    });

    it('says the site is temporarily unavailable, in the reader\'s language', () => {
        renderError('no');
        expect(screen.getByRole('heading')).toHaveTextContent(nb.title);
        expect(screen.getByText(nb.body)).toBeInTheDocument();
    });

    it('is translated', () => {
        renderError('en');
        expect(screen.getByRole('heading')).toHaveTextContent(defaultErrorStateStrings.title);
    });

    it('reloads the whole page when the reader tries again', async () => {
        renderError('no');
        await userEvent.click(screen.getByRole('button', { name: nb.tryAgain }));

        expect(reload).toHaveBeenCalledOnce();
    });

    it('offers a way out to the front page in the current locale', () => {
        renderError('en');
        expect(screen.getByRole('link')).toHaveAttribute('href', '/en');
    });

    it('does not show the reader the underlying error', () => {
        renderError('no');
        expect(document.body.textContent).not.toContain('API unreachable');
    });

    it('reports the error to the server once, with the page path', async () => {
        const error = Object.assign(new TypeError('(0 , p.$) is not a function'), { digest: 'abc123' });
        renderError('no', error);

        expect(sendBeacon).toHaveBeenCalledOnce();
        expect(sendBeacon.mock.calls[0][0]).toBe(CLIENT_ERROR_PATH);
        expect(await sentReport()).toMatchObject({ path: '/no/builds/a/buy', name: 'TypeError', message: '(0 , p.$) is not a function', digest: 'abc123' });
    });

    it('scrubs tokens and query strings from the message and stack before sending', async () => {
        const error = new Error('Failed to load /no/shop/pay/payTOKEN?token=secret123');
        error.stack = 'Error at x (https://www.altinnendata.no/no/shop/pay/payTOKEN?a=b)';
        renderError('no', error);

        const report = await sentReport();
        expect(JSON.stringify(report)).not.toMatch(/payTOKEN|secret123/);
        expect(report.message).toBe('Failed to load /no/shop/pay/[token]');
    });

    it('falls back to fetch when the beacon is refused', () => {
        sendBeacon.mockReturnValue(false);
        const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));
        renderError('no');

        expect(fetchMock).toHaveBeenCalledWith(CLIENT_ERROR_PATH, expect.objectContaining({ method: 'POST', keepalive: true }));
        fetchMock.mockRestore();
    });

    it('still shows the page when reporting throws', () => {
        sendBeacon.mockImplementation(() => {
            throw new Error('blocked');
        });
        renderError('no');
        expect(screen.getByRole('heading')).toHaveTextContent(nb.title);
    });
});
