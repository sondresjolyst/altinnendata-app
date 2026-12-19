import type { Locale } from '@/i18n/config';

export interface TranslatableFields {
    title: string | null;
    summary: string | null;
    description: string | null;
}

const FIELDS = ['title', 'summary', 'description'] as const;

// LibreTranslate carries no generic `no` model — Bokmål has its own code.
const TRANSLATE_CODES: Record<Locale, string> = { no: 'nb', en: 'en' };

// LibreTranslate takes about 0.65 seconds a line at 2 CPU, so a request of 20 lines finishes well inside its timeout
// and a long text only takes more requests.
const BATCH_SIZE = 20;
const TIMEOUT_MS = 60_000;

// LibreTranslate drops whatever sits outside the words of a line and answers a line without words
// with an empty string, so markers and symbols are held back and wordless lines never sent.
const MARKER = /^\s*(?:[-*+]|\d+[.)]|#{1,6}|>)\s+/;
const LEADING_SYMBOLS = /^[^\p{L}\p{N}]+/u;
const TRAILING_SYMBOLS = /[^\p{L}\p{N}]+$/u;
const HAS_WORDS = /[\p{L}\p{N}]/u;

export class TranslationUnavailableError extends Error {}

async function translate(lines: string[], from: Locale, to: Locale): Promise<string[]> {
    const base = process.env.LIBRETRANSLATE_URL;
    if (!base) throw new TranslationUnavailableError('LIBRETRANSLATE_URL is not set');

    const apiKey = process.env.LIBRETRANSLATE_API_KEY;
    const response = await fetch(`${base.replace(/\/+$/, '')}/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        body: JSON.stringify({
            q: lines,
            source: TRANSLATE_CODES[from],
            target: TRANSLATE_CODES[to],
            format: 'text',
            ...(apiKey ? { api_key: apiKey } : {}),
        }),
    });

    if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `LibreTranslate answered ${response.status}`);
    }

    const { translatedText } = (await response.json()) as { translatedText: string | string[] };
    const translated = Array.isArray(translatedText) ? translatedText : [translatedText];
    if (translated.length !== lines.length) {
        throw new Error('LibreTranslate returned a different number of lines than it was given');
    }
    return translated;
}

/** Translates the lines in batches of {@link BATCH_SIZE}, one request after another, and stops at the first that fails. */
async function translateInBatches(lines: string[], from: Locale, to: Locale): Promise<string[]> {
    const translated: string[] = [];
    for (let start = 0; start < lines.length; start += BATCH_SIZE) {
        translated.push(...(await translate(lines.slice(start, start + BATCH_SIZE), from, to)));
    }
    return translated;
}

/** Opens or closes a fenced code block. A block closes on a fence of the same character, at least as long. */
const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const CLOSING_FENCE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;

/**
 * Gives each line the number of the fenced code block it belongs to, fences included, or null
 * for a line outside every block. An unclosed block runs to the end of the text.
 */
export function codeBlocks(lines: string[]): Array<number | null> {
    let fence: string | null = null;
    let block = -1;
    return lines.map(line => {
        if (fence != null) {
            const closing = line.match(CLOSING_FENCE)?.[1];
            if (closing && closing[0] === fence[0] && closing.length >= fence.length) fence = null;
            return block;
        }
        fence = line.match(FENCE)?.[1] ?? null;
        if (fence == null) return null;
        block += 1;
        return block;
    });
}

// The parts of a line that must reach the reader exactly as written: inline code, autolinks, the
// `](target)` of a link or image and the `[` that opens it, bare urls, emphasis markers and the
// pipes of a table row. An underscore inside a word is not emphasis, so it stays with the word.
const FIXED = new RegExp(
    [
        String.raw`(?<tick>\x60+)[\s\S]*?\k<tick>`,
        String.raw`<https?:\/\/[^>\s]*>`,
        String.raw`\]\([^)]*\)`,
        String.raw`!?\[(?=[^\]]*\]\()`,
        String.raw`https?:\/\/[^\s<>()\[\]\x60]+`,
        String.raw`\*+|~~|\||(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])`,
    ].join('|'),
    'gu',
);

/** A run of words to send, and the slot of its line it goes back into, with the symbols and spaces around it. */
interface Run {
    parts: string[];
    part: number;
    prefix: string;
    text: string;
    suffix: string;
}

/** Splits a line into its marker, the fixed parts and the runs between them, and collects the runs with words. */
function splitLine(line: string, runs: Run[]): string[] {
    const marker = line.match(MARKER)?.[0] ?? '';
    const rest = line.slice(marker.length);
    const parts = [marker];

    const addRun = (run: string) => {
        if (HAS_WORDS.test(run)) {
            const prefix = run.match(LEADING_SYMBOLS)?.[0] ?? '';
            const suffix = run.match(TRAILING_SYMBOLS)?.[0] ?? '';
            runs.push({ parts, part: parts.length, prefix, text: run.slice(prefix.length, run.length - suffix.length), suffix });
        }
        parts.push(run);
    };

    let end = 0;
    for (const fixed of rest.matchAll(FIXED)) {
        addRun(rest.slice(end, fixed.index));
        parts.push(fixed[0]);
        end = fixed.index + fixed[0].length;
    }
    addRun(rest.slice(end));
    return parts;
}

/**
 * Translates a line at a time: fed a whole markdown body, LibreTranslate reflows it as prose
 * and the list items and paragraph breaks are gone. Blank lines and fenced code blocks are left
 * as they are, only the words between the fixed parts of a line are sent, and the runs of all
 * the texts go in batches of {@link BATCH_SIZE}.
 */
export async function translateTexts(texts: string[], from: Locale, to: Locale): Promise<string[]> {
    const runs: Run[] = [];
    const split = texts.map(text => {
        const lines = text.split('\n');
        const blocks = codeBlocks(lines);
        return lines.map((line, n) => (blocks[n] != null || !HAS_WORDS.test(line) ? [line] : splitLine(line, runs)));
    });

    if (runs.length > 0) {
        const translated = await translateInBatches(runs.map(run => run.text), from, to);
        runs.forEach(({ parts, part, prefix, suffix }, n) => {
            parts[part] = prefix + translated[n] + suffix;
        });
    }

    return split.map(lines => lines.map(parts => parts.join('')).join('\n'));
}

/** Translates the filled fields with {@link translateTexts} and leaves the empty ones as they were. */
export async function translateFields(
    fields: TranslatableFields,
    from: Locale,
    to: Locale,
): Promise<TranslatableFields> {
    const [title, summary, description] = await translateTexts(FIELDS.map(field => fields[field] ?? ''), from, to);
    return {
        title: fields.title == null ? null : title,
        summary: fields.summary == null ? null : summary,
        description: fields.description == null ? null : description,
    };
}
