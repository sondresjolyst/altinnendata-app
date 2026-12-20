import { describe, it, expect, vi, beforeEach } from 'vitest';
import { hasSectionText, translatePageSections } from '@/lib/sectionTranslation';
import type { Section } from '@/types/content';

const translateTexts = vi.hoisted(() => vi.fn());
vi.mock('@/services/translationService', () => ({ default: { translateTexts } }));

const noop = () => {};
const open = () => new AbortController().signal;

/** One section of every type, with every readable field filled and every other field set. */
const everyType = (): Section[] => [
    { id: 'h', type: 'hero', visible: true, heading: 'overskrift', subheading: 'undertekst', primaryLabel: 'be om tilbud', primaryHref: '#contact', secondaryLabel: 'se maskiner', secondaryHref: '/builds', backgroundImageId: 'bg-1' },
    { id: 'f', type: 'feature', visible: false, heading: 'punkter', text: 'tekst', bullets: ['en', '', 'to'] },
    { id: 't', type: 'text', visible: true, heading: 'om oss', body: 'brødtekst' },
    { id: 'd', type: 'feed', visible: true, heading: 'nyeste', limit: 6, availability: 'available' },
    { id: 'c', type: 'contact', visible: true, heading: 'ta kontakt', text: 'skriv til oss' },
    { id: 'a', type: 'cta', visible: true, heading: 'klar', text: 'kom i gang', primaryLabel: 'bestill', primaryHref: '/buy' },
    { id: 's', type: 'stats', visible: true, heading: 'tall', items: [{ source: 'builds', value: '', label: 'maskiner' }, { source: 'static', value: '100+', label: 'kunder' }] },
    { id: 'i', type: 'image', visible: true, imageId: 'img-1', alt: 'bilde', caption: 'bildetekst', layout: 'overlay', text: 'tekst ved bildet', heading: 'bildeoverskrift' },
    { id: 'q', type: 'faq', visible: true, heading: 'spørsmål', text: 'svar her', itemIds: [3, 1] },
];

const upper = async (texts: string[]) => texts.map(text => text.toUpperCase());

describe('translatePageSections', () => {
    beforeEach(() => {
        translateTexts.mockReset().mockImplementation(upper);
    });

    it('translates the readable text of every type and copies the rest unchanged', async () => {
        const source = everyType();
        const before = structuredClone(source);

        const { result, failed, total } = await translatePageSections(source, 'no', 'en', { onProgress: noop, signal: open() });

        expect(failed).toBe(0);
        expect(total).toBe(25);
        expect(result).toEqual([
            { id: 'h', type: 'hero', visible: true, heading: 'OVERSKRIFT', subheading: 'UNDERTEKST', primaryLabel: 'BE OM TILBUD', primaryHref: '#contact', secondaryLabel: 'SE MASKINER', secondaryHref: '/builds', backgroundImageId: 'bg-1' },
            { id: 'f', type: 'feature', visible: false, heading: 'PUNKTER', text: 'TEKST', bullets: ['EN', '', 'TO'] },
            { id: 't', type: 'text', visible: true, heading: 'OM OSS', body: 'BRØDTEKST' },
            { id: 'd', type: 'feed', visible: true, heading: 'NYESTE', limit: 6, availability: 'available' },
            { id: 'c', type: 'contact', visible: true, heading: 'TA KONTAKT', text: 'SKRIV TIL OSS' },
            { id: 'a', type: 'cta', visible: true, heading: 'KLAR', text: 'KOM I GANG', primaryLabel: 'BESTILL', primaryHref: '/buy' },
            { id: 's', type: 'stats', visible: true, heading: 'TALL', items: [{ source: 'builds', value: '', label: 'MASKINER' }, { source: 'static', value: '100+', label: 'KUNDER' }] },
            { id: 'i', type: 'image', visible: true, imageId: 'img-1', alt: 'BILDE', caption: 'BILDETEKST', layout: 'overlay', text: 'TEKST VED BILDET', heading: 'BILDEOVERSKRIFT' },
            { id: 'q', type: 'faq', visible: true, heading: 'SPØRSMÅL', text: 'SVAR HER', itemIds: [3, 1] },
        ]);
        // The Norwegian draft is left as it was.
        expect(source).toEqual(before);
    });

    it('sends the texts in order, mapped back by position, and skips the empty ones', async () => {
        const source: Section[] = [
            { id: 'h', type: 'hero', visible: true, heading: 'a', subheading: '', primaryLabel: '  ', primaryHref: '#', secondaryLabel: 'b', secondaryHref: '/', backgroundImageId: null },
            { id: 'i', type: 'image', visible: true, imageId: null, alt: '', caption: 'c', layout: 'standard', text: '' },
        ];
        translateTexts.mockImplementation(async (texts: string[]) => texts.map((_, n) => `#${n}`));

        const { result, total } = await translatePageSections(source, 'no', 'en', { onProgress: noop, signal: open() });

        expect(translateTexts).toHaveBeenCalledTimes(1);
        expect(translateTexts.mock.calls[0].slice(0, 3)).toEqual([['a', 'b', 'c'], 'no', 'en']);
        expect(total).toBe(3);
        expect(result[0]).toMatchObject({ heading: '#0', subheading: '', primaryLabel: '  ', secondaryLabel: '#1' });
        expect(result[1]).toMatchObject({ alt: '', caption: '#2', text: '' });
        expect(result[1]).not.toHaveProperty('heading');
    });

    it('keeps the Norwegian of the texts whose request failed and counts them', async () => {
        // 11 headings make two requests of at most 10 texts. The second fails.
        const source: Section[] = Array.from({ length: 11 }, (_, n) => ({ id: `t${n}`, type: 'text' as const, visible: true, heading: `h${n}`, body: '' }));
        translateTexts.mockImplementationOnce(upper).mockRejectedValueOnce(new Error('busy'));
        const onProgress = vi.fn();

        const { result, failed, total } = await translatePageSections(source, 'no', 'en', { onProgress, signal: open() });

        expect(total).toBe(11);
        expect(failed).toBe(1);
        expect(result.slice(0, 10).map(s => s.type === 'text' && s.heading)).toEqual(Array.from({ length: 10 }, (_, n) => `H${n}`));
        expect(result[10]).toMatchObject({ heading: 'h10' });
        expect(onProgress).toHaveBeenLastCalledWith(11, 11);
    });

    it('never splits a fenced code block in a long body and joins the parts back', async () => {
        const code = ['```', ...Array.from({ length: 60 }, (_, n) => `const line${n} = ${n};`), '```'].join('\n');
        const prose = Array.from({ length: 60 }, (_, n) => `Linje nummer ${n} med litt tekst.`).join('\n');
        const body = `${prose}\n${code}\n${prose}`;
        const source: Section[] = [{ id: 't', type: 'text', visible: true, heading: '', body }];
        translateTexts.mockImplementation(async (texts: string[]) => texts);

        const { result, failed } = await translatePageSections(source, 'no', 'en', { onProgress: noop, signal: open() });

        const sent: string[] = translateTexts.mock.calls.flatMap(call => call[0] as string[]);
        expect(sent.length).toBeGreaterThan(1);
        expect(sent.some(text => text.includes(code))).toBe(true);
        expect(failed).toBe(0);
        expect(result[0]).toMatchObject({ body });
    });

    it('stops when aborted', async () => {
        const controller = new AbortController();
        controller.abort();
        await expect(translatePageSections(everyType(), 'no', 'en', { onProgress: noop, signal: controller.signal }))
            .rejects.toMatchObject({ name: 'AbortError' });
        expect(translateTexts).not.toHaveBeenCalled();
    });

    it('treats bullets, stat items and FAQ ids missing from stored data as empty', async () => {
        const stored = missingArrays();

        const { result, total } = await translatePageSections(stored, 'no', 'en', { onProgress: noop, signal: open() });

        expect(total).toBe(3);
        expect(result).toEqual([
            { id: 'f', type: 'feature', visible: true, heading: 'PUNKTER', text: '', bullets: [] },
            { id: 's', type: 'stats', visible: true, heading: 'TALL', items: [] },
            { id: 'q', type: 'faq', visible: true, heading: 'SPØRSMÅL', text: '', itemIds: [] },
        ]);
    });
});

/** Sections saved without their list fields, as older or hand-edited data may be. */
const missingArrays = () => [
    { id: 'f', type: 'feature', visible: true, heading: 'punkter', text: '' },
    { id: 's', type: 'stats', visible: true, heading: 'tall' },
    { id: 'q', type: 'faq', visible: true, heading: 'spørsmål', text: '' },
] as unknown as Section[];

describe('hasSectionText', () => {
    it('does not throw on sections missing their list fields', () => {
        expect(hasSectionText(missingArrays())).toBe(true);
        expect(() => hasSectionText([{ id: 's', type: 'stats', visible: true, heading: '' }] as unknown as Section[])).not.toThrow();
    });

    it('is false for no sections or sections without text', () => {
        expect(hasSectionText([])).toBe(false);
        expect(hasSectionText([{ id: 'd', type: 'feed', visible: true, heading: ' ', limit: 6, availability: 'all' }])).toBe(false);
    });

    it('is true when any field has text', () => {
        expect(hasSectionText([{ id: 'f', type: 'feature', visible: true, heading: '', text: '', bullets: ['', 'punkt'] }])).toBe(true);
    });
});
