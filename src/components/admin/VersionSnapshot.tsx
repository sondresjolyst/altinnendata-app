"use client";

import ArticlePreview from '@/app/[locale]/(protected)/admin/articles/ArticlePreview';
import { LOCALE_LABELS, LOCALES, type Locale } from '@/i18n/config';
import { useDictionary } from '@/i18n/DictionaryProvider';
import type { ArticleSection } from '@/services/articleService';
import type { VersionKind } from '@/services/versionService';

type Rec = Record<string, unknown>;

const isRec = (value: unknown): value is Rec => typeof value === 'object' && value !== null && !Array.isArray(value);
const str = (value: unknown) => (typeof value === 'string' ? value : '');
const localeOf = (value: unknown): Locale | null => LOCALES.find(l => l === value) ?? null;

/** The translations of a snapshot that name a known language. A missing or odd field gives an empty list. */
function translationsOf(snapshot: unknown): { locale: Locale; fields: Rec }[] {
    if (!isRec(snapshot) || !Array.isArray(snapshot.translations)) return [];
    return snapshot.translations.flatMap(entry => {
        const locale = isRec(entry) ? localeOf(entry.locale) : null;
        return isRec(entry) && locale ? [{ locale, fields: entry }] : [];
    });
}

function ArticleSnapshot({ snapshot }: { snapshot: unknown }) {
    const cover = isRec(snapshot) && typeof snapshot.coverImageId === 'string' ? snapshot.coverImageId : null;
    const translations = translationsOf(snapshot);
    return (
        <div className="space-y-4">
            {translations.map(({ locale, fields }) => {
                // Blocks the page cannot draw are left out instead of breaking the preview.
                const sections = (Array.isArray(fields.sections) ? fields.sections : [])
                    .filter((s): s is ArticleSection => isRec(s) && typeof s.id === 'string' && (s.type === 'text' || s.type === 'image'));
                return (
                    <div key={locale} className="space-y-2">
                        {translations.length > 1 && <h4 className="text-xs font-semibold text-gray-500">{LOCALE_LABELS[locale]}</h4>}
                        <ArticlePreview locale={locale} title={str(fields.title)} summary={str(fields.summary)} coverImageId={cover} sections={sections} />
                    </div>
                );
            })}
        </div>
    );
}

function FaqSnapshot({ snapshot }: { snapshot: unknown }) {
    const { dict } = useDictionary();
    const text = dict.admin.versions;
    return (
        <div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4">
            {translationsOf(snapshot).map(({ locale, fields }) => (
                <div key={locale} lang={locale} className="space-y-1">
                    <h4 className="text-xs font-semibold text-gray-500">{LOCALE_LABELS[locale]}</h4>
                    <p className="font-semibold text-gray-900 break-words"><span className="sr-only">{text.question}: </span>{str(fields.question)}</p>
                    <p className="whitespace-pre-line text-sm text-gray-700 break-words"><span className="sr-only">{text.answer}: </span>{str(fields.answer)}</p>
                </div>
            ))}
        </div>
    );
}

/** A saved version, read-only. Draws what the snapshot holds and nothing it lacks. */
export default function VersionSnapshot({ kind, snapshot }: { kind: VersionKind; snapshot: unknown }) {
    return kind === 'article' ? <ArticleSnapshot snapshot={snapshot} /> : <FaqSnapshot snapshot={snapshot} />;
}
