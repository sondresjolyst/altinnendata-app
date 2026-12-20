/** A run of text that is in both versions, only in the old one or only in the new one. */
export interface DiffPart {
    type: 'same' | 'del' | 'ins';
    text: string;
}

// Above this many word pairs the table gets too large for a browser tab, so the texts are shown as replaced whole.
const MAX_CELLS = 2_000_000;

/** Splits text into words and the whitespace between them, so the diff keeps the original spacing. */
const tokens = (text: string) => text.split(/(\s+)/).filter(token => token !== '');

function push(parts: DiffPart[], type: DiffPart['type'], text: string) {
    const last = parts[parts.length - 1];
    if (last?.type === type) last.text += text;
    else parts.push({ type, text });
}

/**
 * The word changes from `before` to `after`, from the longest run of words they share. Where a word was
 * replaced, the removed text comes before the added text.
 */
export function wordDiff(before: string, after: string): DiffPart[] {
    const allA = tokens(before);
    const allB = tokens(after);
    // The words both texts start and end with are kept out of the table, so a small edit in a long text stays small.
    let start = 0;
    while (start < allA.length && start < allB.length && allA[start] === allB[start]) start++;
    let end = 0;
    while (end < allA.length - start && end < allB.length - start
        && allA[allA.length - 1 - end] === allB[allB.length - 1 - end]) end++;
    const a = allA.slice(start, allA.length - end);
    const b = allB.slice(start, allB.length - end);

    const parts: DiffPart[] = [];
    if (start > 0) parts.push({ type: 'same', text: allA.slice(0, start).join('') });
    const suffix = allA.slice(allA.length - end).join('');
    if (a.length * b.length > MAX_CELLS) {
        if (a.length > 0) push(parts, 'del', a.join(''));
        if (b.length > 0) push(parts, 'ins', b.join(''));
        if (suffix) push(parts, 'same', suffix);
        return parts;
    }

    // lcs[i][j] is the length of the longest shared run of a[i..] and b[j..].
    const width = b.length + 1;
    const lcs = new Uint32Array((a.length + 1) * width);
    for (let i = a.length - 1; i >= 0; i--) {
        for (let j = b.length - 1; j >= 0; j--) {
            lcs[i * width + j] = a[i] === b[j]
                ? lcs[(i + 1) * width + j + 1] + 1
                : Math.max(lcs[(i + 1) * width + j], lcs[i * width + j + 1]);
        }
    }

    let i = 0;
    let j = 0;
    while (i < a.length && j < b.length) {
        if (a[i] === b[j]) {
            push(parts, 'same', a[i]);
            i++;
            j++;
        } else if (lcs[(i + 1) * width + j] >= lcs[i * width + j + 1]) {
            push(parts, 'del', a[i++]);
        } else {
            push(parts, 'ins', b[j++]);
        }
    }
    while (i < a.length) push(parts, 'del', a[i++]);
    while (j < b.length) push(parts, 'ins', b[j++]);
    if (suffix) push(parts, 'same', suffix);
    return parts;
}
