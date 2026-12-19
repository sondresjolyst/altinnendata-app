import type { FaqItem } from '@/services/faqService';
import { LOCALE_TAGS, type Locale } from '@/i18n/config';
import type { SchemaNode } from '@sjolystinnovation/app-kit/seo';

/** The questions and answers on the FAQ page, for search engines. */
export function faqPageNode(items: FaqItem[], locale: Locale, pageUrl: string): SchemaNode {
    return {
        '@type': 'FAQPage',
        '@id': `${pageUrl}#faq`,
        url: pageUrl,
        inLanguage: LOCALE_TAGS[locale],
        mainEntity: items.map(item => ({
            '@type': 'Question',
            name: item.question,
            url: `${pageUrl}#${item.anchor}`,
            acceptedAnswer: { '@type': 'Answer', text: item.answer },
        })),
    };
}
