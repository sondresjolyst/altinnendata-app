import Link from 'next/link';
import { localeHref, type Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';

/** What the pay page shows for an unknown, used or expired link, or when this tab has no link to open again. */
export default function PayLinkInvalid({ locale }: { locale: Locale }) {
    const text = getDictionary(locale).shop.payLink;
    return (
        <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
            <h1 className="text-lg font-semibold text-gray-900">{text.invalid}</h1>
            <div className="mt-6">
                <Link href={localeHref(locale, '/contact')} className="inline-block rounded-lg bg-primary px-6 py-3 font-semibold text-primary-foreground hover:brightness-95 transition">
                    {text.contact}
                </Link>
            </div>
        </div>
    );
}
