import Link from 'next/link';
import type { ComponentType, SVGProps } from 'react';
import { ArrowUturnLeftIcon, CheckCircleIcon, ClockIcon, ShieldCheckIcon, TruckIcon } from '@heroicons/react/24/outline';
import { localeHref, type Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';

type Row = { strong: string; text?: string };

export default function SaleInfo({ locale }: { locale: Locale }) {
    const text = getDictionary(locale).saleInfo;
    const rows: [ComponentType<SVGProps<SVGSVGElement>>, Row][] = [
        [TruckIcon, text.shipping],
        [ClockIcon, text.deliveryTime],
        [ArrowUturnLeftIcon, text.withdrawal],
        [ShieldCheckIcon, text.complaints],
        [CheckCircleIcon, text.tested],
    ];

    return (
        <div className="mt-4">
            <ul className="space-y-3 rounded-xl border border-gray-200 bg-slate-50 px-5 py-[18px] text-[15px] leading-[1.45] text-gray-800">
                {rows.map(([Icon, row]) => (
                    <li key={row.strong} className="flex gap-3">
                        <Icon aria-hidden className="h-5 w-5 shrink-0 text-primary" />
                        <span>
                            <strong className="font-semibold">{row.strong}</strong>
                            {row.text && ` ${row.text}`}
                        </span>
                    </li>
                ))}
            </ul>
            <Link href={localeHref(locale, '/terms')} className="mt-2 inline-block text-sm font-medium text-gray-600 underline underline-offset-2 hover:text-gray-900">
                {text.terms}
            </Link>
        </div>
    );
}
