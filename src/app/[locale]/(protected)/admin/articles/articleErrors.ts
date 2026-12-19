import { useState } from 'react';
import type { Locale } from '@/i18n/config';
import type { ArticleSection } from '@/services/articleService';
import type { BlockErrors } from './ArticleSectionEditors';

/**
 * The form's errors. `form` holds `cover`, `slug`, `general`, and per language `no.title`,
 * `no.summary` and `no.sections`. `blocks` holds each block's errors by language and block id.
 */
export interface FormErrors {
    form: Record<string, string>;
    blocks: Partial<Record<Locale, Record<string, BlockErrors>>>;
}

const EMPTY: FormErrors = { form: {}, blocks: {} };

// Translations[1].Sections[3].Alt, Translations[1].Summary or Translations[1].Sections.
const TRANSLATION_KEY = /^translations\[(\d+)\](?:\.(\w+)(?:\[(\d+)\](?:\.(\w+))?)?)?$/i;

const lowerFirst = (name: string) => name.charAt(0).toLowerCase() + name.slice(1);

/**
 * Maps the API's field errors back to the form. `locales` are the languages in the order they were
 * sent, so `Translations[i]` is `locales[i]`, and a block index is the block's place in that language.
 */
export function apiErrorsToForm(
    fields: Record<string, string[]>,
    locales: readonly Locale[],
    sections: Record<Locale, { sections: ArticleSection[] }>,
): FormErrors {
    const found: FormErrors = { form: {}, blocks: {} };
    const general: string[] = [];

    for (const [key, messages] of Object.entries(fields)) {
        const message = messages.join(' ');
        if (/^coverImageId$/i.test(key)) {
            found.form.cover = message;
            continue;
        }
        if (/^slug$/i.test(key)) {
            found.form.slug = message;
            continue;
        }

        const match = TRANSLATION_KEY.exec(key);
        const locale = match ? locales[Number(match[1])] : undefined;
        if (!match || !locale) {
            general.push(message);
            continue;
        }

        const [, , property = '', index, field] = match;
        const name = property.toLowerCase();
        if (name === 'sections' && index != null) {
            const section = sections[locale].sections[Number(index)];
            if (!section) {
                found.form[`${locale}.sections`] = message;
                continue;
            }
            const blocks = (found.blocks[locale] ??= {});
            const own = (blocks[section.id] ??= {});
            own[field ? lowerFirst(field) : 'block'] = message;
        } else if (name === 'title' || name === 'summary' || name === 'sections') {
            found.form[`${locale}.${name}`] = message;
        } else {
            general.push(message);
        }
    }

    if (general.length > 0) found.form.general = general.join(' ');
    return found;
}

const hasAny = (errors: FormErrors) =>
    Object.keys(errors.form).length > 0 || Object.values(errors.blocks).some(blocks => blocks && Object.keys(blocks).length > 0);

const inLocale = (errors: FormErrors, locale: Locale) =>
    Object.keys(errors.form).some(key => key.startsWith(`${locale}.`)) || Object.keys(errors.blocks[locale] ?? {}).length > 0;

/** The form's errors, with the helpers that read, map and clear them. */
export function useFormErrors() {
    const [current, set] = useState<FormErrors>(EMPTY);

    const clearForm = (key: string) =>
        set(prev => {
            if (!(key in prev.form)) return prev;
            const form = { ...prev.form };
            delete form[key];
            return { ...prev, form };
        });

    const clearBlock = (locale: Locale, id: string, field: string) =>
        set(prev => {
            const own = prev.blocks[locale]?.[id];
            if (!own || !(field in own)) return prev;
            const rest = { ...own };
            delete rest[field];
            const blocks = { ...prev.blocks[locale] };
            if (Object.keys(rest).length > 0) blocks[id] = rest;
            else delete blocks[id];
            return { ...prev, blocks: { ...prev.blocks, [locale]: blocks } };
        });

    return { current, set, any: hasAny, inLocale, fromApi: apiErrorsToForm, clearForm, clearBlock };
}
