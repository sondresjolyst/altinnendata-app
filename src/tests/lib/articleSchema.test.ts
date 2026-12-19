import { describe, it, expect } from 'vitest';
import { articleNode } from '@/lib/seo/schema/article';
import { COMPANY } from '@/lib/company';
import { SCHEMA_IDS } from '@/lib/seo/site';
import type { ArticleDetail } from '@/services/articleService';

const article: ArticleDetail = {
    id: 1,
    slug: 'pc-starter-ikke',
    locale: 'no',
    title: 'PC-en starter ikke',
    summary: 'Slik finner du feilen.',
    coverImageId: 'cover',
    sections: [],
    publishedAt: '2026-03-01T10:00:00Z',
    updatedAt: '2026-03-05T10:00:00Z',
    locales: ['no'],
};

const PAGE = `${COMPANY.url}/no/articles/pc-starter-ikke`;

describe('article node', () => {
    it('describes the article for search engines', () => {
        expect(articleNode(article, 'no', PAGE)).toEqual({
            '@type': 'Article',
            '@id': `${PAGE}#article`,
            url: PAGE,
            mainEntityOfPage: PAGE,
            headline: 'PC-en starter ikke',
            description: 'Slik finner du feilen.',
            image: `${COMPANY.url}/content-images/cover`,
            datePublished: '2026-03-01T10:00:00Z',
            dateModified: '2026-03-05T10:00:00Z',
            inLanguage: 'no',
            author: { '@id': SCHEMA_IDS.organization },
            publisher: { '@id': SCHEMA_IDS.organization },
        });
    });

    it('leaves out the image and description when the article has none', () => {
        const node = articleNode({ ...article, coverImageId: null, summary: '' }, 'en', PAGE);

        expect(node).not.toHaveProperty('image');
        expect(node).not.toHaveProperty('description');
        expect(node).toHaveProperty('inLanguage', 'en');
    });
});
