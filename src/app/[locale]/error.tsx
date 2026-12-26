'use client';

import { useEffect } from 'react';
import { ErrorState } from '@sjolystinnovation/app-kit/ui';
import { nbErrorStateStrings } from '@sjolystinnovation/app-kit/locales/nb';
import { useDictionary } from '@/i18n/DictionaryProvider';
import { localeHref } from '@/i18n/config';
import { sendClientError } from '@/lib/clientError';

/**
 * Shown when a page cannot be rendered. The response is still a 500.
 * Trying again reloads the whole page, so a page left open across a deploy gets the new build's scripts.
 */
export default function LocaleError({ error }: { error: Error & { digest?: string } }) {
    const { locale } = useDictionary();

    useEffect(() => {
        sendClientError(error);
    }, [error]);

    return (
        <ErrorState
            reset={() => window.location.reload()}
            homeHref={localeHref(locale, '/')}
            strings={locale === 'no' ? nbErrorStateStrings : undefined}
        />
    );
}
