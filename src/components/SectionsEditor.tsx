"use client";

import {
    FeedSectionEditor,
    HeroSectionEditor,
    ImagePicker,
    ImageSectionEditor,
    SectionField,
    SectionsEditor as BaseSectionsEditor,
    StatsSectionEditor,
    type SectionEditorProps,
    type SectionEditors,
    type SectionImages,
    type SectionsEditorStrings,
    defaultSectionsEditorStrings,
} from '@sjolystinnovation/app-kit/sections';
import { nbSectionTypeLabels, nbSectionsEditorStrings } from '@sjolystinnovation/app-kit/locales/nb';
import ImageService from '@/services/imageService';
import type { Locale } from '@/i18n/config';
import { useDictionary } from '@/i18n/DictionaryProvider';
import FaqSectionEditor from './FaqSectionEditor';
import { ContentLocaleContext } from './contentLocale';
import { createSection, PAGE_SECTION_TYPES, type FeedAvailability, type FeedSection, type HeroSection, type ImageSection, type Section, type SectionType, type StatSource, type StatsSection } from '@/types/content';

export const sectionImages: SectionImages = { upload: file => ImageService.upload(file) };

/** The editor's labels: app-kit's Norwegian set, or its English defaults. */
export function sectionsEditorStrings(locale: Locale): SectionsEditorStrings {
    return locale === 'no' ? nbSectionsEditorStrings : defaultSectionsEditorStrings;
}

function HeroEditor(props: SectionEditorProps<HeroSection>) {
    const { dict } = useDictionary();
    const { section, patch } = props;
    return (
        <HeroSectionEditor
            {...props}
            media={
                <div>
                    <ImagePicker
                        imageId={section.backgroundImageId}
                        onChange={backgroundImageId => patch({ backgroundImageId })}
                        label={dict.sections.backgroundImage}
                        images={props.images}
                        strings={props.strings}
                    />
                    <p className="mt-1 text-xs text-gray-500">{dict.sections.backgroundHint}</p>
                </div>
            }
        />
    );
}

/** The shared image editor, with a heading for the layouts that put a text beside the image. */
function ImageEditor(props: SectionEditorProps<ImageSection>) {
    const { section, patch, strings } = props;
    const besideText = section.layout === 'left' || section.layout === 'right';
    return (
        <div className="space-y-4">
            {besideText && <SectionField label={strings.heading} value={section.heading ?? ''} onChange={heading => patch({ heading })} />}
            <ImageSectionEditor {...props} />
        </div>
    );
}

function FeedEditor(props: SectionEditorProps<FeedSection>) {
    const { dict } = useDictionary();
    const { section, patch } = props;
    return (
        <FeedSectionEditor {...props} className="grid sm:grid-cols-3 gap-4">
            <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{dict.sections.showing}</label>
                <select
                    value={section.availability ?? 'all'}
                    onChange={e => patch({ availability: e.target.value as FeedAvailability })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                >
                    <option value="all">{dict.sections.showingAll}</option>
                    <option value="available">{dict.sections.showingAvailable}</option>
                    <option value="reserved">{dict.sections.showingReserved}</option>
                    <option value="sold">{dict.sections.showingSold}</option>
                </select>
            </div>
        </FeedSectionEditor>
    );
}

function StatsEditor(props: SectionEditorProps<StatsSection>) {
    const { dict } = useDictionary();
    return (
        <StatsSectionEditor<StatSource>
            {...props}
            sources={[
                { value: 'builds', label: dict.sections.sourceBuilds, defaultItemLabel: dict.stats.builds },
                { value: 'parts', label: dict.sections.sourceParts, defaultItemLabel: dict.stats.parts },
            ]}
        />
    );
}

const editors: SectionEditors<Section> = { hero: HeroEditor, feed: FeedEditor, stats: StatsEditor, image: ImageEditor, faq: FaqSectionEditor };

export default function SectionsEditor({
    sections,
    onChange,
    types = PAGE_SECTION_TYPES,
    editors: overrides,
    contentLocale,
}: {
    sections: Section[];
    onChange: (sections: Section[]) => void;
    /** The types the add list offers. Defaults to every type a page can hold. */
    types?: readonly SectionType[];
    /** Editors that replace this app's own for the same type, such as the article editor's. */
    editors?: SectionEditors<Section>;
    /** The language the sections are written in, such as the active tab. Defaults to the admin's language. */
    contentLocale?: Locale;
}) {
    const { locale, dict } = useDictionary();
    return (
        <ContentLocaleContext.Provider value={contentLocale ?? null}>
        <BaseSectionsEditor
            sections={sections}
            onChange={onChange}
            types={types}
            createSection={createSection}
            editors={overrides ? { ...editors, ...overrides } : editors}
            images={sectionImages}
            strings={sectionsEditorStrings(locale)}
            // The feed lists this app's computers, and faq is this app's own type.
            typeLabels={{ ...(locale === 'no' ? nbSectionTypeLabels : undefined), feed: dict.sectionTypes.feed, faq: dict.sectionTypes.faq }}
        />
        </ContentLocaleContext.Provider>
    );
}
