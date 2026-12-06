"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CredentialsForm, defaultLoginPageStrings } from '@sjolystinnovation/app-kit/session/react';
import { nbLoginPageStrings } from '@sjolystinnovation/app-kit/locales/nb';
import { useCredentialsFormStrings } from '@/components/CredentialsForm';
import { useDictionary } from '@/i18n/DictionaryProvider';
import { localeHref } from '@/i18n/config';
import { trackLogin } from '@/lib/pixelEvents';

/**
 * The sign-in page, laid out as app-kit's LoginPage, whose sign-in has no hook of its own. CredentialsForm calls
 * onSignedIn once for each sign-in that succeeded, so Google Analytics gets login there, before the redirect.
 */
export default function Login() {
    const { locale } = useDictionary();
    const router = useRouter();
    const text = { ...defaultLoginPageStrings, ...(locale === 'no' ? nbLoginPageStrings : undefined) };

    return (
        <div className="max-w-md mx-auto px-4 py-16">
            <h1 className="text-auth-title font-auth-title text-auth-heading mb-6">{text.title}</h1>
            <CredentialsForm
                strings={useCredentialsFormStrings()}
                onSignedIn={() => {
                    trackLogin();
                    router.push(localeHref(locale, '/admin'));
                    router.refresh();
                }}
            />
            <p className="mt-6 text-sm text-auth-text">
                <Link href={localeHref(locale, '/reset-password')} className="font-auth-link text-auth-link hover:text-auth-link-hover transition-colors">
                    {text.forgotPassword}
                </Link>
            </p>
        </div>
    );
}
