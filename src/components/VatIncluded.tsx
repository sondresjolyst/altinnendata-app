import { getDictionary } from '@/i18n/dictionaries';
import type { Locale } from '@/i18n/config';

/** The small "incl. VAT" after a price, shown once the business is VAT registered. */
export default function VatIncluded({ locale, className = 'ml-2 text-sm' }: { locale: Locale; className?: string }) {
    return <span className={`${className} whitespace-nowrap font-medium text-gray-500`}>{getDictionary(locale).builds.vatIncluded}</span>;
}
