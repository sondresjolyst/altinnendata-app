'use client';

import { useDictionary } from '@/i18n/DictionaryProvider';

// The pulse stops for visitors who ask for reduced motion.
const PULSE = 'bg-gray-200 motion-safe:animate-pulse';
const BLOCK = `rounded ${PULSE}`;
const BOX = 'rounded-lg border border-gray-200';

/** A placeholder for one line of text. `line` is the text's line height and `bar` the width and height of the bar in it. */
function Line({ line = 'h-5', bar }: { line?: string; bar: string }) {
    return (
        <div className={`flex items-center ${line}`}>
            <div className={`${BLOCK} ${bar}`} />
        </div>
    );
}

/** A labeled input of the checkout form. */
function Field() {
    return (
        <div>
            <div className="mb-1">
                <Line bar="h-3.5 w-24" />
            </div>
            <div className={`h-[38px] ${BOX}`} />
        </div>
    );
}

/**
 * Shown at once after a click on Kjøp, while the checkout page waits for the build and the shop settings.
 * The blocks follow the page's layout so the content lands where the blocks were.
 * A loading file gets no params, so the locale comes from the dictionary the locale layout provides.
 */
export default function BuyLoading() {
    const { dict } = useDictionary();

    return (
        <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
            <p role="status" className="sr-only">{dict.shop.loadingCheckout}</p>
            <div aria-hidden="true">
                {/* The back link. It is inline text, so its line is as tall as the page's base text. */}
                <Line line="h-6" bar="h-3.5 w-48" />
                {/* The title, which usually wraps to two lines on a phone */}
                <div className="mt-4">
                    <Line line="h-9" bar="h-7 w-3/4" />
                    <div className="sm:hidden">
                        <Line line="h-9" bar="h-7 w-1/2" />
                    </div>
                </div>
                {/* The build summary, with a typical four main parts */}
                <div className="mt-6 rounded-2xl border border-gray-200 p-4">
                    <div className="flex items-center gap-4">
                        <div className={`h-20 w-32 shrink-0 rounded-lg ${PULSE}`} />
                        <div className="min-w-0 flex-1">
                            <Line line="h-6" bar="h-4 w-2/3" />
                            <Line bar="h-3.5 w-1/3" />
                        </div>
                    </div>
                    <div className="mt-4 space-y-1 border-t border-gray-200 pt-4">
                        {['w-3/5', 'w-1/2', 'w-2/3', 'w-2/5'].map(width => (
                            <Line key={width} bar={`h-3.5 ${width}`} />
                        ))}
                    </div>
                </div>
                {/* The checkout form, with the pickup option selected as the shop has it by default */}
                <div className="mt-8 space-y-6">
                    <div className="space-y-2">
                        <div className="mb-2">
                            <Line bar="h-3.5 w-20" />
                        </div>
                        <div className={`h-[50px] ${BOX}`} />
                        <div className={`h-[50px] ${BOX}`} />
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field />
                        <Field />
                        <Field />
                    </div>
                    <div>
                        <div className="h-[116px]">
                            <div className="mb-1">
                                <Line bar="h-3.5 w-40" />
                            </div>
                            <div className={`h-[86px] ${BOX}`} />
                        </div>
                        <div className="mt-1">
                            <Line line="h-4" bar="h-3 w-48" />
                        </div>
                    </div>
                    {/* The terms checkbox and the delivery and privacy note, which wraps to two lines on a phone */}
                    <div>
                        <Line bar="h-3.5 w-52" />
                        <div className="mt-2">
                            <Line bar="h-3.5 w-full sm:w-4/5" />
                            <div className="sm:hidden">
                                <Line bar="h-3.5 w-1/2" />
                            </div>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-gray-200 pt-4">
                        <Line line="h-7" bar="h-6 w-36" />
                        <div className={`h-12 w-[327px] max-w-full rounded-[5px] ${PULSE}`} />
                    </div>
                </div>
            </div>
        </div>
    );
}
