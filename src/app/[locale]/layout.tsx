import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import Script from "next/script";
import "../globals.css";
import Providers from "../providers";
import Navbar from "./navbar";
import Footer from "./footer";
import ContactWidget from "@/components/ContactWidget";
import { publicGetOptional } from "@/lib/publicApi";
import { REVALIDATE_TARGETS } from "@/lib/cacheTags";
import { Branding } from "@/services/brandingService";
import { LOCALES, LOCALE_TAGS, isLocale, localeHref, type Locale } from "@/i18n/config";
import { siteMetadata, organizationNode, webSiteNode } from "@/lib/seo/site";
import { JsonLd } from "@sjolystinnovation/app-kit/seo";
import { ConsentBanner, GoogleAnalytics, MetaPixel, TikTokPixel } from "@sjolystinnovation/app-kit/consent";
import { getCompanyInfo } from "@/lib/companyInfo";
import { getMarketingConfig } from "@/lib/marketing";
import { CONSENT_LOG_ENDPOINT, CONSENT_OPTIONS } from "@/lib/consent";
import { DictionaryProvider } from "@/i18n/DictionaryProvider";
import { getDictionary } from "@/i18n/dictionaries";

export const viewport: Viewport = {
    themeColor: "#00887a",
};

export function generateStaticParams() {
    return LOCALES.map(locale => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
    const { locale } = await params;
    if (!isLocale(locale)) return {};
    return siteMetadata(locale);
}

export default async function LocaleLayout({
    children,
    params,
}: {
    children: React.ReactNode;
    params: Promise<{ locale: string }>;
}) {
    const { locale } = await params;
    if (!isLocale(locale)) notFound();

    const dict = getDictionary(locale);
    const [branding, company, { metaPixelId, tikTokPixelId, googleAnalyticsId }] = await Promise.all([
        publicGetOptional<Branding>("/branding", { tags: [REVALIDATE_TARGETS.branding] }),
        getCompanyInfo(),
        getMarketingConfig(),
    ]);
    // getMarketingConfig gives only valid IDs. Without a marketing tool there is nothing to consent to, so no banner and
    // no cookie settings link.
    const marketing = metaPixelId !== null || tikTokPixelId !== null || googleAnalyticsId !== null;

    return (
        <html lang={LOCALE_TAGS[locale as Locale]}>
            {/* Both inside body: React only accepts head or body as children of html. */}
            <body className="min-h-screen flex flex-col bg-background text-foreground">
                <Script src="/register-sw.js" />
                {/* Business and site identity, on every page so page-scoped nodes can reference them. */}
                <JsonLd nodes={[organizationNode(company), webSiteNode(locale)]} />
                <DictionaryProvider locale={locale}>
                    {/* Undefined when the API was unreachable, so the client fetches it instead. */}
                    <Providers initialBranding={branding ?? undefined}>
                        {/* Visible only when focused, so keyboard users can jump past the navbar. */}
                        <a
                            href="#main"
                            className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-gray-900 focus:ring-2 focus:ring-primary"
                        >
                            {dict.nav.skipToContent}
                        </a>
                        <Navbar />
                        <main id="main" tabIndex={-1} className="flex-1 outline-none">{children}</main>
                        <Footer company={company} consentSettings={marketing} />
                        <ContactWidget company={company} consentBanner={marketing} />
                        {marketing && (
                            <>
                                <ConsentBanner
                                    {...CONSENT_OPTIONS}
                                    enabled={marketing}
                                    cookiesHref={localeHref(locale, "/cookies")}
                                    logEndpoint={CONSENT_LOG_ENDPOINT}
                                    strings={dict.consentBanner}
                                />
                                {/* autoConfig leaves Meta's automatic events on, such as button clicks. */}
                                {metaPixelId && <MetaPixel {...CONSENT_OPTIONS} pixelId={metaPixelId} autoConfig />}
                                {tikTokPixelId && <TikTokPixel {...CONSENT_OPTIONS} pixelId={tikTokPixelId} />}
                                {/* It sends its own page views, also on client navigations, so the app sends none. */}
                                {googleAnalyticsId && <GoogleAnalytics {...CONSENT_OPTIONS} measurementId={googleAnalyticsId} />}
                            </>
                        )}
                    </Providers>
                </DictionaryProvider>
            </body>
        </html>
    );
}
