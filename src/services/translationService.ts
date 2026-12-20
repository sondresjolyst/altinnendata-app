import type { Locale } from '@/i18n/config';
import type { TranslatableFields } from '@/lib/translation';

export type { TranslatableFields };

// The most texts /api/translate/texts takes in one request.
const MAX_TEXTS = 40;

async function post<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal,
    });

    if (!response.ok) {
        const error = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(error?.message ?? `Translation failed (${response.status})`);
    }

    return response.json();
}

const TranslationService = {
    /** Translates each text, in requests of at most {@link MAX_TEXTS}, and answers in the same order. */
    translateTexts: async (texts: string[], from: Locale, to: Locale, signal?: AbortSignal): Promise<string[]> => {
        const translated: string[] = [];
        for (let start = 0; start < texts.length; start += MAX_TEXTS) {
            const chunk = texts.slice(start, start + MAX_TEXTS);
            const body = await post<{ texts?: unknown }>('/api/translate/texts', { texts: chunk, from, to }, signal);
            if (!Array.isArray(body.texts)) throw new Error('Translation failed (no texts in the answer)');
            translated.push(...(body.texts as string[]));
        }
        return translated;
    },

    translate: (fields: TranslatableFields, from: Locale, to: Locale, signal?: AbortSignal): Promise<TranslatableFields> =>
        post<TranslatableFields>('/api/translate', { fields, from, to }, signal),
};

export default TranslationService;
