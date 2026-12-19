import { createTextRenderer } from '@sjolystinnovation/app-kit/sections';

/** The text block as the front page draws it. */
export const textRenderer = createTextRenderer({ bodyClassName: 'space-y-4 text-sm text-gray-700' });

/** The article body at a reading size, since an article is read rather than skimmed. */
export const articleTextRenderer = createTextRenderer({ bodyClassName: 'space-y-5 text-base leading-7 text-gray-700' });
