"use client";

import { useEffect, useRef } from 'react';
import { checkBuildPages } from '@/lib/buildPagesCheck';

/**
 * Asks the app once per view of a build page whether the cached pages show the build's status as it is now,
 * so a payment that changed it shows without waiting for the page to expire. It renders nothing.
 */
export default function BuildPagesCheck({ slug }: { slug: string }) {
    // The slug this view already checked, so a rerender or a second effect run in development does not ask again.
    const checked = useRef<string | null>(null);

    useEffect(() => {
        if (checked.current === slug) return;
        checked.current = slug;
        checkBuildPages(slug);
    }, [slug]);

    return null;
}
