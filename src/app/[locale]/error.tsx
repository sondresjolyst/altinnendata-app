'use client';

import { ErrorState } from '@sjolystinnovation/app-kit/ui';
import { nbErrorStateStrings } from '@sjolystinnovation/app-kit/locales/nb';
import { useDictionary } from '@/i18n/DictionaryProvider';
import { localeHref } from '@/i18n/config';

/**
 * Shown when a page cannot be rendered. The response is still a 500.
 * Trying again fetches the page anew, so a passing API outage or a page left open across a deploy recovers.
 */
export default function LocaleError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
    const { locale } = useDictionary();

    return (
        <ErrorState
            reset={retry}
            homeHref={localeHref(locale, '/')}
            strings={locale === 'no' ? nbErrorStateStrings : undefined}
        />
    );
}
