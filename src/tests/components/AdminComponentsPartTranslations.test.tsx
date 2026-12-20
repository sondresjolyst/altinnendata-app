import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminComponentsPage from '@/app/[locale]/(protected)/admin/components/page';
import { DictionaryProvider } from '@/i18n/DictionaryProvider';
import { getDictionary } from '@/i18n/dictionaries';
import type { CategoryTree, ComponentCategory } from '@/services/componentService';
import { resetTestMocks } from '@sjolystinnovation/app-kit/testing';

const dict = getDictionary('no');

vi.mock('sonner', async () => (await import('@sjolystinnovation/app-kit/testing')).toastMock());

const text = dict.admin.articlesForm;
const ENGLISH = { locale: 'en', name: null, details: 'With a glass side panel' };

const category: ComponentCategory = { id: 1, key: 'case', name: 'Kabinett', sortOrder: 0, translations: [{ locale: 'no', name: 'Kabinett' }] };
const tree: CategoryTree[] = [{
    id: 1, key: 'case', name: 'Kabinett', sortOrder: 0,
    parts: [{
        id: 10, categoryId: 1, categoryKey: 'case', manufacturerId: null, manufacturerName: null, name: 'Pop Air, svart',
        details: 'Med glassvegg', translations: [ENGLISH],
    }],
}];

const updatePart = vi.fn();
vi.mock('@/services/componentService', () => ({
    default: {
        getTree: async () => tree,
        listCategories: async () => [category],
        listManufacturers: async () => [],
        updatePart: (...args: unknown[]) => updatePart(...args),
    },
}));

const translateTexts = vi.fn();
vi.mock('@/services/translationService', () => ({
    default: { translateTexts: (...args: unknown[]) => translateTexts(...args) },
}));

/** The translation's Cancel, once the run has started. The form's own Cancel shares the name and comes after it. */
const stopButton = async () => {
    await waitFor(() => expect(screen.getAllByRole('button', { name: text.cancel })).toHaveLength(2));
    return screen.getAllByRole('button', { name: text.cancel })[0];
};

const renderPage = () =>
    render(
        <DictionaryProvider locale="no">
            <AdminComponentsPage />
        </DictionaryProvider>,
    );

const startEditing = async (user: ReturnType<typeof userEvent.setup>) => {
    await screen.findByText('Pop Air, svart');
    const editButtons = screen.getAllByTitle(dict.common.edit);
    await user.click(editButtons[editButtons.length - 1]);
};

describe('editing a catalog part in each language', () => {
    beforeEach(() => {
        resetTestMocks();
        updatePart.mockReset().mockResolvedValue({});
        translateTexts.mockReset().mockImplementation(async (texts: string[]) => texts.map(t => (t ? `EN ${t}` : '')));
        tree[0].parts[0].translations = [ENGLISH];
    });

    it('edits the English name and keeps the English details', async () => {
        renderPage();
        const user = userEvent.setup();
        await startEditing(user);

        await user.click(screen.getAllByRole('button', { name: /^English/ })[0]);
        expect(screen.getByDisplayValue('With a glass side panel')).toBeInTheDocument();
        await user.type(screen.getByPlaceholderText('Pop Air, svart'), 'Pop Air, black');
        await user.click(screen.getByRole('button', { name: dict.common.save }));

        await waitFor(() => expect(updatePart).toHaveBeenCalled());
        expect(updatePart).toHaveBeenCalledWith(10, expect.objectContaining({
            name: 'Pop Air, svart',
            details: 'Med glassvegg',
            translations: [{ locale: 'en', name: 'Pop Air, black', details: 'With a glass side panel' }],
        }));
    });

    it('fills English from Norwegian with the translate button', async () => {
        renderPage();
        const user = userEvent.setup();
        await startEditing(user);

        const translateButtons = screen.getAllByRole('button', { name: dict.admin.translate });
        await user.click(translateButtons[0]);
        // English already has details, so the translation asks first.
        await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: text.translate }));
        await waitFor(() => expect(translateTexts).toHaveBeenCalledWith(['Pop Air, svart', 'Med glassvegg'], 'no', 'en', expect.any(AbortSignal)));

        await user.click(screen.getByRole('button', { name: dict.common.save }));
        await waitFor(() => expect(updatePart).toHaveBeenCalled());
        expect(updatePart.mock.calls[0][1].translations).toEqual([
            { locale: 'en', name: 'EN Pop Air, svart', details: 'EN Med glassvegg' },
        ]);
    });

    it('asks before replacing English text, and Cancel sends nothing and keeps it', async () => {
        renderPage();
        const user = userEvent.setup();
        await startEditing(user);

        await user.click(screen.getAllByRole('button', { name: dict.admin.translate })[0]);
        const dialog = await screen.findByRole('dialog', { name: dict.admin.translate });
        expect(dialog).toHaveTextContent(text.overwriteConfirm);
        await user.click(within(dialog).getByRole('button', { name: 'Avbryt' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(translateTexts).not.toHaveBeenCalled();
        await user.click(screen.getAllByRole('button', { name: /^English/ })[0]);
        expect(screen.getByDisplayValue('With a glass side panel')).toBeInTheDocument();
    });

    it('translates without asking when English has no text', async () => {
        tree[0].parts[0].translations = [];
        renderPage();
        const user = userEvent.setup();
        await startEditing(user);

        await user.click(screen.getAllByRole('button', { name: dict.admin.translate })[0]);

        await waitFor(() => expect(translateTexts).toHaveBeenCalledTimes(1));
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(await screen.findByText('Oversatt til English.')).toBeInTheDocument();
    });

    it('stops on Cancel mid-run, keeps English and locks it with Save off while it runs', async () => {
        translateTexts.mockImplementation((_texts: string[], _from: string, _to: string, signal: AbortSignal) =>
            new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new DOMException('stopped', 'AbortError')))));
        renderPage();
        const user = userEvent.setup();
        await startEditing(user);

        await user.click(screen.getAllByRole('button', { name: dict.admin.translate })[0]);
        await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: text.translate }));
        const cancel = await stopButton();
        expect(screen.getByRole('button', { name: dict.common.save })).toBeDisabled();

        await user.click(screen.getAllByRole('button', { name: /^English/ })[0]);
        expect(screen.getByDisplayValue('With a glass side panel')).toBeDisabled();

        await user.click(cancel);

        await waitFor(() => expect(screen.getAllByRole('button', { name: text.cancel })).toHaveLength(1));
        expect(screen.getByDisplayValue('With a glass side panel')).toBeEnabled();
        expect(screen.getByRole('button', { name: dict.common.save })).toBeEnabled();
    });

    it('keeps English and shows the reason when the translation fails', async () => {
        translateTexts.mockRejectedValue(new Error('LibreTranslate is not set up'));
        renderPage();
        const user = userEvent.setup();
        await startEditing(user);

        await user.click(screen.getAllByRole('button', { name: dict.admin.translate })[0]);
        await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: text.translate }));

        expect(await screen.findByText('LibreTranslate is not set up')).toBeInTheDocument();
        await user.click(screen.getAllByRole('button', { name: /^English/ })[0]);
        expect(screen.getByDisplayValue('With a glass side panel')).toBeInTheDocument();
    });
});
