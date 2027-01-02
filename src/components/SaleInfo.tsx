import Link from 'next/link';
import type { ComponentType, SVGProps } from 'react';
import { ArrowUturnLeftIcon, CheckCircleIcon, ClockIcon, ShieldCheckIcon, TruckIcon } from '@heroicons/react/24/outline';
import { localeHref, type Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import type { DeliveryMethod, PublicDeliveryOption } from '@/services/shopService';

type Row = [ComponentType<SVGProps<SVGSVGElement>>, { strong: string; text?: string }];

const offersFree = (delivery: PublicDeliveryOption[], method: DeliveryMethod) =>
    delivery.some(option => option.method === method && option.priceNok === 0);

export default function SaleInfo({ locale, delivery }: { locale: Locale; delivery: PublicDeliveryOption[] | undefined }) {
    const text = getDictionary(locale).saleInfo;
    const freeShippingAndPickup = !!delivery && offersFree(delivery, 'Shipping') && offersFree(delivery, 'Pickup');
    const shipping: Row[] = freeShippingAndPickup ? [[TruckIcon, text.shipping]] : [];
    const rows: Row[] = [
        ...shipping,
        [ClockIcon, text.deliveryTime],
        [ArrowUturnLeftIcon, text.withdrawal],
        [ShieldCheckIcon, text.complaints],
        [CheckCircleIcon, text.tested],
    ];

    return (
        // The query width is in rem, so large text turns hyphens on and a narrow screen at normal size does not.
        <div className="@container mt-4">
            <ul className="space-y-3 rounded-xl border border-gray-200 bg-slate-50 px-5 py-[18px] text-[15px] leading-[1.45] text-gray-800">
                {rows.map(([Icon, row]) => (
                    <li key={row.strong} className="flex gap-3">
                        <Icon aria-hidden className="h-5 w-5 shrink-0 text-primary" />
                        <span className="min-w-0 break-words @max-[14rem]:hyphens-auto">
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
