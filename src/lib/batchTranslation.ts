import type { Locale } from '@/i18n/config';
import { codeBlocks } from '@/lib/translation';
import TranslationService from '@/services/translationService';

export interface TranslateOptions {
    onProgress(done: number, total: number): void;
    signal: AbortSignal;
}

/** Hands a text to translate, and where its translation goes. Empty or missing texts are skipped. */
export type Collect = (text: string | null | undefined, set: (text: string) => void) => void;

// LibreTranslate takes about 0.65 seconds a line, so a request is held to a budget of characters
// rather than a count of texts. That keeps each request to a few of its batches and well inside
// the timeouts of the proxies in front of the app.
const BUDGET = 3000;
const MAX_TEXTS = 10;

/** One text field, sent as one or more groups of whole lines. */
interface Piece {
    set(text: string): void;
    groups: string[];
    translated: string[];
    left: number;
    failed: boolean;
}

/** One group of a piece, in the order the requests send them. */
interface Group {
    piece: Piece;
    index: number;
    text: string;
}

function aborted(): DOMException {
    return new DOMException('The translation was stopped', 'AbortError');
}

/**
 * Splits a text longer than {@link BUDGET} into groups of whole lines that each fit it. A fenced
 * code block is never split, and one that alone is over the budget goes as its own group.
 * Joining the groups with line breaks gives back the text exactly.
 */
function splitText(text: string): string[] {
    if (text.length <= BUDGET) return [text];

    const lines = text.split('\n');
    const blocks = codeBlocks(lines);
    const units: string[] = [];
    lines.forEach((line, n) => {
        if (n > 0 && blocks[n] != null && blocks[n] === blocks[n - 1]) units[units.length - 1] += `\n${line}`;
        else units.push(line);
    });

    const groups: string[] = [];
    let current: string | null = null;
    for (const unit of units) {
        if (current != null && current.length + 1 + unit.length <= BUDGET) {
            current += `\n${unit}`;
        } else {
            if (current != null) groups.push(current);
            current = unit;
        }
    }
    if (current != null) groups.push(current);
    return groups;
}

/** Puts the groups into requests of at most {@link MAX_TEXTS} texts and {@link BUDGET} characters. */
function packRequests(groups: Group[]): Group[][] {
    const requests: Group[][] = [];
    let current: Group[] = [];
    let chars = 0;
    for (const group of groups) {
        if (current.length > 0 && (current.length === MAX_TEXTS || chars + group.text.length > BUDGET)) {
            requests.push(current);
            current = [];
            chars = 0;
        }
        current.push(group);
        chars += group.text.length;
    }
    if (current.length > 0) requests.push(current);
    return requests;
}

/** Sends one request to the translate route. Gives null when it failed, and throws only on abort. */
async function translateRequest(texts: string[], from: Locale, to: Locale, signal: AbortSignal): Promise<string[] | null> {
    try {
        const translated = await TranslationService.translateTexts(texts, from, to, signal);
        return Array.isArray(translated) && translated.length === texts.length ? translated : null;
    } catch (error) {
        if (signal.aborted) throw aborted();
        if (error instanceof DOMException && error.name === 'AbortError') throw error;
        return null;
    }
}

/**
 * Builds a copy of something with text fields, then translates the texts that `build` collected
 * in requests of at most {@link MAX_TEXTS} texts and {@link BUDGET} characters, and puts each
 * translation back through its setter. A text that fails in any of its groups keeps its source
 * and counts once towards `failed`. Progress counts whole texts. `total` is how many texts there
 * were, so a caller can tell when every one failed.
 */
export async function translateCollected<T>(
    build: (collect: Collect) => T,
    from: Locale,
    to: Locale,
    { onProgress, signal }: TranslateOptions,
): Promise<{ result: T; failed: number; total: number }> {
    const pieces: Piece[] = [];
    const result = build((text, set) => {
        if (!text?.trim()) return;
        const groups = splitText(text);
        pieces.push({ set, groups, translated: [], left: groups.length, failed: false });
    });

    const requests = packRequests(pieces.flatMap(piece => piece.groups.map((text, index) => ({ piece, index, text }))));

    let done = 0;
    let failed = 0;
    for (const request of requests) {
        if (signal.aborted) throw aborted();
        const translated = await translateRequest(request.map(group => group.text), from, to, signal);
        request.forEach(({ piece, index }, n) => {
            if (translated) piece.translated[index] = translated[n];
            else piece.failed = true;
            piece.left -= 1;
            if (piece.left > 0) return;
            done += 1;
            if (piece.failed) failed += 1;
            else piece.set(piece.translated.join('\n'));
        });
        onProgress(done, pieces.length);
    }

    return { result, failed, total: pieces.length };
}
