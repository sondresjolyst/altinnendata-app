"use client";

import { contentImagePath, fillTemplate } from '@sjolystinnovation/app-kit/ui';
import { useDictionary } from '@/i18n/DictionaryProvider';
import { formatDate, formatPrice, intlLocale } from '@/lib/format';
import type { BuildAdmin, BuildComponent, BuildTranslation } from '@/services/buildService';
import DiffTable, { delClass, insClass, localeOrder, textRow, type DiffRow } from './DiffTable';

const TEXT_FIELDS = ['title', 'summary', 'description'] as const;

/** Whatever makes a part line what it is, apart from its id and place in the list. */
const partSignature = (part: BuildComponent) => JSON.stringify([
    part.componentPartId,
    part.componentCategoryId,
    part.name,
    part.details ?? '',
    part.condition?.id ?? null,
    translationSignature(part),
]);

const translationSignature = (part: BuildComponent) => JSON.stringify(
    [...part.translations].sort((x, y) => x.locale.localeCompare(y.locale)).map(t => [t.locale, t.name ?? '', t.details ?? '']),
);

/**
 * Lines of the same category are taken as the same slot in the computer, such as its graphics card. A line
 * without a category has no slot, so it is never paired with another one.
 */
const partSlot = (part: BuildComponent) => part.categoryKey ?? (part.componentCategoryId != null ? `#${part.componentCategoryId}` : null);

export interface PartChanges {
    changed: [BuildComponent, BuildComponent][];
    added: BuildComponent[];
    removed: BuildComponent[];
    /** True when the lines found in both lists are in another order. */
    reordered: boolean;
}

/**
 * Pairs the parts now with the suggested parts. Suggested lines have no id yet, so lines are matched by what
 * they hold: identical lines first, then lines of the same category in list order, which become a change.
 * What is left was removed or added.
 */
export function compareParts(current: BuildComponent[], proposed: BuildComponent[]): PartChanges {
    const freeCurrent = [...current];
    const freeProposed = [...proposed];
    const pairs = new Map<BuildComponent, BuildComponent>();
    const take = (list: BuildComponent[], match: (part: BuildComponent) => boolean) => {
        const index = list.findIndex(match);
        return index < 0 ? null : list.splice(index, 1)[0];
    };

    for (const part of current) {
        const signature = partSignature(part);
        const match = take(freeProposed, p => partSignature(p) === signature);
        if (match) {
            freeCurrent.splice(freeCurrent.indexOf(part), 1);
            pairs.set(part, match);
        }
    }

    const changed: [BuildComponent, BuildComponent][] = [];
    for (const part of [...freeCurrent]) {
        const slot = partSlot(part);
        if (slot === null) continue;
        const match = take(freeProposed, p => partSlot(p) === slot);
        if (match) {
            freeCurrent.splice(freeCurrent.indexOf(part), 1);
            changed.push([part, match]);
            pairs.set(part, match);
        }
    }

    // The paired lines, in the order they have now, should keep that order in the suggestion.
    const places = current.filter(part => pairs.has(part)).map(part => proposed.indexOf(pairs.get(part)!));
    const reordered = places.some((place, i) => i > 0 && place < places[i - 1]);
    return { changed, added: freeProposed, removed: freeCurrent, reordered };
}

/** The changes a suggestion makes to a computer, one row per field that differs. */
export default function SuggestionDiff({ current, proposed }: { current: BuildAdmin; proposed: BuildAdmin }) {
    const { dict, locale } = useDictionary();
    const text = dict.admin.suggestions;
    const fields = text.fields;

    const empty = <span className="text-gray-500">{text.empty}</span>;
    const show = (value: string | null | undefined) => (value ? <span className="break-words">{value}</span> : empty);
    const lower = (value: string) => value.toLocaleLowerCase(intlLocale(locale));
    const languageName = (code: string) => (text.languages as Record<string, string>)[code] ?? code;

    const rows: DiffRow[] = [];
    const scalar = (key: string, label: string, before: string | null, after: string | null) => {
        if ((before ?? '') !== (after ?? '')) rows.push({ key, label, before: show(before), after: show(after) });
    };

    const price = (value: number | null) => (value == null ? null : formatPrice(value, locale));
    const availability = (value: string) => (dict.builds.availability as Record<string, string>)[value.toLowerCase()] ?? value;
    const category = (value: string | null) => (value ? (dict.builds.category as Record<string, string>)[value] ?? value : null);
    const date = (value: string | null) => (value ? formatDate(value, locale) : null);

    scalar('price', fields.price, price(current.priceNok), price(proposed.priceNok));
    scalar('availability', fields.availability, availability(current.availability), availability(proposed.availability));
    scalar('published', fields.published, current.published ? text.yes : text.no, proposed.published ? text.yes : text.no);
    scalar('category', fields.category, category(current.category), category(proposed.category));
    if ((current.buildClass?.id ?? null) !== (proposed.buildClass?.id ?? null)) {
        rows.push({ key: 'buildClass', label: fields.buildClass, before: show(current.buildClass?.name), after: show(proposed.buildClass?.name) });
    }
    scalar('builtOn', fields.builtOn, date(current.builtOn), date(proposed.builtOn));
    scalar('soldOn', fields.soldOn, date(current.soldOn), date(proposed.soldOn));
    scalar('finnUrl', fields.finnUrl, current.finnUrl, proposed.finnUrl);
    scalar('sortOrder', fields.sortOrder, String(current.sortOrder), String(proposed.sortOrder));

    const byLocale = (list: BuildTranslation[], code: string) => list.find(t => t.locale === code);
    for (const code of localeOrder([...current.translations, ...proposed.translations].map(t => t.locale))) {
        for (const field of TEXT_FIELDS) {
            const label = fillTemplate(text.inLanguage, { field: fields[field], language: languageName(code) });
            const row = textRow(`${field}-${code}`, label, code, byLocale(current.translations, code)?.[field] ?? '', byLocale(proposed.translations, code)?.[field] ?? '', empty);
            if (row) rows.push(row);
        }
    }

    const parts = compareParts(current.components, proposed.components);
    if (parts.changed.length + parts.added.length + parts.removed.length > 0 || parts.reordered) {
        const value = (part: BuildComponent, withTranslations: boolean) => {
            const own = [part.name, part.details].filter(Boolean).join(', ');
            const condition = part.condition ? ` (${lower(part.condition.name)})` : '';
            const others = withTranslations
                ? part.translations
                    .filter(t => t.name || t.details)
                    .map(t => ` · ${languageName(t.locale)}: ${[t.name, t.details].filter(Boolean).join(', ')}`)
                    .join('')
                : '';
            return `${own}${condition}${others}`;
        };
        const label = (part: BuildComponent) => (part.categoryName ? `${part.categoryName}, ${value(part, false)}` : value(part, false));
        rows.push({
            key: 'parts',
            label: fields.parts,
            wide: (
                <div className="space-y-1">
                    {parts.changed.map(([before, after], i) => {
                        const withTranslations = translationSignature(before) !== translationSignature(after);
                        return (
                            <div key={`c${i}`} className="break-words">
                                <span>{text.partChanged}</span> {before.categoryName ?? after.categoryName}{' '}
                                <del className={delClass}>{value(before, withTranslations)}</del>{' '}
                                <ins className={insClass}>{value(after, withTranslations)}</ins>
                            </div>
                        );
                    })}
                    {parts.added.map((part, i) => (
                        <div key={`a${i}`} className="break-words"><span>{text.partAdded}</span> <ins className={insClass}>{label(part)}</ins></div>
                    ))}
                    {parts.removed.map((part, i) => (
                        <div key={`r${i}`} className="break-words"><span>{text.partRemoved}</span> <del className={delClass}>{label(part)}</del></div>
                    ))}
                    {parts.reordered && <div>{text.partsReordered}</div>}
                </div>
            ),
        });
    }

    if (current.imageIds.join('\n') !== proposed.imageIds.join('\n')) {
        const count = (n: number) => (n === 1 ? text.imageOne : fillTemplate(text.imageMany, { n: String(n) }));
        const sameSet = current.imageIds.length === proposed.imageIds.length
            && [...current.imageIds].sort().join('\n') === [...proposed.imageIds].sort().join('\n');
        const strip = (ids: string[]) => ids.length > 0 && (
            <ul className="mt-1 flex flex-wrap gap-1">
                {ids.map((id, i) => (
                    <li key={`${id}-${i}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={`${contentImagePath(id)}?w=96`} alt={fillTemplate(text.imageAlt, { n: String(i + 1) })} className="h-10 w-14 rounded border border-gray-200 object-cover" />
                    </li>
                ))}
            </ul>
        );
        rows.push({
            key: 'images',
            label: fields.images,
            before: <><span>{count(current.imageIds.length)}</span>{strip(current.imageIds)}</>,
            after: <><span>{sameSet ? `${count(proposed.imageIds.length)}, ${text.imagesReordered}` : count(proposed.imageIds.length)}</span>{strip(proposed.imageIds)}</>,
        });
    }

    return <DiffTable rows={rows} />;
}
