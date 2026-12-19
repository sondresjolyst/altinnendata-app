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

const IMAGE_GONE = /does not exist/i;

/** The form's own words for the image errors, in place of the API's English. */
export interface ImageErrorTexts {
    imageGone: string;
    imageRequired: string;
    coverGone: string;
    coverRequired: string;
}

/** The form's text for a block field error, or the API's message when the form has none. */
function blockMessage(field: string, message: string, texts: ImageErrorTexts): string {
    if (field !== 'imageId') return message;
    if (IMAGE_GONE.test(message)) return texts.imageGone;
    return /required/i.test(message) ? texts.imageRequired : message;
}

function coverMessage(message: string, texts: ImageErrorTexts): string {
    if (IMAGE_GONE.test(message)) return texts.coverGone;
    return /published/i.test(message) ? texts.coverRequired : message;
}

/**
 * Maps the API's field errors back to the form. `locales` are the languages in the order they were
 * sent, so `Translations[i]` is `locales[i]`, and a block index is the block's place in that language.
 */
export function apiErrorsToForm(
    fields: Record<string, string[]>,
    locales: readonly Locale[],
    sections: Partial<Record<Locale, { sections: ArticleSection[] }>>,
    texts: ImageErrorTexts,
): FormErrors {
    const found: FormErrors = { form: {}, blocks: {} };
    const general: string[] = [];

    for (const [key, messages] of Object.entries(fields)) {
        const message = messages.join(' ');
        if (/^coverImageId$/i.test(key)) {
            found.form.cover = coverMessage(message, texts);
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
        const prop = property.toLowerCase();
        if (prop === 'sections' && index != null) {
            const section = sections[locale]?.sections[Number(index)];
            if (!section) {
                found.form[`${locale}.sections`] = message;
                continue;
            }
            const blocks = (found.blocks[locale] ??= {});
            const own = (blocks[section.id] ??= {});
            const name = field ? lowerFirst(field) : 'block';
            own[name] = blockMessage(name, message, texts);
        } else if (prop === 'title' || prop === 'summary' || prop === 'sections') {
            found.form[`${locale}.${prop}`] = message;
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

    /** Adds errors to those shown, such as images found missing after the form opened. */
    const merge = (more: FormErrors) =>
        set(prev => {
            const blocks = { ...prev.blocks };
            for (const [locale, byId] of Object.entries(more.blocks) as [Locale, Record<string, BlockErrors>][]) {
                const merged = { ...blocks[locale] };
                for (const [id, own] of Object.entries(byId)) merged[id] = { ...merged[id], ...own };
                blocks[locale] = merged;
            }
            return { form: { ...prev.form, ...more.form }, blocks };
        });

    return { current, set, merge, any: hasAny, inLocale, fromApi: apiErrorsToForm, clearForm, clearBlock };
}
