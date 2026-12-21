"use client";

import type { ReactNode } from 'react';
import { contentImagePath, fillTemplate } from '@sjolystinnovation/app-kit/ui';
import { useDictionary } from '@/i18n/DictionaryProvider';
import { wordDiff, type DiffPart } from '@/lib/wordDiff';
import type { ArticleAdmin, ArticleSection, ArticleTranslation } from '@/services/articleService';
import DiffTable, { delClass, insClass, localeOrder, textRow, type DiffRow } from './DiffTable';

// Private use characters mark the kind of a line in the body text, so the word diff keeps them with the line.
const HEADING = '';
const IMAGE = '';
const MARK = /^([]) ?/;

/**
 * The visible blocks of an article body as lines of text, in order. Headings, and markdown headings in a text
 * block, start with {@link HEADING}. An image is a line with its alt text after {@link IMAGE}. Hidden blocks
 * are left out.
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
        if (section.visible === false) continue;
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

/** The body as lines, with the changed words marked, headings in bold and images as a muted line. */
function BodyDiff({ before, after, imageLine }: { before: string; after: string; imageLine: string }) {
    const lines = diffLines(wordDiff(before, after));
    return (
        <div className="space-y-1 break-words">
            {lines.map((line, i) => {
                // The line's kind comes from the mark at its start, which is taken off before it is shown.
                const first = line.findIndex(part => part.text.trim() !== '');
                const kind = MARK.exec(line[first].text)?.[1];
                const parts = line.map((part, j) => (j === first ? { ...part, text: part.text.replace(MARK, '') } : part))
                    .filter(part => part.text !== '');
                const plain = parts.every(part => part.type === 'same');
                const content: ReactNode = plain
                    ? parts.map(part => part.text).join('')
                    : parts.map((part, j) =>
                        part.type === 'del' ? <del key={j} className={delClass}>{part.text}</del>
                            : part.type === 'ins' ? <ins key={j} className={insClass}>{part.text}</ins>
                                : <span key={j}>{part.text}</span>);
                if (kind === HEADING) return <strong key={i} className="block font-bold">{content}</strong>;
                if (kind === IMAGE) {
                    return (
                        <div key={i} className="text-gray-500">
                            {plain ? fillTemplate(imageLine, { alt: String(content) }) : <>{fillTemplate(imageLine, { alt: '' })}{content}</>}
                        </div>
                    );
                }
                return <div key={i}>{content}</div>;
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
                ? <BodyDiff before={value} after={value} imageLine={text.imageLine} />
                : empty);
            rows.push(bodyBefore && bodyAfter
                ? { key: `body-${code}`, label: label('body'), wide: <div lang={code}><BodyDiff before={bodyBefore} after={bodyAfter} imageLine={text.imageLine} /></div> }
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
