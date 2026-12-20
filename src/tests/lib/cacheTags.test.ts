import { describe, it, expect } from 'vitest';
import { TARGET_PATHS } from '@/lib/cacheTags';

describe('cache targets', () => {
    it('purges every page that shows questions when the FAQ changes', () => {
        expect(TARGET_PATHS.faq).toEqual([
            '/no', '/no/about', '/no/faq', '/no/builds/[slug]',
            '/en', '/en/about', '/en/faq', '/en/builds/[slug]',
            '/sitemap.xml',
        ]);
    });

    it('purges the about page in both languages and the sitemap', () => {
        expect(TARGET_PATHS.about).toEqual(['/no/about', '/en/about', '/sitemap.xml']);
    });
});
