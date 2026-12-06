"use client";

import { useEffect, useRef, type ReactNode } from 'react';
import { useConsent } from '@sjolystinnovation/app-kit/consent';
import { CONSENT_OPTIONS } from '@/lib/consent';
import { trackBuildList, trackBuildSelect, type ListedBuild } from '@/lib/pixelEvents';

/**
 * The builds overview's Google Analytics events around its cards. It sends view_item_list once per mount, as soon as
 * the visitor has accepted and Google Analytics runs, and select_item when a card is clicked. Each card is a link
 * with `data-build-slug`. The click event does not hold up the link. `builds` is the order shown.
 */
export default function BuildListAnalytics({ builds, children }: { builds: readonly ListedBuild[]; children: ReactNode }) {
    const { marketing } = useConsent(CONSENT_OPTIONS);
    // A ref outlives a rerender and StrictMode's second effect run, so the list is sent once for this mount.
    const sent = useRef(false);

    useEffect(() => {
        if (!marketing || sent.current) return;
        // The layout's Google Analytics starts in effects of the same commit, which run after this one.
        const timer = setTimeout(() => {
            if (!sent.current && trackBuildList(builds)) sent.current = true;
        }, 0);
        return () => clearTimeout(timer);
    }, [marketing, builds]);

    return (
        <div
            onClickCapture={event => {
                const slug = (event.target as Element).closest('a[data-build-slug]')?.getAttribute('data-build-slug');
                const index = builds.findIndex(build => build.slug === slug);
                if (index >= 0) trackBuildSelect(builds[index]!, index);
            }}
        >
            {children}
        </div>
    );
}
