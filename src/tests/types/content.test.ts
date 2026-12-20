import { describe, it, expect } from 'vitest';
import { createSection, cloneSection, PAGE_SECTION_TYPES } from '@/types/content';

describe('createSection', () => {
    it('creates a hero with default CTAs and a unique id', () => {
        const a = createSection('hero');
        const b = createSection('hero');
        expect(a.type).toBe('hero');
        expect(a.visible).toBe(true);
        expect(a.id).not.toBe(b.id);
        if (a.type === 'hero') {
            expect(a.primaryLabel).toBeTruthy();
        }
    });

    it('creates a feature with one empty bullet', () => {
        const section = createSection('feature');
        if (section.type === 'feature') {
            expect(section.bullets).toEqual(['']);
        }
    });

    it('clones a section with a new id and deep-copied arrays', () => {
        const original = createSection('feature');
        const clone = cloneSection(original);
        expect(clone.id).not.toBe(original.id);
        expect(clone.type).toBe(original.type);
        if (original.type === 'feature' && clone.type === 'feature') {
            expect(clone.bullets).toEqual(original.bullets);
            expect(clone.bullets).not.toBe(original.bullets);
        }
    });

    it('creates a section of every type with the app fields', () => {
        for (const type of ['hero', 'feature', 'text', 'feed', 'contact', 'cta', 'stats', 'image', 'faq'] as const) {
            expect(createSection(type).type).toBe(type);
        }
        const hero = createSection('hero');
        const feed = createSection('feed');
        expect(hero.type === 'hero' && hero.backgroundImageId).toBeNull();
        expect(feed.type === 'feed' && feed.availability).toBe('all');
        const image = createSection('image');
        expect(image.type === 'image' && image.heading).toBe('');
    });

    it('creates a FAQ section that shows every published question', () => {
        expect(createSection('faq')).toMatchObject({ type: 'faq', visible: true, heading: 'Spørsmål og svar', text: '', itemIds: [] });
    });

    it('offers the FAQ section after the shared types on a page', () => {
        expect(PAGE_SECTION_TYPES).toEqual(['hero', 'feature', 'text', 'feed', 'contact', 'cta', 'stats', 'image', 'faq']);
    });
});
