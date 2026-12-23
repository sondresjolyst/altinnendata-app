import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import type { PublicGetOptions } from '@sjolystinnovation/app-kit/server';
import { publicGetOptional } from '@/lib/publicApi';
import { BUILD_PAGE_READ, buildPath } from '@/lib/publicBuild';
import { REVALIDATE_TARGETS, TARGET_PATHS } from '@/lib/cacheTags';
import { DEFAULT_LOCALE, LOCALES, type Locale } from '@/i18n/config';
import type { BuildDetail } from '@/services/buildService';

const MAX_SLUG_LENGTH = 160;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const THROTTLE_MS = 10_000;
const MAX_WAITERS = 3;
const QUEUE_TIMEOUT_MS = 3_000;
const READ_TIMEOUT_MS = 2_000;
const SLUG_WINDOW_MS = 10_000;
const MAX_CHECKED_SLUGS = 500;

// When the pages were last purged. The purge covers every build page, so one window serves the whole process.
let lastPurge = Number.NEGATIVE_INFINITY;
// The check that is reading the build now. Requests take turns, so one API read runs at a time.
let inFlight: Promise<boolean> | null = null;
// How many requests are waiting for their turn. The endpoint is open, so the queue is short.
let waiting = 0;
// When each slug was last checked, oldest first. Every build page view asks, so one check per slug and window is enough.
// Any valid slug is accepted, so the map is capped and the oldest entries go first.
const checkedAt = new Map<string, number>();

function checkedRecently(slug: string): boolean {
    const at = checkedAt.get(slug);
    return at !== undefined && Date.now() - at < SLUG_WINDOW_MS;
}

/** Records that a check of `slug` starts now, so a burst of views for one build costs one set of reads. */
function recordCheck(slug: string) {
    checkedAt.delete(slug);
    checkedAt.set(slug, Date.now());
    while (checkedAt.size > MAX_CHECKED_SLUGS) checkedAt.delete(checkedAt.keys().next().value!);
}

/** How many slugs the window remembers. For tests. */
export function checkedSlugCount() {
    return checkedAt.size;
}

/** Resolves with `value` after `ms`, or never settles late work: the timer is cleared by `cancel`. */
function after<T>(ms: number, value: T): { promise: Promise<T>; cancel: () => void } {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const promise = new Promise<T>(resolve => {
        timer = setTimeout(() => resolve(value), ms);
    });
    return { promise, cancel: () => clearTimeout(timer) };
}

/** Forgets the throttle and the queue. For tests. */
export function resetHeldThrottle() {
    lastPurge = Number.NEGATIVE_INFINITY;
    inFlight = null;
    waiting = 0;
    checkedAt.clear();
}

/** Reads the build as each locale's build page has it cached and as it is live. Null when any read fails, finds no build or runs out of time. */
async function readCachedAndLive(slug: string): Promise<{ live: string; cached: string[] } | null> {
    const read = (locale: Locale, options: PublicGetOptions) =>
        publicGetOptional<Pick<BuildDetail, 'availability'>>(buildPath(slug, locale), options).then(build => {
            if (typeof build?.availability !== 'string') throw new Error('No build');
            return build.availability;
        });
    const reads = Promise.all([read(DEFAULT_LOCALE, { revalidate: 0 }), ...LOCALES.map(locale => read(locale, BUILD_PAGE_READ))])
        .then(([live, ...cached]) => ({ live, cached }))
        .catch(() => null);
    const limit = after<null>(READ_TIMEOUT_MS, null);
    return Promise.race([reads, limit.promise]).finally(limit.cancel);
}

/** Purges the build pages when a cached build page shows another status than the live build. Any failure purges nothing. */
async function purgeIfStale(slug: string): Promise<boolean> {
    const status = await readCachedAndLive(slug);
    if (!status || status.cached.every(cached => cached === status.live)) return false;

    lastPurge = Date.now();
    for (const path of TARGET_PATHS[REVALIDATE_TARGETS.builds]) {
        if (path.includes('[')) revalidatePath(path, 'page');
        else revalidatePath(path);
    }
    revalidateTag(REVALIDATE_TARGETS.builds, { expire: 0 });
    return true;
}

/**
 * Called by the buyer's browser after checkout holds a build, on the return from Vipps, and by every
 * build page view. It purges the build pages only when the status a cached page shows differs from
 * the live one, so no caller can force a rebuild of pages that are up to date. It needs no session,
 * because the buyer may be anonymous.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
    if (!req.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
        return NextResponse.json({ message: 'Expected JSON' }, { status: 415 });
    }

    const body: unknown = await req.json().catch(() => null);
    const slug = (body as { slug?: unknown } | null)?.slug;
    if (typeof slug !== 'string' || slug.length > MAX_SLUG_LENGTH || !SLUG.test(slug)) {
        return NextResponse.json({ message: 'Expected a build slug' }, { status: 400 });
    }

    if (checkedRecently(slug)) return NextResponse.json({ revalidated: false });

    // Wait for the check in flight, in a short queue and for a short time. The loop matters: another waiter may take the turn first.
    if (inFlight) {
        if (waiting >= MAX_WAITERS) return NextResponse.json({ revalidated: false });
        waiting += 1;
        const patience = after(QUEUE_TIMEOUT_MS, 'gave up' as const);
        try {
            while (inFlight) {
                const turn = await Promise.race([inFlight.catch(() => false), patience.promise]);
                if (turn === 'gave up') return NextResponse.json({ revalidated: false });
            }
        } finally {
            patience.cancel();
            waiting -= 1;
        }
    }
    if (Date.now() - lastPurge < THROTTLE_MS || checkedRecently(slug)) return NextResponse.json({ revalidated: false });

    // Nothing awaits between the loop and this line, so this request is the only one checking.
    recordCheck(slug);
    const check = purgeIfStale(slug);
    inFlight = check;
    try {
        return NextResponse.json({ revalidated: await check });
    } finally {
        if (inFlight === check) inFlight = null;
    }
}
