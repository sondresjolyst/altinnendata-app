"use client";

import { createContext, useContext } from 'react';
import { ImagePicker, type SectionEditorProps, type SectionEditors } from '@sjolystinnovation/app-kit/sections';
import { TextArea, TextInput } from '@sjolystinnovation/app-kit/ui';
import type { ImageSection, Section } from '@/types/content';
import type { SectionOf } from '@sjolystinnovation/app-kit/sections';

type TextSection = SectionOf<Section, 'text'>;

/** The API's limits on a block's fields. */
export const BLOCK_LIMITS = { heading: 200, body: 20000, alt: 200, caption: 300, text: 20000 } as const;

/** The most blocks an article may have. */
export const MAX_BLOCKS = 50;

/** A block's errors by field, such as `alt`. `block` holds those about the block as a whole. */
export type BlockErrors = Record<string, string>;

interface BlockErrorsContextValue {
    /** The errors of the blocks in the language being edited, by block id. */
    errors: Record<string, BlockErrors>;
    /** Drops a field's error once it is edited. */
    clear: (blockId: string, field: string) => void;
}

export const BlockErrorsContext = createContext<BlockErrorsContextValue>({ errors: {}, clear: () => {} });

/** `shown` names the fields the editor has an input for. */
function useBlockErrors(section: Section, shown: readonly string[]) {
    const { errors, clear } = useContext(BlockErrorsContext);
    const own = errors[section.id] ?? {};
    // An error on a field this editor has no input for, such as an unknown property, shows above the fields.
    const other = Object.entries(own)
        .filter(([field]) => !shown.includes(field))
        .map(([, message]) => message);
    return { own, other, invalid: Object.keys(own).length > 0, clear: (field: string) => clear(section.id, field) };
}

function Block({ id, invalid, other, children }: { id: string; invalid: boolean; other: string[]; children: React.ReactNode }) {
    return (
        <div id={`article-section-${id}`} data-invalid={invalid || undefined} className={`space-y-4 ${invalid ? 'border-l-4 border-red-500 pl-3' : ''}`}>
            {other.map(message => <p key={message} className="text-sm text-red-600">{message}</p>)}
            {children}
        </div>
    );
}

function ArticleTextEditor({ section, patch, strings }: SectionEditorProps<TextSection>) {
    const { own, other, invalid, clear } = useBlockErrors(section, ['heading', 'body']);
    return (
        <Block id={section.id} invalid={invalid} other={other}>
            <TextInput
                label={strings.heading}
                maxLength={BLOCK_LIMITS.heading}
                value={section.heading}
                error={own.heading}
                onChange={e => { patch({ heading: e.target.value }); clear('heading'); }}
            />
            <TextArea
                label={strings.body}
                rows={6}
                maxRows={24}
                maxLength={BLOCK_LIMITS.body}
                value={section.body}
                error={own.body}
                onChange={e => { patch({ body: e.target.value }); clear('body'); }}
            />
        </Block>
    );
}

function ArticleImageEditor({ section, patch, strings, images }: SectionEditorProps<ImageSection>) {
    const layout = section.layout ?? 'standard';
    const usesText = layout === 'left' || layout === 'right' || layout === 'overlay' || layout === 'overlayFull';
    const { own, other, invalid, clear } = useBlockErrors(section, ['imageId', 'alt', usesText ? 'text' : 'caption']);
    const layoutId = `article-section-${section.id}-layout`;
    return (
        <Block id={section.id} invalid={invalid} other={other}>
            <div>
                <ImagePicker imageId={section.imageId} onChange={imageId => { patch({ imageId }); clear('imageId'); }} images={images} strings={strings} />
                {own.imageId && <p className="mt-1 text-xs text-field-error">{own.imageId}</p>}
            </div>
            <div>
                <label htmlFor={layoutId} className="block text-sm font-medium text-gray-700 mb-1">{strings.layout}</label>
                <select id={layoutId} value={layout} onChange={e => patch({ layout: e.target.value as ImageSection['layout'] })} className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
                    <option value="standard">{strings.layoutStandard}</option>
                    <option value="full">{strings.layoutFull}</option>
                    <option value="left">{strings.layoutLeft}</option>
                    <option value="right">{strings.layoutRight}</option>
                    <option value="overlay">{strings.layoutOverlay}</option>
                    <option value="overlayFull">{strings.layoutOverlayFull}</option>
                </select>
            </div>
            <TextInput
                label={strings.altText}
                maxLength={BLOCK_LIMITS.alt}
                value={section.alt}
                error={own.alt}
                onChange={e => { patch({ alt: e.target.value }); clear('alt'); }}
            />
            {usesText ? (
                <TextArea
                    label={strings.text}
                    maxLength={BLOCK_LIMITS.text}
                    value={section.text}
                    error={own.text}
                    onChange={e => { patch({ text: e.target.value }); clear('text'); }}
                />
            ) : (
                <TextInput
                    label={strings.caption}
                    maxLength={BLOCK_LIMITS.caption}
                    value={section.caption}
                    error={own.caption}
                    onChange={e => { patch({ caption: e.target.value }); clear('caption'); }}
                />
            )}
        </Block>
    );
}

/** The article's block editors: the app-kit fields with the API's limits and each block's errors. */
export const articleEditors: SectionEditors<Section> = { text: ArticleTextEditor, image: ArticleImageEditor };
