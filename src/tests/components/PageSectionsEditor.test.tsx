import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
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
});
