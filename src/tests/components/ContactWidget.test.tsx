import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetTestMocks, toastSpies } from '@sjolystinnovation/app-kit/testing';
import { closeConsentSettings, getConsent, openConsentSettings, setConsent } from '@sjolystinnovation/app-kit/consent';
import ContactWidget, { hiddenOnPath } from '@/components/ContactWidget';
import { CONSENT_OPTIONS } from '@/lib/consent';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import type { Locale } from '@/i18n/config';
import type { CompanyInfo } from '@/lib/companyInfo';

const service = vi.hoisted(() => ({ send: vi.fn() }));
const nav = vi.hoisted(() => ({ pathname: '/no' }));

vi.mock('sonner', async () => (await import('@sjolystinnovation/app-kit/testing')).toastMock());
vi.mock('@/services/contactService', () => ({ default: service }));
vi.mock('next/navigation', async importActual => ({
    ...(await importActual<typeof import('next/navigation')>()),
    usePathname: () => nav.pathname,
}));

const company: CompanyInfo = {
    name: 'Altinnendata',
    legalName: 'ALTINNENDATA AS',
    orgNumber: '938 433 240',
    vatRegistered: false,
    address: 'Mårvegen 21a, 4347 Lye',
    streetAddress: 'Mårvegen 21a',
    postalCode: '4347',
    addressLocality: 'Lye',
    addressRegion: '',
    email: 'havard@altinnendata.no',
    phone: '+47 473 88 759',
};

const tree = (info: CompanyInfo, locale: Locale, consentBanner: boolean) => (
    <DictionaryProvider locale={locale}>
        <ContactWidget company={info} consentBanner={consentBanner} />
    </DictionaryProvider>
);

const renderWidget = (info: CompanyInfo = company, locale: Locale = 'no', consentBanner = false) =>
    render(tree(info, locale, consentBanner));

type User = ReturnType<typeof userEvent.setup>;

const open = (user: User) => user.click(screen.getByRole('button', { name: 'Usikker? Spør oss' }));

const fill = async (user: User, email = 'kari@example.no', name = 'Kari') => {
    await user.type(screen.getByLabelText(/^Navn/), name);
    await user.type(screen.getByLabelText(/^E-post/), email);
    await user.type(screen.getByLabelText(/^Melding/), 'Hei');
};

beforeEach(() => {
    resetTestMocks();
    nav.pathname = '/no';
    // The consent store outlives a test. Reading it starts its listeners, and a focus event makes it read storage again.
    getConsent();
    closeConsentSettings();
    window.localStorage.clear();
    window.dispatchEvent(new Event('focus'));
    service.send.mockReset().mockResolvedValue(undefined);
});

describe('ContactWidget', () => {
    it('opens from the button and shows phone and email as links (no)', async () => {
        const user = userEvent.setup();
        renderWidget();

        const button = screen.getByRole('button', { name: 'Usikker? Spør oss' });
        expect(button).toHaveAttribute('aria-expanded', 'false');
        await open(user);

        expect(button).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getByRole('dialog', { name: 'Kontakt oss' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /\+47 473 88 759/ })).toHaveAttribute('href', 'tel:+4747388759');
        expect(screen.getByRole('link', { name: /havard@altinnendata\.no/ })).toHaveAttribute('href', 'mailto:havard@altinnendata.no');
        expect(screen.getByRole('dialog')).toHaveFocus();
    });

    it('hides a line whose value is empty', async () => {
        const user = userEvent.setup();
        renderWidget({ ...company, phone: '' });

        await open(user);

        expect(document.querySelector('a[href^="tel:"]')).toBeNull();
        expect(screen.queryByText('Ring oss')).not.toBeInTheDocument();
        expect(screen.getByText('Send e-post')).toBeInTheDocument();
    });

    it('shows a value that gives no link as text', async () => {
        const user = userEvent.setup();
        renderWidget({ ...company, email: 'post @altinnendata.no' });

        await open(user);

        expect(screen.getByText('post @altinnendata.no')).toBeInTheDocument();
        expect(document.querySelector('a[href^="mailto:"]')).toBeNull();
    });

    it('sends name, email, message and locale, then thanks the sender by name and address', async () => {
        const user = userEvent.setup();
        renderWidget();

        await open(user);
        await fill(user);
        await user.click(screen.getByRole('button', { name: 'Send melding' }));

        await waitFor(() =>
            expect(service.send).toHaveBeenCalledWith(
                expect.objectContaining({ name: 'Kari', email: 'kari@example.no', message: 'Hei', locale: 'no' }),
            ),
        );
        expect(await screen.findByText('Takk, Kari!')).toBeInTheDocument();
        expect(screen.getByText(/kari@example\.no/)).toBeInTheDocument();
        expect(toastSpies.success).not.toHaveBeenCalled();
    });

    it('shows the sending text on the submit button while a message is in flight', async () => {
        service.send.mockReturnValue(new Promise(() => {}));
        const user = userEvent.setup();
        renderWidget();

        await open(user);
        await fill(user);
        await user.click(screen.getByRole('button', { name: 'Send melding' }));

        expect(await screen.findByRole('button', { name: 'Sender…' })).toBeDisabled();
    });

    it('shows a name with dollar signs as typed in the thanks', async () => {
        const user = userEvent.setup();
        renderWidget();

        await open(user);
        await fill(user, 'kari@example.no', "Kari$'");
        await user.click(screen.getByRole('button', { name: 'Send melding' }));

        expect(await screen.findByRole('heading', { name: "Takk, Kari$'!" })).toBeInTheDocument();
    });

    it('closes from «Lukk» after sending and opens again with an empty form', async () => {
        const user = userEvent.setup();
        renderWidget();

        await open(user);
        await fill(user);
        await user.click(screen.getByRole('button', { name: 'Send melding' }));
        await screen.findByText('Takk, Kari!');
        const closes = screen.getAllByRole('button', { name: 'Lukk' });
        await user.click(closes[closes.length - 1]!);

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Usikker? Spør oss' })).toHaveFocus();
        await open(user);
        expect(screen.getByLabelText(/^Melding/)).toHaveValue('');
    });

    it('stays open on Escape and the close button while a message is sending', async () => {
        let finish: () => void = () => {};
        service.send.mockReturnValue(new Promise<void>(resolve => (finish = resolve)));
        const user = userEvent.setup();
        renderWidget();

        await open(user);
        await fill(user);
        await user.click(screen.getByRole('button', { name: 'Send melding' }));
        await waitFor(() => expect(service.send).toHaveBeenCalled());
        await user.keyboard('{Escape}');
        await user.click(screen.getByRole('button', { name: 'Lukk' }));

        expect(screen.getByRole('dialog')).toBeInTheDocument();
        finish();
        expect(await screen.findByText('Takk, Kari!')).toBeInTheDocument();
    });

    it('keeps the form filled when the API refuses and puts focus back on the submit button', async () => {
        service.send.mockRejectedValue(new Error('down'));
        const user = userEvent.setup();
        renderWidget();

        await open(user);
        await fill(user);
        await user.click(screen.getByRole('button', { name: 'Send melding' }));

        await waitFor(() => expect(service.send).toHaveBeenCalled());
        await waitFor(() => expect(screen.getByRole('button', { name: 'Send melding' })).toHaveFocus());
        expect(screen.getByLabelText(/^Melding/)).toHaveValue('Hei');
        expect(screen.queryByText(/Takk/)).not.toBeInTheDocument();
    });

    it('shows field errors and sends nothing when the email is invalid', async () => {
        const user = userEvent.setup();
        renderWidget();

        await open(user);
        await fill(user, 'kari');
        await user.click(screen.getByRole('button', { name: 'Send melding' }));

        expect(await screen.findByText('Skriv inn en gyldig e-postadresse.')).toBeInTheDocument();
        expect(service.send).not.toHaveBeenCalled();
    });

    it('clears field errors on close and keeps what was typed', async () => {
        const user = userEvent.setup();
        renderWidget();

        await open(user);
        await fill(user, 'kari');
        await user.click(screen.getByRole('button', { name: 'Send melding' }));
        await screen.findByText('Skriv inn en gyldig e-postadresse.');
        await user.keyboard('{Escape}');
        await open(user);

        expect(screen.queryByText('Skriv inn en gyldig e-postadresse.')).not.toBeInTheDocument();
        expect(screen.getByLabelText(/^E-post/)).toHaveValue('kari');
    });

    it('closes on Escape and returns focus to the button', async () => {
        const user = userEvent.setup();
        renderWidget();

        await open(user);
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        await user.keyboard('{Escape}');

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        const button = screen.getByRole('button', { name: 'Usikker? Spør oss' });
        expect(button).toHaveAttribute('aria-expanded', 'false');
        expect(button).toHaveFocus();
    });

    it('sends one request on a double click', async () => {
        service.send.mockReturnValue(new Promise(() => {}));
        const user = userEvent.setup();
        renderWidget();

        await open(user);
        await fill(user);
        await user.dblClick(screen.getByRole('button', { name: 'Send melding' }));

        await waitFor(() => expect(service.send).toHaveBeenCalledTimes(1));
    });

    it('uses English strings (en)', async () => {
        const user = userEvent.setup();
        renderWidget(company, 'en');

        await user.click(screen.getByRole('button', { name: 'Not sure? Ask us' }));

        expect(screen.getByRole('dialog', { name: 'Contact us' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Send message' })).toBeInTheDocument();
    });
});

describe('hiddenOnPath', () => {
    it.each(['/no/contact', '/en/contact/', '/no/admin', '/no/admin/orders/5', '/no/login', '/en/reset-password'])('hides on %s', path => {
        expect(hiddenOnPath(path)).toBe(true);
    });

    it.each(['/no', '/en/builds/x', '/no/contactless', '/no/administrasjon', '/contact'])('shows on %s', path => {
        expect(hiddenOnPath(path)).toBe(false);
    });
});

describe('ContactWidget visibility', () => {
    const button = () => screen.queryByRole('button', { name: 'Usikker? Spør oss' });

    it('renders nothing on the contact page', () => {
        nav.pathname = '/no/contact';
        renderWidget();

        expect(button()).not.toBeInTheDocument();
        expect(screen.queryByTestId('contact-widget-spacer')).not.toBeInTheDocument();
    });

    it('keeps room under the footer while the button shows', () => {
        renderWidget();

        expect(screen.getByTestId('contact-widget-spacer')).toHaveAttribute('aria-hidden', 'true');
    });

    it('waits for the cookie choice', () => {
        renderWidget(company, 'no', true);
        expect(button()).not.toBeInTheDocument();

        act(() => {
            setConsent({ marketing: false, ...CONSENT_OPTIONS });
        });

        expect(button()).toBeInTheDocument();
    });

    it('hides again when cookie settings are reopened', () => {
        renderWidget(company, 'no', true);
        act(() => {
            setConsent({ marketing: false, ...CONSENT_OPTIONS });
        });
        expect(button()).toBeInTheDocument();

        act(() => openConsentSettings());

        expect(button()).not.toBeInTheDocument();
    });

    it('shows at once when the site has no cookie banner', () => {
        renderWidget(company, 'no', false);

        expect(button()).toBeInTheDocument();
    });

    it('closes the box when the path changes to a hidden page', async () => {
        const user = userEvent.setup();
        const { rerender } = renderWidget();
        await open(user);
        expect(screen.getByRole('dialog')).toBeInTheDocument();

        nav.pathname = '/no/contact';
        rerender(tree(company, 'no', false));

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(button()).not.toBeInTheDocument();
    });

    it('opens on the form, not the thanks, after a sent box was hidden by a path change', async () => {
        const user = userEvent.setup();
        const { rerender } = renderWidget();
        await open(user);
        await fill(user);
        await user.click(screen.getByRole('button', { name: 'Send melding' }));
        await screen.findByText('Takk, Kari!');

        nav.pathname = '/no/contact';
        rerender(tree(company, 'no', false));
        nav.pathname = '/no';
        rerender(tree(company, 'no', false));
        await open(user);

        expect(screen.queryByText('Takk, Kari!')).not.toBeInTheDocument();
        expect(screen.getByLabelText(/^Melding/)).toBeInTheDocument();
    });

    it('closes the box when the cookie banner comes back, and shows the pill after a new choice', async () => {
        const user = userEvent.setup();
        renderWidget(company, 'no', true);
        act(() => {
            setConsent({ marketing: false, ...CONSENT_OPTIONS });
        });
        await open(user);
        expect(screen.getByRole('dialog')).toBeInTheDocument();

        act(() => openConsentSettings());
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        act(() => {
            setConsent({ marketing: true, ...CONSENT_OPTIONS });
        });

        expect(button()).toBeInTheDocument();
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
});

describe('ContactWidget before the cookie choice is read', () => {
    afterEach(() => {
        vi.doUnmock('@sjolystinnovation/app-kit/consent');
        vi.resetModules();
    });

    it('renders nothing while consent is not ready, even with a stored choice', async () => {
        // A choice is present and the settings are closed, so only the missing ready flag can hide the button.
        const record = { consentId: '11111111-1111-4111-8111-111111111111', marketing: false, version: 1, decidedAt: new Date().toISOString() };
        vi.resetModules();
        vi.doMock('@sjolystinnovation/app-kit/consent', async importActual => ({
            ...(await importActual<typeof import('@sjolystinnovation/app-kit/consent')>()),
            useConsent: () => ({ ready: false, record, marketing: false, reopened: false }),
        }));
        const { default: Widget } = await import('@/components/ContactWidget');
        const { DictionaryProvider: Provider } = await import('@/i18n/DictionaryProvider');

        render(
            <Provider locale="no">
                <Widget company={company} consentBanner />
            </Provider>,
        );

        expect(screen.queryByRole('button', { name: 'Usikker? Spør oss' })).not.toBeInTheDocument();
    });
});
