const WINDOW_MS = 60_000;
export const MAX_REPORTS_PER_WINDOW = 30;
export const MAX_BYTES_PER_WINDOW = 32_768;

// The error endpoint is open, so the log takes a bounded number of reports and bytes a minute from everyone together.
let windowStart = Number.NEGATIVE_INFINITY;
let reports = 0;
let bytes = 0;

/** Counts a report of `size` bytes against this minute's budget. False when the report would go over it. */
export function takeClientErrorBudget(size: number): boolean {
    const now = Date.now();
    if (now - windowStart >= WINDOW_MS) {
        windowStart = now;
        reports = 0;
        bytes = 0;
    }
    if (reports >= MAX_REPORTS_PER_WINDOW || bytes + size > MAX_BYTES_PER_WINDOW) return false;
    reports += 1;
    bytes += size;
    return true;
}

/** Forgets the budget. For tests. */
export function resetClientErrorBudget() {
    windowStart = Number.NEGATIVE_INFINITY;
    reports = 0;
    bytes = 0;
}
