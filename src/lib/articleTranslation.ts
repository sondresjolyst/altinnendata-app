import type { Locale } from '@/i18n/config';
import type { ArticleSection, ArticleTranslation } from '@/services/articleService';

export type ArticleTranslationInput = ArticleTranslation;

export interface TranslateArticleOptions {
    onProgress(done: number, total: number): void;
    signal: AbortSignal;
}

/** Each request stays well under the route's limit of 40 texts and finishes before LibreTranslate times out. */
const CHUNK_SIZE = 10;

/** One text field of the article, read from the source and written to the copy. */
interface Piece {
    text: string;
    set(text: string): void;
}

function aborted(): DOMException {
    return new DOMException('The translation was stopped', 'AbortError');
}

/** Copies a section and collects its text fields. Ids, types, visibility, image ids and layouts stay as they are. */
function copySection(section: ArticleSection, collect: (text: string, set: (text: string) => void) => void): ArticleSection {
    const copy = { ...section };
    if (copy.type === 'text') {
        collect(copy.heading, text => { copy.heading = text; });
        collect(copy.body, text => { copy.body = text; });
    } else {
        collect(copy.alt, text => { copy.alt = text; });
        collect(copy.caption, text => { copy.caption = text; });
        collect(copy.text, text => { copy.text = text; });
    }
    return copy;
}

/** Sends one chunk to the translate route. Gives null when the chunk failed, and throws only on abort. */
async function translateChunk(texts: string[], from: Locale, to: Locale, signal: AbortSignal): Promise<string[] | null> {
    try {
        const response = await fetch('/api/translate/texts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ from, to, texts }),
            signal,
        });
        if (!response.ok) return null;
        const body = (await response.json()) as { texts?: unknown };
        return Array.isArray(body.texts) && body.texts.length === texts.length ? (body.texts as string[]) : null;
    } catch (error) {
        if (signal.aborted) throw aborted();
        if (error instanceof DOMException && error.name === 'AbortError') throw error;
        return null;
    }
}

/**
 * Translates the title, the summary and the text of every section, a chunk of {@link CHUNK_SIZE}
 * texts at a time. A chunk that fails keeps its source texts and counts towards `failed`. Empty
 * texts are not sent and not counted.
 */
export async function translateArticle(
    source: ArticleTranslationInput,
    from: Locale,
    to: Locale,
    { onProgress, signal }: TranslateArticleOptions,
): Promise<{ result: ArticleTranslationInput; failed: number }> {
    const pieces: Piece[] = [];
    const collect = (text: string, set: (text: string) => void) => {
        if (text.trim() !== '') pieces.push({ text, set });
    };

    const result: ArticleTranslationInput = { ...source, locale: to };
    collect(source.title, text => { result.title = text; });
    collect(source.summary, text => { result.summary = text; });
    result.sections = source.sections.map(section => copySection(section, collect));

    let failed = 0;
    for (let start = 0; start < pieces.length; start += CHUNK_SIZE) {
        if (signal.aborted) throw aborted();
        const chunk = pieces.slice(start, start + CHUNK_SIZE);
        const translated = await translateChunk(chunk.map(piece => piece.text), from, to, signal);
        if (translated) chunk.forEach((piece, n) => piece.set(translated[n]));
        else failed += chunk.length;
        onProgress(start + chunk.length, pieces.length);
    }

    return { result, failed };
}
