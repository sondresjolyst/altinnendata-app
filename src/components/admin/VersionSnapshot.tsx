"use client";

import { fillTemplate } from '@sjolystinnovation/app-kit/ui';
import ArticlePreview from '@/app/[locale]/(protected)/admin/articles/ArticlePreview';
import { LOCALE_LABELS, LOCALES, type Locale } from '@/i18n/config';
import { useDictionary } from '@/i18n/DictionaryProvider';
import type { ArticleSection } from '@/services/articleService';
import type { VersionKind } from '@/services/versionService';
import type { CategoryTree } from '@/services/componentService';
import type { BuildClass } from '@/services/buildClassService';
import type { ComponentCondition } from '@/services/componentConditionService';
import { formatPrice } from '@/lib/format';

/** What the build editor already loads, so a snapshot's ids can be shown as names. */
export interface BuildNames {
    tree?: CategoryTree[];
    classes?: BuildClass[];
    conditions?: ComponentCondition[];
}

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

const num = (value: unknown) => (typeof value === 'number' ? value : null);

function BuildSnapshot({ snapshot, names }: { snapshot: unknown; names?: BuildNames }) {
    const { dict, locale } = useDictionary();
    const text = dict.admin.versions;
    const snap: Rec = isRec(snapshot) ? snapshot : {};
    const translations = translationsOf(snapshot);
    const parts = (Array.isArray(snap.components) ? snap.components : []).filter(isRec);
    const imageCount = Array.isArray(snap.imageIds) ? snap.imageIds.length : 0;
    const allParts = names?.tree?.flatMap(category => category.parts) ?? [];

    const categoryKey = str(snap.category);
    const categoryLabel = (dict.builds.category as Record<string, string>)[categoryKey] ?? categoryKey;
    const className = names?.classes?.find(c => c.id === snap.buildClassId)?.name;
    const availabilityKey = str(snap.availability).toLowerCase();
    const availabilityLabel = (dict.builds.availability as Record<string, string>)[availabilityKey] ?? str(snap.availability);
    const price = num(snap.priceNok);

    const partName = (part: Rec) => {
        const own = str(part.name).trim();
        if (own) return own;
        const id = num(part.componentPartId);
        const found = allParts.find(p => p.id === id);
        return found?.name ?? fillTemplate(text.partFallback, { id: String(id ?? '') });
    };
    const conditionName = (part: Rec) => {
        const id = num(part.componentConditionId);
        if (id === null) return text.noCondition;
        return names?.conditions?.find(c => c.id === id)?.name ?? fillTemplate(text.conditionFallback, { id: String(id) });
    };

    const facts = [
        categoryKey && categoryLabel,
        className,
        price !== null && formatPrice(price, locale),
        availabilityLabel,
        snap.published === true ? dict.admin.published : dict.admin.draftTag,
        fillTemplate(text.imageCount, { count: String(imageCount) }),
    ].filter(Boolean);

    return (
        <div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4">
            {translations.map(({ locale: lang, fields }) => (
                <div key={lang} lang={lang} className="space-y-1">
                    {translations.length > 1 && <h4 className="text-xs font-semibold text-gray-500">{LOCALE_LABELS[lang]}</h4>}
                    <p className="font-semibold text-gray-900 break-words">{str(fields.title)}</p>
                    {str(fields.summary) && <p className="text-sm text-gray-700 break-words">{str(fields.summary)}</p>}
                    {str(fields.description) && <p className="whitespace-pre-line text-sm text-gray-700 break-words">{str(fields.description)}</p>}
                </div>
            ))}
            <p className="text-sm text-gray-600">{facts.join(' · ')}</p>
            {parts.length > 0 && (
                <div>
                    <h4 className="text-xs font-semibold text-gray-500">{dict.admin.parts}</h4>
                    <ul className="mt-1 space-y-1 text-sm text-gray-700">
                        {parts.map((part, index) => (
                            <li key={index} className="break-words">
                                {partName(part)}
                                <span className="text-gray-500"> · {conditionName(part)}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}

/** A saved version, read-only. Draws what the snapshot holds and nothing it lacks. */
export default function VersionSnapshot({ kind, snapshot, names }: { kind: VersionKind; snapshot: unknown; names?: BuildNames }) {
    if (kind === 'build') return <BuildSnapshot snapshot={snapshot} names={names} />;
    return kind === 'article' ? <ArticleSnapshot snapshot={snapshot} /> : <FaqSnapshot snapshot={snapshot} />;
}
