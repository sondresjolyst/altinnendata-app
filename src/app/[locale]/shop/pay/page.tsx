import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PayLinkResume from '@/components/shop/PayLinkResume';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';

type Params = Promise<{ locale: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
    const { locale } = await params;
    if (!isLocale(locale)) return {};

    return { title: getDictionary(locale).shop.payLink.pageTitle, robots: { index: false, follow: false } };
}

/** The pay page once its link was taken out of the address. A reload lands here and opens the link again. */
export default async function PayLinkResumePage({ params }: { params: Params }) {
    const { locale } = await params;
    if (!isLocale(locale)) notFound();

    return <PayLinkResume locale={locale} />;
}
