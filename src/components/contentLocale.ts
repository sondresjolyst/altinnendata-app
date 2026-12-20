"use client";

import { createContext, useContext } from 'react';
import type { Locale } from '@/i18n/config';
import { useDictionary } from '@/i18n/DictionaryProvider';

/** The language of the content being edited, which can differ from the admin's own language. */
export const ContentLocaleContext = createContext<Locale | null>(null);

/** The language of the sections being edited, or the admin's language when no tab sets one. */
export function useContentLocale(): Locale {
    const { locale } = useDictionary();
    return useContext(ContentLocaleContext) ?? locale;
}
