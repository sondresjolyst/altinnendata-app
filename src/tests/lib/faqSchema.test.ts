import { describe, it, expect } from 'vitest';
import { faqPageNode } from '@/lib/seo/schema/faq';
import { COMPANY } from '@/lib/company';

const PAGE = `${COMPANY.url}/en/faq`;

describe('FAQ page node', () => {
    it('describes each question with its answer', () => {
        expect(faqPageNode([{ id: 1, anchor: 'nesten-ny', question: 'What?', answer: 'This.' }], 'en', PAGE)).toEqual({
            '@type': 'FAQPage',
            '@id': `${PAGE}#faq`,
            url: PAGE,
            inLanguage: 'en',
            mainEntity: [{
                '@type': 'Question',
                name: 'What?',
                url: `${PAGE}#nesten-ny`,
                acceptedAnswer: { '@type': 'Answer', text: 'This.' },
            }],
        });
    });
});
