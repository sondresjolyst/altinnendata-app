import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LocaleError from '@/app/[locale]/error';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { nbErrorStateStrings as nb } from '@sjolystinnovation/app-kit/locales/nb';
import { defaultErrorStateStrings } from '@sjolystinnovation/app-kit/ui';

const renderError = (locale: 'no' | 'en', retry = vi.fn()) => {
    render(
        <DictionaryProvider locale={locale}>
            <LocaleError error={new Error('API unreachable')} retry={retry} />
        </DictionaryProvider>,
    );
    return retry;
};

describe('error boundary', () => {
    it('says the site is temporarily unavailable, in the reader\'s language', () => {
        renderError('no');
        expect(screen.getByRole('heading')).toHaveTextContent(nb.title);
        expect(screen.getByText(nb.body)).toBeInTheDocument();
    });

    it('is translated', () => {
        renderError('en');
        expect(screen.getByRole('heading')).toHaveTextContent(defaultErrorStateStrings.title);
    });

    it('lets the reader try again, which fetches the page anew', async () => {
        const retry = renderError('no');
        await userEvent.click(screen.getByRole('button', { name: nb.tryAgain }));

        expect(retry).toHaveBeenCalledOnce();
    });

    it('offers a way out to the front page in the current locale', () => {
        renderError('en');
        expect(screen.getByRole('link')).toHaveAttribute('href', '/en');
    });

    it('does not show the reader the underlying error', () => {
        renderError('no');
        expect(document.body.textContent).not.toContain('API unreachable');
    });
});
