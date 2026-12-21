"use client";

import type { ReactNode } from 'react';
import { contentImagePath, fillTemplate } from '@sjolystinnovation/app-kit/ui';
import { useDictionary } from '@/i18n/DictionaryProvider';
import { wordDiff, type DiffPart } from '@/lib/wordDiff';
import type { ArticleAdmin, ArticleSection, ArticleTranslation } from '@/services/articleService';
import DiffTable, { delClass, insClass, localeOrder, textRow, type DiffRow } from './DiffTable';

// Private use characters mark the kind of a line in the body text, so the word diff keeps them with the line.
const HEADING = '\uE000';
const IMAGE = '\uE001';
const HIDDEN = '\uE002';
const MARKS = /[\uE000\uE001\uE002] ?/g;

/**
 * The blocks of an article body as lines of text, in order. Headings, and markdown headings in a text
 * block, start with {@link HEADING}. An image is a line with its alt text after {@link IMAGE}. A hidden block
 * is a line with only {@link HIDDEN}, so a move shows without its content.
 */
export function bodyText(sections: ArticleSection[]): string {
    const lines: string[] = [];
    const add = (value: string | undefined) => {
        for (const line of (value ?? '').split('\n')) {
            const heading = /^#{1,6}\s+(.*)$/.exec(line.trim());
            lines.push(heading ? `${HEADING} ${heading[1]}` : line);
        }
    };
    for (const section of sections) {
        if (section.visible === false) {
            lines.push(HIDDEN);
            continue;
        }
        if (section.heading?.trim()) lines.push(`${HEADING} ${section.heading.trim()}`);
        if (section.type === 'text') {
            add(section.body);
        } else {
            lines.push(`${IMAGE} ${section.alt}`);
            if (section.caption?.trim()) add(section.caption);
            add(section.text);
        }
    }
    // Blank lines only separate paragraphs, so they are dropped and do not show as changes.
    return lines.filter(line => line.trim() !== '').join('\n');
}

/** The word diff split into lines, each a list of parts. */
function diffLines(parts: DiffPart[]): DiffPart[][] {
    const lines: DiffPart[][] = [[]];
    for (const part of parts) {
        part.text.split('\n').forEach((piece, i) => {
            if (i > 0) lines.push([]);
            if (piece !== '') lines[lines.length - 1].push({ type: part.type, text: piece });
        });
    }
    return lines.filter(line => line.some(part => part.text.trim() !== ''));
}

type LineKind = 'heading' | 'image' | 'hidden' | 'text';

/** The kind of a line from the mark its first word carries, or null when the parts hold no text. */
function kindOf(parts: DiffPart[]): LineKind | null {
    const first = parts.find(part => part.text.trim() !== '');
    if (!first) return null;
    const mark = first.text.trimStart()[0];
    return mark === HEADING ? 'heading' : mark === IMAGE ? 'image' : mark === HIDDEN ? 'hidden' : 'text';
}

const changeTag = 'ml-1.5 rounded bg-amber-100 px-1 text-xs font-semibold text-amber-800';

interface BodyText {
    imageLine: string;
    imageNoAlt: string;
    headingAdded: string;
    headingRemoved: string;
    hiddenBlock: string;
}

/**
 * The body as lines, with the changed words marked, headings in bold, and images and hidden blocks as a muted
 * line. A hidden block shows as removed or added where it moved from or to. A line's kind
 * before comes from its removed and kept words, and after from its added and kept words. When it differs, the
 * change shows: an image label as removed or added, and a tag for a heading that came or went.
 */
function BodyDiff({ before, after, text }: { before: string; after: string; text: BodyText }) {
    const lines = diffLines(wordDiff(before, after));
    return (
        <div className="space-y-1 break-words">
            {lines.map((line, i) => {
                const oldSide = kindOf(line.filter(part => part.type !== 'ins'));
                const newSide = kindOf(line.filter(part => part.type !== 'del'));
                const oldKind = oldSide ?? newSide;
                const kind = newSide ?? oldSide;
                const kindChanged = oldSide !== null && newSide !== null && oldSide !== newSide;

                const parts = line.map(part => ({ ...part, text: part.text.replace(MARKS, '') })).filter(part => part.text !== '');
                const plain = parts.every(part => part.type === 'same');
                const words = parts.map(part => part.text).join('');
                const content: ReactNode = plain
                    ? words
                    : parts.map((part, j) =>
                        part.type === 'del' ? <del key={j} className={delClass}>{part.text}</del>
                            : part.type === 'ins' ? <ins key={j} className={insClass}>{part.text}</ins>
                                : <span key={j}>{part.text}</span>);

                const wasImage = oldKind === 'image';
                const isImage = kind === 'image';
                const empty = words.trim() === '';
                let shown: ReactNode = content;
                if (wasImage || isImage) {
                    const label = empty ? text.imageNoAlt : fillTemplate(text.imageLine, { alt: '' });
                    if (!kindChanged && plain) shown = empty ? text.imageNoAlt : fillTemplate(text.imageLine, { alt: words });
                    else if (!kindChanged) shown = <>{label}{content}</>;
                    else shown = <>{isImage ? <ins className={insClass}>{label}</ins> : <del className={delClass}>{label}</del>}{content}</>;
                }
                // A hidden block's line holds only its mark, so the label is marked as the mark was.
                const hiddenMark = line.find(part => part.text.includes(HIDDEN));
                const hiddenLabel = hiddenMark && <span className="text-gray-500">{text.hiddenBlock}</span>;
                const hidden = !hiddenMark ? null
                    : hiddenMark.type === 'del' ? <del className={delClass}>{hiddenLabel}</del>
                        : hiddenMark.type === 'ins' ? <ins className={insClass}>{hiddenLabel}</ins>
                            : hiddenLabel;
                if (hidden && !empty) shown = <>{hidden} {shown}</>;
                else if (hidden) shown = hidden;
                const tag = kindChanged && (kind === 'heading' || oldKind === 'heading')
                    ? <span className={changeTag}>{kind === 'heading' ? text.headingAdded : text.headingRemoved}</span>
                    : null;

                if (kind === 'heading') return <div key={i}><strong className="font-bold">{shown}</strong>{tag}</div>;
                return <div key={i} className={isImage ? 'text-gray-500' : undefined}>{shown}{tag}</div>;
            })}
        </div>
    );
}

/** The changes a suggestion makes to an article, one row per field that differs. Slug and publish state never change. */
export default function ArticleSuggestionDiff({ current, proposed }: { current: ArticleAdmin; proposed: ArticleAdmin }) {
    const { dict } = useDictionary();
    const text = dict.admin.suggestions;
    const fields = text.articleFields;
    const empty = <span className="text-gray-500">{text.empty}</span>;
    const languageName = (code: string) => (text.languages as Record<string, string>)[code] ?? code;

    const rows: DiffRow[] = [];
    const byLocale = (list: ArticleTranslation[], code: string) => list.find(t => t.locale === code);
    for (const code of localeOrder([...current.translations, ...proposed.translations].map(t => t.locale))) {
        const before = byLocale(current.translations, code);
        const after = byLocale(proposed.translations, code);
        const label = (field: keyof typeof fields) => fillTemplate(text.inLanguage, { field: fields[field], language: languageName(code) });

        for (const field of ['title', 'summary'] as const) {
            const row = textRow(`${field}-${code}`, label(field), code, before?.[field] ?? '', after?.[field] ?? '', empty);
            if (row) rows.push(row);
        }

        const bodyBefore = bodyText(before?.sections ?? []);
        const bodyAfter = bodyText(after?.sections ?? []);
        if (bodyBefore !== bodyAfter) {
            const body = (value: string) => (value
                ? <BodyDiff before={value} after={value} text={text} />
                : empty);
            rows.push(bodyBefore && bodyAfter
                ? { key: `body-${code}`, label: label('body'), wide: <div lang={code}><BodyDiff before={bodyBefore} after={bodyAfter} text={text} /></div> }
                : { key: `body-${code}`, label: label('body'), before: <div lang={code}>{body(bodyBefore)}</div>, after: <div lang={code}>{body(bodyAfter)}</div> });
        }
    }

    if ((current.coverImageId ?? null) !== (proposed.coverImageId ?? null)) {
        const cover = (id: string | null, alt: string) => (id
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={`${contentImagePath(id)}?w=96`} alt={alt} className="h-10 w-14 rounded border border-gray-200 object-cover" />
            : empty);
        rows.push({
            key: 'cover',
            label: fields.cover,
            before: cover(current.coverImageId, text.coverNow),
            after: cover(proposed.coverImageId, text.coverProposed),
        });
    }

    return <DiffTable rows={rows} />;
}
