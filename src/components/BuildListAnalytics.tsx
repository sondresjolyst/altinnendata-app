"use client";

import { useEffect, useRef, type ReactNode } from 'react';
import { useConsent } from '@sjolystinnovation/app-kit/consent';
import { CONSENT_OPTIONS } from '@/lib/consent';
import { trackBuildList, trackBuildSelect, type ListedBuild } from '@/lib/pixelEvents';

/** How long to wait between tries while Google Analytics has not started, and how many tries, about 10 seconds in all. */
const RETRY_MS = 250;
const TRIES = 40;

/**
 * The builds overview's Google Analytics events around its cards. It sends view_item_list once per mount, as soon as
 * the visitor has accepted and Google Analytics runs, and select_item when a card is opened, by a click, Enter, a
 * modifier click or a middle-click. Each card is a link with `data-build-slug`. The events do not hold up the link.
 * `builds` is the order shown, and `vatBasisPoints` the VAT rate in their prices.
 */
export default function BuildListAnalytics({ builds, vatBasisPoints, children }: { builds: readonly ListedBuild[]; vatBasisPoints: number; children: ReactNode }) {
    const { marketing } = useConsent(CONSENT_OPTIONS);
    // A ref outlives a rerender and StrictMode's second effect run, so the list is sent once for this mount.
    const sent = useRef(false);

    useEffect(() => {
        if (!marketing || sent.current) return;
        // The first try waits a tick, since the layout's Google Analytics starts in effects of the same commit, which
        // run after this one. It can also start later, so a list it was not ready for is tried again for a while. A
        // withdrawn consent ends the tries through the cleanup.
        let tries = 0;
        let timer = setTimeout(function attempt() {
            if (sent.current) return;
            if (trackBuildList(builds, vatBasisPoints)) sent.current = true;
            else if (++tries < TRIES) timer = setTimeout(attempt, RETRY_MS);
        }, 0);
        return () => clearTimeout(timer);
    }, [marketing, builds, vatBasisPoints]);

    const select = (target: EventTarget) => {
        const slug = (target as Element).closest('a[data-build-slug]')?.getAttribute('data-build-slug');
        const index = builds.findIndex(build => build.slug === slug);
        if (index >= 0) trackBuildSelect(builds[index]!, index, vatBasisPoints);
    };

    return (
        <div
            // A click, Enter on a focused card and a Ctrl or Cmd click all raise click.
            onClickCapture={event => select(event.target)}
            // A middle-click raises auxclick and no click.
            onAuxClickCapture={event => {
                if (event.button === 1) select(event.target);
            }}
        >
            {children}
        </div>
    );
}
