import { createTextRenderer } from '@sjolystinnovation/app-kit/sections';

/** The text block on a page built from sections, at the size of the FAQ answers. */
export const textRenderer = createTextRenderer({ bodyClassName: 'space-y-4 text-gray-700 leading-relaxed' });

/** The article body at a reading size, since an article is read rather than skimmed. */
export const articleTextRenderer = createTextRenderer({ bodyClassName: 'space-y-5 text-base leading-7 text-gray-700' });
