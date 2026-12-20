import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PageSectionsEditor from '@/components/PageSectionsEditor';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { defaultSections } from '@/lib/defaultSections';
import type { Section } from '@/types/content';

const get = vi.hoisted(() => vi.fn());
const put = vi.hoisted(() => vi.fn());
const success = vi.hoisted(() => vi.fn());
vi.mock('@/services/publicClient', () => ({ default: { get } }));
vi.mock('@/services/axiosInstance', () => ({ default: { put } }));
vi.mock('@/services/imageService', () => ({ default: { upload: vi.fn() } }));
const translateTexts = vi.hoisted(() => vi.fn());
vi.mock('@/services/translationService', () => ({ default: { translateTexts } }));
vi.mock('@sjolystinnovation/app-kit/toast', () => ({ toast: { success, error: vi.fn() } }));
vi.mock('@/lib/cacheTags', async importOriginal => ({
    ...(await importOriginal<typeof import('@/lib/cacheTags')>()),
    revalidateTarget: vi.fn(),
}));

const saved: Section[] = [{ id: 't1', type: 'text', visible: true, heading: 'Lagret overskrift', body: '' }];

/** Answers GET /content/home per locale with a list, or throws the given Error. */
function answer(byLocale: Record<string, Section[] | Error>) {
    get.mockImplementation(async (_url: string, { params }: { params: { locale: string } }) => {
        const result = byLocale[params.locale];
        if (result instanceof Error) throw result;
        return { status: 200, data: result };
    });
}

const renderEditor = () =>
    render(
        <DictionaryProvider locale="no">
            <PageSectionsEditor page="home" defaults={defaultSections} title="Forside" savedMessage="Forsiden er lagret" />
        </DictionaryProvider>,
    );

const saveButtons = () => screen.getAllByRole('button', { name: 'Lagre' });

describe('PageSectionsEditor', () => {
    beforeEach(() => {
        get.mockReset();
        put.mockReset();
        success.mockReset();
        translateTexts.mockReset();
    });

    it('loads the page in each language and starts an unsaved language from the defaults', async () => {
        answer({ no: saved, en: [] });
        renderEditor();

        expect(await screen.findByDisplayValue('Lagret overskrift')).toBeInTheDocument();
        expect(get).toHaveBeenCalledWith('/content/home', expect.objectContaining({ params: { locale: 'no' } }));
        expect(get).toHaveBeenCalledWith('/content/home', expect.objectContaining({ params: { locale: 'en' } }));

        await userEvent.click(screen.getByRole('button', { name: 'English' }));
        expect(screen.getByDisplayValue('Custom desktop PCs, built and installed locally.')).toBeInTheDocument();
    });

    it('resets the active language to the defaults', async () => {
        answer({ no: saved, en: [] });
        renderEditor();
        await screen.findByDisplayValue('Lagret overskrift');

        await userEvent.click(screen.getByRole('button', { name: 'Tilbakestill' }));

        expect(screen.queryByDisplayValue('Lagret overskrift')).not.toBeInTheDocument();
        expect(screen.getByDisplayValue('Lokal bygging og installasjon av stasjonære PC-er.')).toBeInTheDocument();
    });

    it('saves the active language to its own page and confirms it', async () => {
        answer({ no: [], en: saved });
        put.mockResolvedValue({ data: saved });
        renderEditor();
        await screen.findByRole('button', { name: 'English' });

        await userEvent.click(screen.getByRole('button', { name: 'English' }));
        await userEvent.click(saveButtons()[0]);

        await waitFor(() => expect(success).toHaveBeenCalledWith('Forsiden er lagret'));
        expect(put).toHaveBeenCalledWith('/content/home', saved, { params: { locale: 'en' } });
    });

    it('blocks saving and resetting a language that failed to load', async () => {
        answer({ no: saved, en: new Error('Request failed with status code 500') });
        renderEditor();
        await screen.findByDisplayValue('Lagret overskrift');

        // The language that loaded still works.
        expect(saveButtons()[0]).toBeEnabled();

        await userEvent.click(screen.getByRole('button', { name: 'English' }));

        expect(screen.getByText(/Kunne ikke laste seksjonene for dette språket/)).toBeInTheDocument();
        for (const button of saveButtons()) expect(button).toBeDisabled();
        expect(screen.getByRole('button', { name: 'Tilbakestill' })).toBeDisabled();
        expect(screen.queryByDisplayValue('Custom desktop PCs, built and installed locally.')).not.toBeInTheDocument();
        expect(put).not.toHaveBeenCalled();
    });

    describe('translating from Norwegian', () => {
        const english = () => screen.getByRole('button', { name: 'English' });
        const translateButton = () => screen.queryByRole('button', { name: 'Oversett fra norsk' });
        const norwegian: Section[] = [
            { id: 't1', type: 'text', visible: true, heading: 'Om oss', body: 'Vi bygger PC-er.' },
            { id: 'f1', type: 'feed', visible: false, heading: 'Nyeste', limit: 3, availability: 'sold' },
        ];
        const oldEnglish: Section[] = [{ id: 'e1', type: 'text', visible: true, heading: 'Old heading', body: '' }];
        const noText: Section[] = [{ id: 'd', type: 'feed', visible: true, heading: '', limit: 6, availability: 'all' }];
        const prefix = async (texts: string[]) => texts.map(t => `EN ${t}`);

        /** Opens the English tab of an editor whose Norwegian draft has loaded, and presses the translate button. */
        const startTranslation = async (confirm: boolean) => {
            await screen.findByDisplayValue(/Om oss|Overskrift 0/);
            await userEvent.click(english());
            await userEvent.click(translateButton()!);
            if (confirm) await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Oversett' }));
        };

        it('shows the button on the English tab only', async () => {
            answer({ no: norwegian, en: oldEnglish });
            renderEditor();
            await screen.findByDisplayValue('Om oss');
            expect(translateButton()).not.toBeInTheDocument();

            await userEvent.click(english());
            expect(translateButton()).toBeEnabled();
        });

        it('asks before replacing English text, then replaces the English draft without saving', async () => {
            answer({ no: norwegian, en: oldEnglish });
            translateTexts.mockImplementation(prefix);
            renderEditor();
            await screen.findByDisplayValue('Om oss');
            await userEvent.click(english());

            await userEvent.click(translateButton()!);
            const dialog = await screen.findByRole('dialog');
            expect(dialog).toHaveTextContent('Oversettelsen erstatter hele den engelske siden med en oversatt kopi av den norske');
            expect(translateTexts).not.toHaveBeenCalled();

            await userEvent.click(within(dialog).getByRole('button', { name: 'Oversett' }));

            expect(await screen.findByDisplayValue('EN Om oss')).toBeInTheDocument();
            expect(screen.getByDisplayValue('EN Vi bygger PC-er.')).toBeInTheDocument();
            expect(screen.queryByDisplayValue('Old heading')).not.toBeInTheDocument();
            expect(screen.getByRole('status')).toHaveTextContent('Oversatt til engelsk. Les gjennom før du lagrer.');
            expect(translateTexts.mock.calls[0].slice(0, 3)).toEqual([['Om oss', 'Vi bygger PC-er.', 'Nyeste'], 'no', 'en']);
            expect(put).not.toHaveBeenCalled();

            // Save sends the translated draft with ids and settings kept.
            put.mockResolvedValue({ data: [] });
            await userEvent.click(saveButtons()[0]);
            await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
            expect(put).toHaveBeenCalledWith('/content/home', [
                { id: 't1', type: 'text', visible: true, heading: 'EN Om oss', body: 'EN Vi bygger PC-er.' },
                { id: 'f1', type: 'feed', visible: false, heading: 'EN Nyeste', limit: 3, availability: 'sold' },
            ], { params: { locale: 'en' } });

            // The Norwegian draft is untouched.
            await userEvent.click(screen.getByRole('button', { name: 'Norsk' }));
            expect(screen.getByDisplayValue('Om oss')).toBeInTheDocument();
        });

        it('translates without asking when the English draft has no text', async () => {
            answer({ no: norwegian, en: noText });
            translateTexts.mockImplementation(prefix);
            renderEditor();
            await startTranslation(false);

            expect(await screen.findByDisplayValue('EN Om oss')).toBeInTheDocument();
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        });

        it('keeps the English draft when every text failed', async () => {
            answer({ no: norwegian, en: oldEnglish });
            translateTexts.mockRejectedValue(new Error('busy'));
            renderEditor();
            await startTranslation(true);

            expect(await screen.findByRole('status')).toHaveTextContent('Oversettelsen feilet');
            expect(screen.getByDisplayValue('Old heading')).toBeInTheDocument();
        });

        it('reports the texts that failed when only some did', async () => {
            // 11 headings make two requests. The second fails.
            const many: Section[] = Array.from({ length: 11 }, (_, n) => ({ id: `t${n}`, type: 'text' as const, visible: true, heading: `Overskrift ${n}`, body: '' }));
            answer({ no: many, en: oldEnglish });
            translateTexts.mockImplementationOnce(prefix).mockRejectedValueOnce(new Error('busy'));
            renderEditor();
            await startTranslation(true);

            expect(await screen.findByRole('status')).toHaveTextContent('1 deler kunne ikke oversettes');
            expect(screen.getByDisplayValue('EN Overskrift 0')).toBeInTheDocument();
            expect(screen.getByDisplayValue('Overskrift 10')).toBeInTheDocument();
        });

        it('shows progress with a cancel button that stops it and keeps the English draft', async () => {
            answer({ no: norwegian, en: oldEnglish });
            translateTexts.mockImplementation((_texts: string[], _from: string, _to: string, signal: AbortSignal) =>
                new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new DOMException('stopped', 'AbortError')))),
            );
            renderEditor();
            await startTranslation(true);

            expect(await screen.findByText('Oversetter…')).toBeInTheDocument();
            expect(screen.getByDisplayValue('Old heading')).toBeDisabled();
            for (const button of saveButtons()) expect(button).toBeDisabled();

            await act(async () => { await userEvent.click(screen.getByRole('button', { name: 'Avbryt' })); });

            expect(await screen.findByRole('button', { name: 'Oversett fra norsk' })).toBeEnabled();
            expect(screen.getByDisplayValue('Old heading')).toBeEnabled();
            expect(screen.getByRole('status')).toBeEmptyDOMElement();
            // Focus went to Cancel when the run started and comes back to the translate button.
            expect(screen.getByRole('button', { name: 'Oversett fra norsk' })).toHaveFocus();
        });

        it('moves focus to Cancel when the run starts', async () => {
            answer({ no: norwegian, en: oldEnglish });
            translateTexts.mockImplementation(() => new Promise(() => {}));
            renderEditor();
            await startTranslation(true);

            await waitFor(() => expect(screen.getByRole('button', { name: 'Avbryt' })).toHaveFocus());
        });

        it('replaces the whole English page, settings and English-only sections included', async () => {
            const english: Section[] = [
                { id: 't1', type: 'text', visible: false, heading: 'Old about', body: 'Old body' },
                { id: 'f1', type: 'feed', visible: true, heading: 'Latest', limit: 9, availability: 'all' },
                { id: 'only-en', type: 'contact', visible: true, heading: 'Contact', text: 'English only' },
            ];
            answer({ no: norwegian, en: english });
            translateTexts.mockImplementation(prefix);
            put.mockResolvedValue({ data: [] });
            renderEditor();
            await startTranslation(true);
            await screen.findByDisplayValue('EN Om oss');

            expect(screen.queryByDisplayValue('English only')).not.toBeInTheDocument();
            await userEvent.click(saveButtons()[0]);
            await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
            expect(put).toHaveBeenCalledWith('/content/home', [
                { id: 't1', type: 'text', visible: true, heading: 'EN Om oss', body: 'EN Vi bygger PC-er.' },
                { id: 'f1', type: 'feed', visible: false, heading: 'EN Nyeste', limit: 3, availability: 'sold' },
            ], { params: { locale: 'en' } });
        });

        it('leaves the English draft as it was when the overwrite dialog is cancelled', async () => {
            answer({ no: norwegian, en: oldEnglish });
            renderEditor();
            await startTranslation(false);

            await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Avbryt' }));

            await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
            expect(screen.getByDisplayValue('Old heading')).toBeInTheDocument();
            expect(translateTexts).not.toHaveBeenCalled();
            expect(screen.getByRole('status')).toBeEmptyDOMElement();
        });

        it('locks the Norwegian tab while a run goes on', async () => {
            answer({ no: norwegian, en: oldEnglish });
            translateTexts.mockImplementation(() => new Promise(() => {}));
            renderEditor();
            await startTranslation(true);
            await screen.findByRole('button', { name: 'Avbryt' });

            await userEvent.click(screen.getByRole('button', { name: 'Norsk' }));

            const heading = screen.getByDisplayValue('Om oss');
            expect(heading).toBeDisabled();
            await userEvent.type(heading, 'x');
            expect(heading).toHaveValue('Om oss');
            expect(screen.getByRole('button', { name: 'Tilbakestill' })).toBeDisabled();
            for (const button of saveButtons()) expect(button).toBeDisabled();
            expect(screen.getByRole('status')).toHaveTextContent('Oversetter… (English)');
        });

        it('keeps the result on both tabs until it is dismissed', async () => {
            answer({ no: norwegian, en: oldEnglish });
            translateTexts.mockImplementation(prefix);
            renderEditor();
            await startTranslation(true);
            await screen.findByDisplayValue('EN Om oss');

            await userEvent.click(screen.getByRole('button', { name: 'Norsk' }));
            expect(screen.getByRole('status')).toHaveTextContent('Oversatt til engelsk');

            await userEvent.click(screen.getByRole('button', { name: 'Lukk' }));
            expect(screen.getByRole('status')).toBeEmptyDOMElement();
        });

        it('clears the result when a save succeeds', async () => {
            answer({ no: norwegian, en: oldEnglish });
            translateTexts.mockImplementation(prefix);
            put.mockResolvedValue({ data: [] });
            renderEditor();
            await startTranslation(true);
            await screen.findByDisplayValue('EN Om oss');

            await userEvent.click(saveButtons()[0]);

            await waitFor(() => expect(screen.getByRole('status')).toBeEmptyDOMElement());
        });

        it('stops the request when the editor unmounts during a run', async () => {
            answer({ no: norwegian, en: oldEnglish });
            let signal!: AbortSignal;
            translateTexts.mockImplementation((_texts: string[], _from: string, _to: string, s: AbortSignal) => {
                signal = s;
                return new Promise((_resolve, reject) => s.addEventListener('abort', () => reject(new DOMException('stopped', 'AbortError'))));
            });
            const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
            const { unmount } = renderEditor();
            await startTranslation(true);
            await waitFor(() => expect(translateTexts).toHaveBeenCalled());

            unmount();
            await act(async () => { await Promise.resolve(); });

            expect(signal.aborted).toBe(true);
            expect(consoleError).not.toHaveBeenCalled();
            consoleError.mockRestore();
        });

        it('is disabled when the Norwegian draft failed to load or has no text', async () => {
            answer({ no: new Error('Request failed with status code 500'), en: oldEnglish });
            const { unmount } = renderEditor();
            await userEvent.click(await screen.findByRole('button', { name: 'English' }));
            expect(translateButton()).toBeDisabled();
            unmount();

            answer({ no: noText, en: oldEnglish });
            renderEditor();
            await userEvent.click(await screen.findByRole('button', { name: 'English' }));
            expect(translateButton()).toBeDisabled();
        });

        it('is disabled when the English draft failed to load, so Save cannot overwrite it', async () => {
            answer({ no: norwegian, en: new Error('Request failed with status code 500') });
            renderEditor();
            await screen.findByDisplayValue('Om oss');
            await userEvent.click(english());

            expect(translateButton()).toBeDisabled();
            for (const button of saveButtons()) expect(button).toBeDisabled();
        });
    });
});
