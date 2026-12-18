'use client';

import { useDictionary } from '@/i18n/DictionaryProvider';

// The pulse stops for visitors who ask for reduced motion.
const BLOCK = 'rounded bg-gray-200 motion-safe:animate-pulse';

/**
 * Shown at once after a click on Kjøp, while the checkout page waits for the build and the shop settings.
 * The blocks follow the page's layout so the content lands where the blocks were.
 * A loading file gets no params, so the locale comes from the dictionary the locale layout provides.
 */
export default function BuyLoading() {
    const { dict } = useDictionary();

    return (
        <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12" aria-busy="true">
            <p role="status" className="sr-only">{dict.shop.loadingCheckout}</p>
            <div aria-hidden="true">
                {/* The back link */}
                <div className="flex h-5 items-center">
                    <div className={`${BLOCK} h-3.5 w-48`} />
                </div>
                {/* The title */}
                <div className="mt-4 flex h-9 items-center">
                    <div className={`${BLOCK} h-7 w-3/4`} />
                </div>
                {/* The build summary */}
                <div className="mt-6 rounded-2xl border border-gray-200 p-4">
                    <div className="flex items-center gap-4">
                        <div className={`${BLOCK} h-20 w-32 shrink-0 rounded-lg`} />
                        <div className="min-w-0 flex-1 space-y-2">
                            <div className={`${BLOCK} h-4 w-2/3`} />
                            <div className={`${BLOCK} h-3.5 w-1/3`} />
                        </div>
                    </div>
                    <div className="mt-4 space-y-2 border-t border-gray-200 pt-4">
                        {['w-3/5', 'w-1/2', 'w-2/3', 'w-2/5'].map(width => (
                            <div key={width} className={`${BLOCK} h-3.5 ${width}`} />
                        ))}
                    </div>
                </div>
                {/* The checkout form */}
                <div className="mt-8 space-y-6">
                    <div className="space-y-2">
                        <div className={`${BLOCK} mb-2 h-3.5 w-20`} />
                        <div className="h-[50px] rounded-lg border border-gray-300" />
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        {[0, 1, 2].map(field => (
                            <div key={field} className="space-y-1">
                                <div className={`${BLOCK} h-3.5 w-24`} />
                                <div className="h-[38px] rounded-lg border border-gray-200" />
                            </div>
                        ))}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-gray-200 pt-4">
                        <div className={`${BLOCK} h-6 w-36`} />
                        <div className={`${BLOCK} h-12 w-[327px] max-w-full rounded-[5px]`} />
                    </div>
                </div>
            </div>
        </div>
    );
}
