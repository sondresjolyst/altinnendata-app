import type { Locale } from '@/i18n/config';
import { translateCollected, type Collect, type TranslateOptions } from '@/lib/batchTranslation';
import type { Section } from '@/types/content';

/**
 * Copies a page section and collects its readable text. Ids, types, visibility, image ids, links,
 * layouts, FAQ ids, limits, availability and stat sources and values stay as they are.
 */
export function copyPageSection(section: Section, collect: Collect): Section {
    switch (section.type) {
        case 'hero': {
            const copy = { ...section };
            collect(copy.heading, text => { copy.heading = text; });
            collect(copy.subheading, text => { copy.subheading = text; });
            collect(copy.primaryLabel, text => { copy.primaryLabel = text; });
            collect(copy.secondaryLabel, text => { copy.secondaryLabel = text; });
            return copy;
        }
        case 'feature': {
            const copy = { ...section, bullets: [...(section.bullets ?? [])] };
            collect(copy.heading, text => { copy.heading = text; });
            collect(copy.text, text => { copy.text = text; });
            copy.bullets.forEach((bullet, n) => collect(bullet, text => { copy.bullets[n] = text; }));
            return copy;
        }
        case 'text': {
            const copy = { ...section };
            collect(copy.heading, text => { copy.heading = text; });
            collect(copy.body, text => { copy.body = text; });
            return copy;
        }
        case 'feed': {
            const copy = { ...section };
            collect(copy.heading, text => { copy.heading = text; });
            return copy;
        }
        case 'contact': {
            const copy = { ...section };
            collect(copy.heading, text => { copy.heading = text; });
            collect(copy.text, text => { copy.text = text; });
            return copy;
        }
        case 'cta': {
            const copy = { ...section };
            collect(copy.heading, text => { copy.heading = text; });
            collect(copy.text, text => { copy.text = text; });
            collect(copy.primaryLabel, text => { copy.primaryLabel = text; });
            return copy;
        }
        case 'stats': {
            const copy = { ...section, items: (section.items ?? []).map(item => ({ ...item })) };
            collect(copy.heading, text => { copy.heading = text; });
            copy.items.forEach(item => collect(item.label, text => { item.label = text; }));
            return copy;
        }
        case 'image': {
            const copy = { ...section };
            collect(copy.heading, text => { copy.heading = text; });
            collect(copy.alt, text => { copy.alt = text; });
            collect(copy.caption, text => { copy.caption = text; });
            collect(copy.text, text => { copy.text = text; });
            return copy;
        }
        case 'faq': {
            const copy = { ...section, itemIds: [...(section.itemIds ?? [])] };
            collect(copy.heading, text => { copy.heading = text; });
            collect(copy.text, text => { copy.text = text; });
            return copy;
        }
        default: {
            const unknown: never = section;
            return unknown;
        }
    }
}

/** Whether any of the sections has text to translate. */
export function hasSectionText(sections: readonly Section[]): boolean {
    let found = false;
    for (const section of sections) {
        copyPageSection(section, text => { if (text?.trim()) found = true; });
        if (found) return true;
    }
    return false;
}

/**
 * Translates the readable text of every section with {@link translateCollected}. Empty texts are
 * not sent and not counted.
 */
export function translatePageSections(
    sections: readonly Section[],
    from: Locale,
    to: Locale,
    options: TranslateOptions,
): Promise<{ result: Section[]; failed: number; total: number }> {
    return translateCollected(collect => sections.map(section => copyPageSection(section, collect)), from, to, options);
}
